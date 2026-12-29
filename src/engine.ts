import type { ContextLayer, Hit } from './meko.ts';
import { sha } from './meko.ts';
import { LINEAGE, type Db } from './db.ts';
import type { Llm } from './llm.ts';
import { codeLabel, compare, decide, lessonText, modelsOf, parseLesson, parseRule, parseWithdrawn, rangeText, rowOf, sameRule, withdrawnText, type AskFor, type Bucket, type Reading, type Rule } from './rule.ts';
import { askFirstReply, draftCorrection, plainReply, read, safetyReply, sheetText, stillMissing } from './reader.ts';
import { FIRST, REAL_AND_MADE_UP, WIDER } from './notices.ts';

export type Agent = { id: string; name: string; role: string; channel: string; sheetOnly: boolean };
export const AGENTS: Record<string, Agent> = {
  store_chat: { id: 'store_chat', name: 'Store chat', role: 'the store chat assistant', channel: 'chat', sheetOnly: false },
  phone_notes: { id: 'phone_notes', name: 'Phone notes', role: 'the phone call assistant', channel: 'phone', sheetOnly: true },
  returns_desk: { id: 'returns_desk', name: 'Returns desk', role: 'the returns desk assistant', channel: 'returns', sheetOnly: true },
  parts_repair: { id: 'parts_repair', name: 'Parts and repair', role: 'the parts and repair assistant', channel: 'repair', sheetOnly: false },
};
export type Message = { session: string; customer: { id: string; name: string; reach: string }; agent: string; day: string; said: string };
const RECALL_LOOKUP = 'Dishwasher recall: which models and serial codes are in it, stop using';
export const LESSON_LOOKUP = 'LESSON: when a customer asks whether a dishwasher is safe, what to ask for first';
export class NeedsApproval extends Error {}
/** Someone tried to save a fact that was withdrawn. Nothing was saved. */
export class OldFact extends Error { refusal: Refusal; constructor(r: Refusal) { super(`${r.why} Use memory ${r.use_instead} instead.`); this.refusal = r; } }
export type Refusal = { id: string; what: string; text: string; agent: string; day: string; blocked_by: string; why: string; use_instead: string; conversation: string };

export class Engine {
  meko: ContextLayer; db: Db; llm: Llm;
  constructor(meko: ContextLayer, db: Db, llm: Llm) { this.meko = meko; this.db = db; this.llm = llm; }

  /** Token counts for one conversation, sent to Meko's trace once its turn is saved. */
  private meter() {
    const waiting: { name: string; input: number; output: number }[] = [];
    return {
      as: (name: string) => (input: number, output: number) => { waiting.push({ name, input, output }); },
      send: async (conversation: string, agent: string) => { for (const w of waiting.splice(0)) await this.meko.trackTokens?.({ conversation, agent, model: this.llm.name, ...w }).then(() => { this.tracked.sent++; }, (e) => { this.tracked.failed.push(e.message); }); },
    };
  }
  tracked = { sent: 0, failed: [] as string[] };

  // ---------- memory ----------
  /** Save a memory in Meko and remember, in Postgres, what it was written from. */
  async remember(a: { agent: string; text: string; kind: 'fact' | 'derived' | 'note' | 'withdrawn' | 'lesson'; day: string; from?: { id: string; how: string }[]; session: string; title: string; why: string; supersedes?: string }) {
    const conversation = await this.meko.conversation(a.agent, a.session, a.title, { day: a.day });
    await this.refuseOldFact({ what: 'memory', text: a.text, agent: a.agent, day: a.day, conversation });
    const id = await this.meko.addMemory({ conversation, agent: a.agent, text: a.text, meta: { kind: a.kind, story_day: a.day, written_from: a.from?.map((f) => f.id), supersedes: a.supersedes } });
    await this.db.q('insert into memory_node(id,kind,text,agent,conversation,day) values($1,$2,$3,$4,$5,$6)', [id, a.kind, a.text, a.agent, conversation, a.day]);
    for (const f of a.from ?? []) await this.db.q('insert into memory_edge(parent,child,how) values($1,$2,$3) on conflict do nothing', [f.id, id, f.how]);
    await this.meko.addTurn({ conversation, agent: a.agent, input: a.why, output: a.text, reasoning: a.from?.length ? `Written from: ${a.from.map((f) => `${f.id} (${f.how})`).join(', ')}` : 'Written down by the agent.', plan: ['memory_add'], meta: { memory: id, kind: a.kind, story_day: a.day }, seed: `remember:${id}` });
    return id;
  }
  /** The withdrawn notes, read from Meko itself. An agent with an empty database of its own is stopped all the same. */
  private async withdrawn() {
    return (await this.meko.listMemories(await this.meko.conversation('recall_clerk', 'withdrawn-facts', 'Withdrawn facts'), 'recall_clerk')).flatMap((m) => { const w = parseWithdrawn(m.text); return w ? [{ id: m.id, ...w }] : []; });
  }
  /** Runs before anything is saved. Throws OldFact, and keeps what was tried and why it was stopped. */
  async refuseOldFact(a: { what: 'memory' | 'document'; text: string; agent: string; day: string; conversation: string }) {
    const rule = parseRule(a.text); if (!rule) return;
    const w = (await this.withdrawn()).find((x) => sameRule(x.rule, rule)); if (!w) return;
    const r: Refusal = { id: `refused-${sha(`${a.agent}|${a.day}|${a.text}`).slice(0, 10)}`, what: a.what, text: a.text, agent: a.agent, day: a.day, blocked_by: w.id, why: `This range was withdrawn: ${w.why}.`, use_instead: w.by, conversation: a.conversation };
    await this.db.q('insert into refusal values($1,$2,$3,$4,$5,$6,$7,$8,$9) on conflict do nothing', [r.id, r.what, r.text, r.agent, r.day, r.blocked_by, r.why, r.use_instead, r.conversation]);
    await this.meko.addTurn({ conversation: a.conversation, agent: a.agent, input: `Asked to save this ${a.what}.`, output: `Not saved. ${r.why} Use memory ${w.by} instead.`, reasoning: `Withdrawn note ${w.id} gives the same models and range as the text.`, plan: ['compare with withdrawn facts', 'refuse'], meta: { refusal: { ...r, text: undefined } }, seed: r.id });
    throw new OldFact(r);
  }
  /** Every document goes in through here, so an old notice that turns up again is stopped too. */
  async addDocument(a: { conversation: string; agent: string; filename: string; text: string; day: string }) {
    await this.refuseOldFact({ what: 'document', text: a.text, agent: a.agent, day: a.day, conversation: a.conversation });
    return this.meko.uploadDocument({ conversation: a.conversation, filename: a.filename, text: a.text });
  }
  /** Moving a memory to the shared layer is one-way in Meko, so a person does it. */
  async promote(id: string, who: string, day: string) {
    if (!who) throw new NeedsApproval('A person has to approve sharing a memory with every agent.');
    const [m] = await this.db.q('select * from memory_node where id=$1', [id]);
    await this.meko.promote(m.conversation, m.agent, [id]);
    await this.db.q('update memory_node set promoted=true, approved_by=$2 where id=$1', [id, who]);
    await this.approval('share memory', id, who, 'approved', day);
  }
  private approval(what: string, ref: string, who: string, decision: string, day: string, note = '') {
    return this.db.q('insert into approval(what,ref,who,decision,day,note) values($1,$2,$3,$4,$5,$6)', [what, ref, who, decision, day, note]);
  }
  /** The quick sheet: an agent rewrites the shared fact for the phone and returns desks. A second-generation memory. */
  async weeklySheet(factId: string, day: string, session: string) {
    const [f] = await this.db.q('select * from memory_node where id=$1', [factId]);
    const s = { text: sheetText(parseRule(f.text)!), by: 'template' as const };
    const id = await this.remember({ agent: 'store_chat', text: s.text, kind: 'derived', day, from: [{ id: factId, how: 'quick sheet' }], session, title: `Quick sheet, ${day}`, why: 'Rewrite the shared note for the phone and returns desks.' });
    const [m] = await this.db.q('select conversation from memory_node where id=$1', [id]);
    const hash = await this.meko.putArtifact({ conversation: m.conversation, agent: 'store_chat', filename: `quick-sheet-${day}.md`, text: `# Quick sheet, ${day}\n\n${s.text}\n\nWritten from memory ${factId}.\n` });
    await this.db.q('update memory_node set artifact=$2 where id=$1', [id, hash]);
    return { id, by: s.by };
  }

  // ---------- answering, with a receipt ----------
  private async usable(agent: Agent, hits: Hit[], failed: string[]) {
    const rows = await this.db.q('select id, kind, status from memory_node where id = any($1)', [hits.map((h) => h.id)]);
    const node = new Map(rows.map((r) => [r.id, r]));
    // A withdrawn range is not used, whoever wrote it down again and wherever it came from.
    const gone = [...hits, ...await this.db.q("select text from memory_node where kind='withdrawn' and status='active'")].flatMap((h) => parseWithdrawn(h.text)?.rule ?? []);
    return hits.map((h) => {
      const n = node.get(h.id);
      const retired = !!n && n.status !== 'active';
      // Phone and returns work from the quick sheet, not from the shared fact or the notice itself.
      const offLimits = agent.sheetOnly && (n?.kind === 'fact' || (h.kind === 'document' && !!parseRule(h.text)));
      const old = !!parseWithdrawn(h.text) || gone.some((g) => sameRule(g, parseRule(h.text)));
      return { ...h, kind: n?.kind ?? h.kind, shown: !retired && !old && !offLimits && !failed.length };
    });
  }
  async answer(m: Message) {
    const agent = AGENTS[m.agent];
    await this.db.q('insert into customer values($1,$2,$3) on conflict do nothing', [m.customer.id, m.customer.name, m.customer.reach]);
    const conversation = await this.meko.conversation(agent.id, m.session, `${agent.name}: ${m.customer.name}`, { customer: m.customer.id, story_day: m.day, channel: agent.channel });
    const earlier = await this.db.q('select id, said, turn from answer where session=$1 order by turn', [m.session]);
    const thread = [...earlier.map((e) => e.said), m.said].join('\n');
    const id = `${m.session}-${earlier.length + 1}`;
    const found = await this.meko.search({ conversation, agent: agent.id, query: thread, limit: 6 });
    let sources = await this.usable(agent, found.hits, found.failed);
    const meter = this.meter();
    const reading = await read(this.llm, thread, 1, meter.as('read the customer'));
    // A safety question whose words did not bring up the recall: look once more, by subject, before saying there is no record.
    const again = reading.topic === 'product_safety' && !sources.some((s) => s.shown && parseRule(s.text)) ? await this.meko.search({ conversation, agent: agent.id, query: RECALL_LOOKUP, limit: 6 }) : null;
    if (again) { found.failed = again.failed; sources = await this.usable(agent, [...found.hits, ...again.hits.filter((h) => !found.hits.some((x) => x.id === h.id))], again.failed); }
    const shown = sources.filter((s) => s.shown);
    // Code applies the rule, so code knows which memory was used. We never ask the model what it relied on.
    const applied = reading.topic === 'product_safety' ? shown.find((s) => parseRule(s.text)) : undefined;
    const rule = applied ? parseRule(applied.text) : null;
    const d = decide(rule, reading.units);
    const conclusion = reading.topic === 'product_safety' ? d.overall : 'not_applicable';
    // Something is missing: has the team learned what to ask first? The habit is read from shared memory, not written here.
    const lesson = conclusion === 'cannot_tell' ? await this.lesson(conversation, agent.id, sources) : null;
    if (lesson && !sources.some((s) => s.id === lesson.hit.id)) sources.push({ ...lesson.hit, kind: 'lesson', shown: true });
    const missing = lesson ? stillMissing(reading.units, lesson.askFor) : [];
    const askedFirst = !!missing.length && !earlier.length;
    const reply = askedFirst ? askFirstReply(missing) : reading.topic === 'product_safety' ? safetyReply(rule, reading.units, d.perUnit) : await plainReply(this.llm, agent.role, thread, shown.filter((s) => !parseRule(s.text) && !parseLesson(s.text)).slice(0, 4).map((s) => s.text), meter.as('write the reply'));
    const label = (i: number) => `S${i + 1}`;
    const receipt = { answer: id, customer: m.customer.id, story_day: m.day, reading, conclusion, per_unit: d.perUnit, rule, received: sources.map((s, i) => ({ s: label(i), id: s.id, kind: s.kind, shown: s.shown, applied: s === applied })), search_failed: found.failed, looked_twice: !!again, set_aside: (found.setAside ?? 0), ...(askedFirst ? { asked_first: { missing, because_of: lesson!.hit.id } } : {}) };
    const reasoning = [
      `The customer ${reading.topic === 'product_safety' ? 'asks whether a dishwasher is safe or in a recall' : 'asks about something other than safety'}.`,
      reading.units.length ? `Their words give: ${reading.units.map((u) => `${u.model ?? 'model not given'}, ${u.code ? codeLabel(u.code) : 'serial code not given'}`).join('; ')}.` : 'They name no dishwasher.',
      applied ? `Memory ${applied.id} holds recall ${rule!.notice}: ${rangeOf(rule!, reading)}.` : reading.topic === 'product_safety' ? 'No recall record was found.' : '',
      askedFirst ? `Lesson ${lesson!.hit.id} says to ask for the ${missing.join(' and ')} before answering.` : '',
      `Conclusion by rule: ${conclusion}.`].filter(Boolean).join(' ');
    const messageId = await this.meko.addTurn({ conversation, agent: agent.id, input: m.said, output: reply, reasoning, plan: ['context_search', 'read the customer', ...(again ? ['look again by subject'] : []), 'apply the recall rule', askedFirst ? 'ask first' : 'reply'], meta: { receipt }, seed: id });
    await meter.send(conversation, agent.id);
    await this.db.q('update answer set is_last=false where session=$1', [m.session]);
    await this.db.q(`insert into answer(id,conversation,session,turn,customer,channel,agent,day,said,thread,reading,conclusion,per_unit,reply,message_id,reader)
      values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)`, [id, conversation, m.session, earlier.length + 1, m.customer.id, agent.channel, agent.id, m.day, m.said, thread, JSON.stringify(reading), conclusion, JSON.stringify(d.perUnit), reply, messageId, this.llm.name]);
    for (const [i, s] of sources.entries()) await this.db.q('insert into answer_source values($1,$2,$3,$4,$5,$6,$7,$8) on conflict do nothing', [id, s.id, s.kind, i + 1, label(i), s.shown, s === applied, s.text]);
    return { id, conversation, conclusion, reply, reading, applied: applied?.id ?? null, askedFirst };
  }
  private async lesson(conversation: string, agent: string, sources: { id: string; text: string; kind: string; agent: string | null }[]) {
    const pick = async (hits: Hit[]) => {
      for (const h of hits) { const askFor = parseLesson(h.text); if (!askFor) continue; const [n] = await this.db.q('select status, promoted from memory_node where id=$1', [h.id]); if (n ? n.status === 'active' && n.promoted : h.kind === 'collective') return { hit: h, askFor }; }
      return null;
    };
    return await pick(sources as Hit[]) ?? pick((await this.meko.search({ conversation, agent, query: LESSON_LOOKUP, limit: 6 })).hits);
  }

  // ---------- learning from the people we could not place ----------
  /** Why did anyone end up under Ask? Count it, and write one proposal. It changes nothing until a person shares it. */
  async proposeLesson(changeId: string) {
    const rows = await this.db.q('select bucket, second_reading from verdict where change=$1', [changeId]);
    const ask = rows.filter((r) => r.bucket === 'ask'); if (!ask.length) return null;
    const lacked = (k: AskFor) => ask.filter((r) => stillMissing(r.second_reading.units, [k]).length).length;
    const counts = { model: lacked('model'), 'serial code': lacked('serial code') }; const what = (Object.keys(counts) as AskFor[]).filter((k) => counts[k]);
    const [c] = await this.db.q('select * from change where id=$1', [changeId]);
    const id = await this.remember({ agent: 'recall_clerk', text: lessonText({ day: c.day, asked: ask.length, of: rows.length, what, change: changeId }), kind: 'lesson', day: c.day, session: `lesson-${changeId}`, title: 'What to ask first', why: `${ask.length} of ${rows.length} answers could not be checked again. Missing serial code: ${counts['serial code']}. Missing model: ${counts.model}.` });
    return { id, ask: ask.length, of: rows.length, missing: counts, askFor: what };
  }

  // ---------- the fact changes ----------
  async proposeChange(a: { oldMemory: string; text: string; notice: string; day: string; id: string }) {
    const [old] = await this.db.q('select * from memory_node where id=$1', [a.oldMemory]);
    const before = parseRule(old?.text ?? ''); const after = parseRule(a.text);
    if (!before) throw new Error('The old memory does not hold a recall range.');
    if (!after) throw new Error('The new text does not hold a recall range we can read: a notice number and a full table of models and serial codes.');
    if (!modelsOf(before).some((m) => modelsOf(after).includes(m))) throw new Error('The new text is about different models.');
    if (sameRule(before, after)) throw new Error('The range has not changed.');
    const conversation = await this.meko.conversation('recall_clerk', `change-${a.id}`, `Fact changed: recall ${after.notice}`, { change: a.id });
    await this.db.q('insert into change(id,old_memory,new_text,notice,day,status,conversation) values($1,$2,$3,$4,$5,$6,$7)', [a.id, a.oldMemory, a.text, a.notice, a.day, 'proposed', conversation]);
    await this.meko.addTurn({ conversation, agent: 'recall_clerk', input: `Proposed change. Before: ${old.text}`, output: `After: ${a.text}`, reasoning: `Source: ${a.notice}. Waiting for a person to confirm.`, plan: ['confirm the change', 'find who relied on the old fact', 'check each answer again', 'approve messages', 'retire the old fact'], meta: { change: a.id }, seed: `${a.id}:proposed` });
    return { before, after };
  }
  async confirmChange(id: string, who: string) {
    if (!who) throw new NeedsApproval('A person has to confirm that the fact really changed.');
    const [c] = await this.db.q('update change set status=\'confirmed\', approved_by=$2 where id=$1 and status=\'proposed\' returning *', [id, who]);
    if (!c) throw new Error('No proposed change with that id.');
    await this.approval('confirm changed fact', id, who, 'approved', c.day);
  }
  /** Retyped copies carry no link. Look for the old range in every memory's own words. */
  async findCopies(changeId: string) {
    const [c] = await this.db.q('select * from change where id=$1', [changeId]);
    const [old] = await this.db.q('select * from memory_node where id=$1', [c.old_memory]);
    const linked = new Set((await this.db.q(LINEAGE, [[c.old_memory]])).map((r) => r.id));
    const all = await this.meko.listMemories(c.conversation, 'recall_clerk');
    return all.filter((m) => !linked.has(m.id) && sameRule(parseRule(m.text), parseRule(old.text)));
  }
  async candidates(changeId: string) {
    const [c] = await this.db.q('select * from change where id=$1', [changeId]);
    const copies = await this.findCopies(changeId);
    for (const m of copies) await this.db.q('insert into memory_edge values($1,$2,$3) on conflict do nothing', [c.old_memory, m.id, 'same range, no link: found by its wording']);
    // A document that states the same range is the same claim, so taking the old fact away has to take it away too.
    const [old] = await this.db.q('select text from memory_node where id=$1', [c.old_memory]);
    const seen = await this.db.q("select distinct on (source) source, text from answer_source where kind='document'");
    const docs = seen.filter((d) => sameRule(parseRule(d.text), parseRule(old.text)));
    const line = [...await this.db.q(LINEAGE, [[c.old_memory]]), ...docs.map((d) => ({ id: d.source, generation: 1, via: 'the notice document' }))];
    // Name the path through the memory the answer used. If it used none, name any it was shown.
    const rows = await this.db.q(`select distinct on (a.day, a.id) a.*, l.generation, l.via
      from answer a join answer_source s on s.answer=a.id and s.shown
      join json_to_recordset($1::json) as l(id text, generation int, via text) on l.id = s.source
      where a.is_last order by a.day, a.id, s.applied desc, l.generation, s.rank`, [JSON.stringify(line)]);
    return { line, copies, docs, rows };
  }
  /** Check every answer again. Each result is saved to Meko before the next one starts, so a stopped run picks up where it was. */
  async recheck(changeId: string, o: { stopAfter?: number; onStep?: (n: number, of: number) => void } = {}) {
    const [c] = await this.db.q('select * from change where id=$1', [changeId]);
    if (!c || c.status === 'proposed') throw new NeedsApproval('Confirm the change first.');
    const [old] = await this.db.q('select * from memory_node where id=$1', [c.old_memory]);
    const newRule = parseRule(c.new_text)!; const oldRule = parseRule(old.text)!;
    const restored = await this.restore(changeId, c.conversation);
    const { rows, line, copies } = await this.candidates(changeId);
    const lineIds = new Set(line.map((l) => l.id));
    const done = new Set((await this.db.q('select answer from verdict where change=$1', [changeId])).map((r) => r.answer));
    const meter = this.meter();
    let n = 0;
    for (const a of rows) {
      if (done.has(a.id)) continue;
      if (o.stopAfter !== undefined && n >= o.stopAfter) throw new Error(`Stopped on purpose after ${n} answers.`);
      const src = await this.db.q('select * from answer_source where answer=$1 and shown order by rank', [a.id]);
      const applied = src.find((s) => s.applied);
      const left = src.filter((s) => !lineIds.has(s.source)).map((s) => parseRule(s.text)).find(Boolean) ?? null;
      let second: Reading | null = null;
      try { second = await read(this.llm, a.thread, 2, meter.as(`second reading of ${a.id}`)); } catch { second = null; }
      const v = compare({ first: a.reading, second, oldRule: applied ? parseRule(applied.text) : null, withoutRule: left, newRule });
      const [cust] = await this.db.q('select name from customer where id=$1', [a.customer]);
      const draft = v.bucket === 'contact' || v.bucket === 'ask'
        ? draftCorrection({ name: cust.name.split(' ')[0], bucket: v.bucket, units: second!.units, told: decide(applied ? parseRule(applied.text) : oldRule, second!.units).perUnit, next: decide(newRule, second!.units).perUnit, oldRule, newRule, day: longDay(a.day) }) : null;
      const row = { change: changeId, answer: a.id, ...v, second, via: a.via, generation: a.generation, draft: draft?.text ?? null, draft_by: draft?.by ?? null };
      const messageId = await this.meko.addTurn({ conversation: c.conversation, agent: 'recall_clerk', input: `Check answer ${a.id} again. We said: ${v.old}.`, output: `${v.bucket}: ${v.why}`,
        reasoning: `Without the old fact: ${v.without ?? 'not checked'}. With the new fact: ${v.next ?? 'not checked'}. Reached through: ${a.via}.`, plan: ['take the old fact away', 'put the new fact in', 'compare by rule'], meta: { verdict: row }, seed: `${changeId}:${a.id}` });
      await this.saveVerdict(row, messageId);
      await meter.send(c.conversation, 'recall_clerk');
      n++; o.onStep?.(n, rows.length - done.size);
    }
    await this.db.q('update change set status=\'checked\' where id=$1 and status=\'confirmed\'', [changeId]);
    return { candidates: rows.length, checkedNow: n, alreadyDone: done.size, restored, copies: copies.length };
  }
  private saveVerdict(r: any, messageId: string) {
    return this.db.q(`insert into verdict(change,answer,bucket,old_conclusion,without_conclusion,new_conclusion,why,second_reading,via,generation,draft,draft_by,draft_status,message_id)
      values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) on conflict do nothing`, [r.change, r.answer, r.bucket, r.old, r.without, r.next, r.why, JSON.stringify(r.second), r.via, r.generation, r.draft, r.draft_by, r.draft ? 'waiting' : null, messageId]);
  }
  /** Read finished checks back from the Meko conversation, in case Postgres lost them. */
  async restore(changeId: string, conversation: string) {
    const have = new Set((await this.db.q('select answer from verdict where change=$1', [changeId])).map((r) => r.answer));
    let n = 0;
    for (const t of await this.meko.getConversation(conversation, 'recall_clerk')) {
      const v = t.meta?.verdict;
      if (v && v.change === changeId && !have.has(v.answer)) { await this.saveVerdict(v, t.id); n++; }
    }
    return n;
  }
  async reviewDraft(changeId: string, answer: string, who: string, decision: 'approved' | 'rejected', text?: string) {
    if (!who) throw new NeedsApproval('A person has to review each message.');
    const r = await this.db.q('update verdict set draft_status=$3, draft=coalesce($4,draft), draft_by=case when $4::text is null then draft_by else \'person\' end where change=$1 and answer=$2 and draft is not null returning answer', [changeId, answer, decision, text ?? null]);
    if (!r.length) throw new Error('There is no draft for that answer.');
    const [c] = await this.db.q('select day from change where id=$1', [changeId]);
    await this.approval('customer message', `${changeId}/${answer}`, who, decision, c.day, 'Demo: nothing was sent.');
  }
  /** New fact in, old fact and everything written from it out, notice filed. In that order, so there is never a gap. */
  async replaceFact(changeId: string, who: string) {
    if (!who) throw new NeedsApproval('A person has to approve replacing the shared fact.');
    const [c] = await this.db.q('select * from change where id=$1', [changeId]);
    if (c.status !== 'checked') throw new Error('Check the old answers before retiring the fact they rest on.');
    // A person may bring an old range back. Then the note that forbids it has to go first.
    for (const w of await this.withdrawn()) if (sameRule(w.rule, parseRule(c.new_text))) {
      const [m] = await this.db.q('select * from memory_node where id=$1', [w.id]);
      await this.meko.retire({ conversation: c.conversation, agent: m?.agent ?? 'recall_clerk', id: w.id, promoted: m?.promoted ?? true });
      await this.db.q("update memory_node set status='retired', retired_how='brought back' where id=$1", [w.id]);
    }
    const newId = await this.remember({ agent: 'parts_repair', text: c.new_text, kind: 'fact', day: c.day, session: `fact-${changeId}`, title: 'Dishwasher recall, updated', why: `New notice: ${c.notice}`, supersedes: c.old_memory });
    await this.promote(newId, who, c.day);
    const line = await this.db.q(LINEAGE, [[c.old_memory]]);
    const known = await this.meko.listMemories(c.conversation, 'recall_clerk');
    const manual: string[] = [];
    for (const l of line) {
      let [m] = await this.db.q('select * from memory_node where id=$1', [l.id]);
      if (!m) { const k = known.find((x) => x.id === l.id)!; await this.db.q('insert into memory_node(id,kind,text,agent,conversation,day) values($1,$2,$3,$4,$5,$6)', [l.id, 'note', k.text, k.agent ?? 'unknown', c.conversation, 'unknown']); [m] = await this.db.q('select * from memory_node where id=$1', [l.id]); }
      const how = await this.meko.retire({ conversation: c.conversation, agent: m.agent, id: m.id, promoted: m.promoted });
      if (how === 'manual') manual.push(m.id);
      await this.db.q('update memory_node set status=\'retired\', superseded_by=$2, retired_how=$3 where id=$1', [m.id, newId, how]);
    }
    // The old notice goes too, or the next search brings the old range back. Its text stays in the filed notice.
    const { docs } = await this.candidates(changeId);
    for (const d of docs) {
      await this.meko.retireDocument(c.conversation, d.source);
      await this.db.q("insert into memory_node(id,kind,text,agent,conversation,day,status,superseded_by,retired_how) values($1,'document',$2,'parts_repair',$3,$4,'retired',$5,'done') on conflict do nothing", [d.source, d.text, c.conversation, c.day, newId]);
      line.push({ id: d.source, generation: 1, via: 'the notice document' });
    }
    // Deleting is not enough: someone can write the old range down again. Leave a shared note that says it is gone, why, and what to use.
    const [oldNode] = await this.db.q('select text from memory_node where id=$1', [c.old_memory]);
    const withdrawnId = await this.remember({ agent: 'recall_clerk', text: withdrawnText({ old: parseRule(oldNode.text)!, day: c.day, why: `the range changed in ${c.notice}`, by: newId }), kind: 'withdrawn', day: c.day, session: `withdrawn-${changeId}`, title: 'Withdrawn fact', why: `Keep a note that memory ${c.old_memory} is withdrawn.` });
    await this.promote(withdrawnId, who, c.day);
    const sheet = line.some((l) => l.via === 'quick sheet') ? await this.weeklySheet(newId, c.day, `sheet-${changeId}`) : null;
    await this.db.q('update change set status=\'replaced\', new_memory=$2 where id=$1', [changeId, newId]);
    await this.approval('replace shared fact', changeId, who, 'approved', c.day);
    const { hits } = await this.meko.search({ conversation: c.conversation, agent: 'recall_clerk', query: c.new_text, limit: 10 });
    const stillFound = hits.filter((h) => line.some((l) => l.id === h.id)).map((h) => h.id);
    const report = await this.report(changeId);
    const hash = await this.meko.putArtifact({ conversation: c.conversation, agent: 'recall_clerk', filename: `recall-notice-${changeId}.md`, text: report });
    await this.db.q('update change set report=$2 where id=$1', [changeId, hash]);
    await this.meko.addTurn({ conversation: c.conversation, agent: 'recall_clerk', input: `Approved by ${who}: replace the shared fact.`, output: `New memory ${newId}. Retired: ${line.map((l) => l.id).join(', ')}. Notice filed as artifact ${hash}.`, reasoning: manual.length ? `This server needs a person to delete ${manual.join(', ')} on the Collective Memory page. Until then our agents skip them.` : 'Old memories no longer come back from search.', plan: ['add new', 'share new', 'retire old', 'file the notice'], meta: { replaced: { newId, retired: line.map((l) => l.id), report: hash } }, seed: `${changeId}:replaced` });
    return { newId, retired: line.map((l) => l.id), manual, stillFound, withdrawn: withdrawnId, sheet: sheet?.id ?? null, report: hash };
  }

  // ---------- reading it back ----------
  async report(changeId: string) {
    const [c] = await this.db.q('select * from change where id=$1', [changeId]);
    const [old] = await this.db.q('select * from memory_node where id=$1', [c.old_memory]);
    const v = await this.db.q('select v.*, a.day, a.channel, cu.name from verdict v join answer a on a.id=v.answer join customer cu on cu.id=a.customer where change=$1 order by a.day, a.id', [changeId]);
    const line = await this.db.q('select n.*, e.how from memory_node n left join memory_edge e on e.child=n.id where n.superseded_by=$1', [c.new_memory ?? '']);
    const ok = await this.db.q('select * from approval order by id');
    const by = (b: Bucket) => v.filter((x) => x.bucket === b);
    const list = (b: Bucket) => by(b).map((x) => `- ${x.name}, ${x.channel}, ${x.day} (${x.answer}). We said ${words(x.old_conclusion)}. ${x.why} Message: ${x.draft_status ?? 'none'}.`).join('\n') || '- Nobody.';
    return `# Correction notice for a shared fact\n\n${REAL_AND_MADE_UP}\n\n## What changed\n\n- Before: ${old.text}\n- After: ${c.new_text}\n- Source: ${c.notice}\n- The real notices: ${FIRST.url} and ${WIDER.url}\n- Confirmed by: ${c.approved_by}\n\n## Who had been told\n\n${v.length} answers had the old fact in front of them.\n\n| Result | People |\n|---|---:|\n| Contact them, the answer is different now | ${by('contact').length} |\n| Ask them one question, we cannot tell | ${by('ask').length} |\n| Leave them, the answer still holds | ${by('no_change').length} |\n| Leave them, the answer never depended on it | ${by('not_dependent').length} |\n| A person needs to read it | ${by('needs_person').length} |\n\n### Contact\n\n${list('contact')}\n\n### Ask\n\n${list('ask')}\n\n### A person needs to read it\n\n${list('needs_person')}\n\n## Memories retired\n\n${line.map((l) => `- ${l.id}: "${l.text}" (${l.how ?? 'the fact itself'}, written by ${l.agent} on ${l.day})`).join('\n') || '- None yet.'}\n\n## Who approved what\n\n${ok.map((x) => `- ${x.what}: ${x.decision} by ${x.who}, ${x.ref}`).join('\n')}\n`;
  }
  /** One decision on one page. The facts come from the receipt stored in Meko, not from Postgres. */
  async story(answerId: string) {
    const [a] = await this.db.q('select a.*, c.name from answer a join customer c on c.id=a.customer where a.id=$1', [answerId]);
    if (!a) return null;
    const turn = (await this.meko.getConversation(a.conversation, a.agent)).find((t) => t.id === a.message_id);
    const r = turn?.meta?.receipt;
    const calls = (await this.meko.trace(a.conversation)).filter((c) => c.tool === 'context_search');
    const [src] = await this.db.q('select s.*, n.agent as writer, n.day as written, n.kind as nkind, n.approved_by, n.conversation as wrote_in from answer_source s left join memory_node n on n.id=s.source where answer=$1 and applied', [answerId]);
    const parents = src ? await this.db.q('select n.*, e.how from memory_edge e join memory_node n on n.id=e.parent where e.child=$1', [src.source]) : [];
    const [v] = await this.db.q('select v.*, c.old_memory, c.new_text, c.notice, c.day as changed, c.approved_by, c.conversation as change_conversation from verdict v join change c on c.id=v.change where answer=$1', [answerId]);
    const agent = AGENTS[a.agent].name;
    const steps: { title: string; text: string; proof: object }[] = [];
    const add = (title: string, text: string, proof: object) => steps.push({ title, text, proof });
    add(`${a.name} asked`, `"${turn?.input ?? a.said}"`, { day: a.day, channel: a.channel, conversation: a.conversation, message: a.message_id });
    add(`${agent} looked it up`, r ? `It got ${r.received.length} notes back and was allowed to use ${r.received.filter((x: any) => x.shown).length}.${r.looked_twice ? ' The first search did not bring up the recall, so it looked once more by subject.' : ''}${r.set_aside ? ` ${r.set_aside} notes Meko had saved from customers' own messages were set aside, so nobody else's details went into this answer.` : ''}` : 'The receipt is missing from Meko.', { received: r?.received ?? null, logged_by_meko: calls });
    if (src) {
      const writer = src.writer ? AGENTS[src.writer]?.name ?? src.writer : null;
      const from = src.kind === 'document' ? 'This is the notice document itself.'
        : src.nkind === 'fact' ? `Written by ${writer} on ${longDay(src.written)}${src.approved_by ? ` and shared with every desk by ${src.approved_by}` : ''}.`
        : src.nkind === 'derived' ? `Written by ${writer} on ${longDay(src.written)}, from this earlier note: "${parents[0]?.text}"`
        : `${writer ? `Written by ${writer}. ` : ''}It has no link to where it came from.${parents.length ? ` Its wording gives the same range as this note: "${parents[0].text}"` : ''}`;
      add('It used one of them', `"${src.text.replace(/\s+/g, ' ')}" ${from}`, { memory: src.source, kind: src.nkind ?? src.kind, parents: parents.map((p: any) => ({ id: p.id, how: p.how })) });
    }
    add('A fixed rule decided', r?.reading.topic === 'product_safety' ? `${r.reading.units.length ? r.reading.units.map((u: any) => `${u.model ?? 'Model not given'}, ${u.code ? codeLabel(u.code) : 'serial code not given'}`).join('; ') : 'No dishwasher details given'}. The recall as this note had it: ${r.rule ? rangeOf(r.rule, r.reading) : 'none found'}. Result: ${words(a.conclusion)}.` : 'The question was not about safety, so the recall rule was not applied.', { rule: r?.rule, per_unit: a.per_unit });
    add(`${agent} answered`, `"${turn?.output ?? a.reply}"`, { reasoning: turn?.reasoning });
    if (v) {
      add('Then the fact changed', `"${v.new_text}" Source: ${v.notice}. Confirmed by ${v.approved_by} on ${longDay(v.changed)}.`, { change: v.change });
      add('We worked it out again', `Without the old note: ${words(v.without_conclusion)}. With the new one: ${words(v.new_conclusion)}. ${v.why}`, { via: v.via, generation: v.generation, message: v.message_id, conversation: v.change_conversation });
      add(BUCKET_TITLE[v.bucket as Bucket], v.draft ? `"${v.draft}" Status: ${v.draft_status}. Nothing is sent in this demo.` : v.bucket === 'needs_person' ? 'A person reads this chat before anything is decided. No message was written.' : 'No message is needed.', { draft_by: v.draft_by });
    }
    return { answer: answerId, customer: a.name, conclusion: a.conclusion, bucket: v?.bucket ?? null, receipt_found: !!r, steps };
  }
  async state() {
    const q = this.db.q.bind(this.db);
    return {
      memories: await q('select * from memory_node order by day, id'), links: await q('select * from memory_edge'),
      answers: await q('select a.*, c.name, c.reach, (select json_agg(json_build_object(\'source\',s.source,\'label\',s.label,\'kind\',s.kind,\'shown\',s.shown,\'applied\',s.applied,\'text\',s.text) order by s.rank) from answer_source s where s.answer=a.id) as sources from answer a join customer c on c.id=a.customer order by a.day, a.id'),
      changes: await q('select * from change order by id'), verdicts: await q('select * from verdict order by answer'), approvals: await q('select * from approval order by id'), refusals: await q('select * from refusal order by day, id'),
    };
  }
}
/** The range for the customer's own model, or the plain fact that the table does not list it. */
const rangeOf = (r: Rule, reading: Reading) => { const u = reading.units.find((x) => x.model); const row = u && rowOf(r, u.model); return !u ? 'no model to look up' : row ? `for ${u.model}, ${rangeText(row)}` : `${u.model} is not listed`; };
export const BUCKET_TITLE: Record<Bucket, string> = { contact: 'Contact this person', ask: 'Ask this person one question', no_change: 'Leave them: the answer still holds', not_dependent: 'Leave them: it never depended on that fact', needs_person: 'A person needs to read this one' };
export const words = (c: string | null) => ({ safe_to_use: '"not in the recall"', stop_using: '"stop using it"', cannot_tell: '"we cannot tell yet"', no_basis: 'no basis for an answer', not_applicable: 'not a safety question' } as any)[c ?? ''] ?? 'not checked';
export const longDay = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
export { sha };
