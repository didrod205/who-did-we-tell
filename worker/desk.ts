// What the live desk does with one request. No Cloudflare code here, so the tests run it as it is.
import { createHmac, timingSafeEqual } from 'node:crypto';
import type { ContextLayer, Hit } from '../src/meko.ts';
import type { Ask, Llm } from '../src/llm.ts';
import { askFirstReply, read, stillMissing } from '../src/reader.ts';
import { answerLive, cleanText, ifYouOwnOne, MAX_CHARS, oneMachine, type Note } from '../src/live.ts';
import { OLD_END, REAL_END, WIDER } from '../src/notices.ts';
import { codeLabel, isCode, lessonText, monthNo, parseLesson, parseRule, withdrawnText, type AskFor, type Reading } from '../src/rule.ts';
import { checkAgain, count, factText, notice, statesOld, widened, type Checked, type Told } from '../src/change.ts';
import { LEFT, TOLD, type DeskDb, type Rows } from '../src/desk-db.ts';
import { cleanAsk, readOwn } from '../src/own-read.ts';
import type { Turn } from './limits.ts';

export interface Meter { take(visitor: string, free?: boolean): Promise<Turn>; giveBack(visitor: string, free?: boolean): Promise<void>; secondLook(): Promise<boolean>; mayRead(visitor: string): Promise<boolean>; ready(visitor: string): Promise<object>; counts(): Promise<object>; ownTake(visitor: string, n: number): Promise<{ ok: boolean; why?: string }> }
export type Desk = {
  meko: ContextLayer; llm: Llm; /** The same model, counted apart, for chats a visitor pastes in. */ own?: Llm; meter: Meter; secret: string; origins: string[];
  /** The only memories and documents an answer may use: id to kind. Anything else, such as notes Meko made from other visitors, is left out. */
  seeds: Record<string, string>;
  /** Who rested on what. Without it a visitor can still ask, and the page works out the rest from the saved run. */
  db?: DeskDb;
  /** A search saved in Meko as a test prompt. It is run again once a visitor's lesson is in. */
  prompt?: string;
  now?: () => Date; id?: () => string; later?: (p: Promise<unknown>) => void;
};
const AGENT = 'store_chat', OTHER = 'returns_desk';
const LOOKUP = 'Dishwasher recall: which models and serial codes are in it, stop using';
/** The story's own calendar. The visitor asks between the two notices, when "not in this recall" was what the notice said. */
export const STORY = { asked: '2016-06-14', changed: WIDER.day, after: '2017-10-23' };
/** What the next customer writes. Made up, and the same for every visitor. */
export const NEXT_ASKS = 'Is my dishwasher from your store on the recall list?';
const mac = (secret: string, s: string) => createHmac('sha256', secret).update(s).digest('hex').slice(0, 40);
const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const reply = (status: number, body: object, origin: string) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', 'access-control-allow-origin': origin, vary: 'origin' } });

export async function handle(req: Request, d: Desk): Promise<Response> {
  const origin = req.headers.get('origin') ?? ''; const path = new URL(req.url).pathname.replace(/^\/desk/, '');
  if (!d.origins.includes(origin)) return new Response('This desk only answers its own page.', { status: 403 });
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: { 'access-control-allow-origin': origin, 'access-control-allow-methods': 'POST', 'access-control-allow-headers': 'content-type,x-desk-pass', 'access-control-max-age': '86400', vary: 'origin' } });
  if (req.method !== 'POST') return reply(405, { error: 'POST only' }, origin);
  let body: any; const raw = await req.text(); if (raw.length > (path === '/read' ? 40_000 : 2000)) return reply(413, { error: 'Too long' }, origin);
  try { body = JSON.parse(raw); } catch { return reply(400, { error: 'Not JSON' }, origin); }
  const owner = same(req.headers.get('x-desk-pass') ?? '', mac(d.secret, 'owner'));
  // The address is never stored. A keyed hash of it, new every day, is.
  const visitor = mac(d.secret, `${req.headers.get('cf-connecting-ip') ?? 'none'}|${(d.now?.() ?? new Date()).toISOString().slice(0, 10)}`).slice(0, 16);
  if (path === '/read') return readChats(body, d.own, d.meter, visitor, origin);
  if (path === '/ask') return ask(body, d, visitor, owner, origin);
  if (path === '/find') return find(body, d, visitor, origin);
  if (path === '/change') return body?.stream === true ? inSteps((tell) => change(body, d, visitor, origin, tell), d, origin) : change(body, d, visitor, origin);
  if (path === '/teach') return teach(body, d, visitor, origin);
  if (path === '/again') return again(body, d, visitor, origin);
  if (path === '/next') return next(body, d, visitor, origin);
  if (path === '/ready') return reply(200, await d.meter.ready(visitor), origin);
  if (path === '/approve') return approve(body, d, visitor, origin);
  if (path === '/counts' && owner) return reply(200, await d.meter.counts(), origin);
  return reply(404, { error: 'No such call' }, origin);
}

/** Reads up to six chats a visitor pasted. It is given a model and a counter and nothing else: no Meko, no database, no log of what was sent. The answer goes back and that is all. */
async function readChats(b: any, llm: Llm | undefined, meter: Meter, visitor: string, origin: string) {
  const kind = b?.kind === 'days' ? 'days' as const : 'products' as const, from = b?.from === 'purchase' ? 'purchase' as const : 'delivery' as const, product = String(b?.product ?? '').replace(/[^\p{L}\p{N} ,+-]/gu, ' ').slice(0, 60);
  const chats = Array.isArray(b?.chats) && b.chats.length > 0 && b.chats.length <= 6 ? b.chats.map((c: any) => cleanAsk(c, kind, from, product)) : []; if (!chats.length || chats.includes(null)) return reply(400, { error: 'One to six chats, each with lines and the numbers found in them.' }, origin);
  if (!llm) return reply(503, { resting: true, why: 'error' }, origin); const may = await meter.ownTake(visitor, chats.length); if (!may.ok) return reply(429, { resting: true, why: may.why }, origin);
  const readings = await Promise.all(chats.map((c: any) => readOwn(llm, c).catch(() => null))); return reply(200, { readings, model: llm.name, saved: false }, origin);
}

type Tell = (step: string, data: object) => void;
/** The same answer, but each finished step is sent as a line of its own while the work goes on. The last line holds the whole response. */
function inSteps(run: (tell: Tell) => Promise<Response>, d: Desk, origin: string) {
  const { readable, writable } = new TransformStream(); const w = writable.getWriter(); const text = new TextEncoder();
  const send = (o: object) => w.write(text.encode(JSON.stringify(o) + '\n')).catch(() => {});
  const work = (async () => {
    const r = await run((step, data) => { send({ step, ...data }); });
    await send({ step: 'done', status: r.status, body: await r.json() });
    await w.close().catch(() => {});
  })();
  // If the visitor leaves halfway, the change is still finished.
  d.later?.(work);
  return new Response(readable, { headers: { 'content-type': 'application/x-ndjson', 'cache-control': 'no-store', 'access-control-allow-origin': origin, vary: 'origin' } });
}

async function ask(b: any, d: Desk, visitor: string, owner: boolean, origin: string) {
  const said = cleanText(b?.said); const model = String(b?.label?.model ?? ''), code = String(b?.label?.code ?? '');
  if (!said || said.length > MAX_CHARS) return reply(400, { error: `Write 1 to ${MAX_CHARS} characters.` }, origin);
  if (!/^[A-Z0-9]{6,12}$/.test(model) || !isCode(code)) return reply(400, { error: 'That label does not look right.' }, origin);
  const turn = await d.meter.take(visitor, owner); if (!turn.ok) return reply(429, { resting: true, why: turn.why }, origin);
  let saving = false;
  try {
    const session = `live-${d.id?.() ?? crypto.randomUUID()}`; const day = STORY.asked;
    const conversation = await d.meko.conversation(AGENT, session, 'Live desk: a visitor', { live: true, day });
    const spent: { name: string; input: number; output: number }[] = [];
    const reading = (pass: 1 | 2) => read(d.llm, said, pass, (input, output) => { spent.push({ name: pass === 1 ? 'read the customer' : 'second reading', input, output }); }).then((r) => oneMachine(r, said));
    // Both readings are taken now, so the check after the recall grows needs no second live call.
    const [found, first, second] = await Promise.all([d.meko.search({ conversation, agent: AGENT, query: said, limit: 20 }), reading(1), reading(2).catch((): Reading | null => null)]);
    const pick = (hits: Hit[]): Note[] => hits.filter((h) => d.seeds[h.id]).map((h) => ({ id: h.id, kind: d.seeds[h.id], text: h.text }));
    let notes = pick(found.hits); let dropped = found.hits.length - notes.length + (found.setAside ?? 0); let failed = found.failed; let twice = false;
    let a = answerLive(said, first, notes);
    if (a.conclusion === 'no_basis' && await d.meter.secondLook()) {
      const more = await d.meko.search({ conversation, agent: AGENT, query: LOOKUP, limit: 20 }); twice = true; failed = more.failed;
      notes = [...notes, ...pick(more.hits).filter((n) => !notes.some((x) => x.id === n.id))]; a = answerLive(said, first, notes);
    }
    // A search that failed is not "no recall found". Say the desk is resting instead.
    if (a.conclusion === 'no_basis' && failed.length) throw new Error(`Search failed: ${failed.join(', ')}`);
    const received = notes.map((n, i) => ({ s: `S${i + 1}`, id: n.id, kind: n.kind, shown: true, applied: n.id === a.applied }));
    const receipt = { live: true, story_day: day, asked_at: (d.now?.() ?? new Date()).toISOString(), label: { model, code }, reading: first, second_reading: second, conclusion: a.conclusion, per_unit: a.per_unit, rule: a.rule, received, set_aside: dropped, looked_twice: twice };
    saving = true;
    const message = await d.meko.addTurn({ conversation, agent: AGENT, input: said, output: a.reply, reasoning: `${a.applied ? `Used ${a.applied}. ` : 'Used no memory. '}Conclusion by rule: ${a.conclusion}.`, plan: ['context_search', 'read the customer twice', 'apply the recall rule', 'reply'], meta: { receipt }, seed: session });
    const tokens = (async () => { for (const s of spent) await d.meko.trackTokens?.({ conversation, agent: AGENT, model: d.llm.name, ...s }); })().catch(() => {});
    d.later ? d.later(tokens) : await tokens;
    const link = keepLink(d, markOf(d, conversation), { conversation, message, said, reply: a.reply, receipt: { ...receipt, received: received.map((r) => ({ ...r, text: notes.find((n) => n.id === r.id)!.text })) } }).catch((e) => console.log('link:', String(e?.message).slice(0, 160))); // tried again at /change
    d.later ? d.later(link) : await link;
    return reply(200, { live: true, day, asked_at: receipt.asked_at, said, reply: a.reply, if_you_own_one: ifYouOwnOne([...first.units, ...(second?.units ?? []), { model, code }]), reading: first, second_reading: second, conclusion: a.conclusion, notes: received.map((r) => ({ ...r, text: notes.find((n) => n.id === r.id)!.text })), set_aside: dropped, conversation, message, key: mac(d.secret, conversation), model: d.llm.name, left: turn.left }, origin);
  } catch (e) {
    if (!saving) await d.meter.giveBack(visitor, owner);
    console.log('live desk:', String((e as Error).message).slice(0, 200));
    return reply(503, { resting: true, why: 'error' }, origin);
  }
}

/** Finding "you": the receipt is read back from Meko, not from the browser. Only the key given with the answer opens it. */
async function find(b: any, d: Desk, visitor: string, origin: string) {
  const conversation = String(b?.conversation ?? ''), key = String(b?.key ?? '');
  if (!/^[a-f0-9-]{16,64}$/.test(conversation) || !same(key, mac(d.secret, conversation))) return reply(403, { error: 'Not your conversation' }, origin);
  if (!await d.meter.mayRead(visitor)) return reply(429, { resting: true, why: 'you' }, origin);
  try {
    // A turn can take a few seconds to become readable.
    for (let i = 0; i < 4; i++) {
      const t = (await d.meko.getConversation(conversation, AGENT)).find((x) => x.meta?.receipt?.live);
      if (t) { const log = await d.meko.trace(conversation).catch(() => []); return reply(200, { message: t.id, said: t.input, reply: t.output, receipt: t.meta.receipt, trace: log.map(({ tool, ok, memories, knowledge, steps }) => ({ tool, ok, memories, knowledge, steps })) }, origin); }
      await new Promise((r) => setTimeout(r, 1200));
    }
    return reply(404, { error: 'Not readable yet' }, origin);
  } catch { return reply(503, { resting: true, why: 'error' }, origin); }
}

// ---------- the visitor's own change ----------
// A visitor's memories carry the visitor's mark as their agent. Meko searches across agents, so the mark is checked on every hit, against the ids Postgres holds for this visitor.
const markOf = (d: Desk, conversation: string) => `visitor-${mac(d.secret, `mark|${conversation}`).slice(0, 16)}`;
const HOURS = 12;
type Visit = { to_code: string; old_memory: string; new_memory: string | null; withdrawn_memory: string | null; asked_again: boolean; notice_hash: string | null; approved: boolean };
const factOf = (d: Desk) => Object.keys(d.seeds).find((k) => d.seeds[k] === 'fact')!;

/** The answer and what it rested on, as rows only this visitor can see. */
async function keepLink(d: Desk, mark: string, a: { conversation: string; message: string; said: string; reply: string; receipt: any }) {
  await d.db?.as(mark, (db) => writeLink(db, mark, `you-${a.message}`, 'live chat', AGENT, a));
}
async function writeLink(db: Rows, mark: string, id: string, channel: string, agent: string, a: { conversation: string; message: string; said: string; reply: string; receipt: any }) {
  const r = a.receipt;
  await db.q(`insert into answer(id, owner, customer, channel, agent, day, said, thread, reading, second_reading, conclusion, reply, conversation, message_id) values ($1,$2,'You',$3,$4,$5,$6,$6,$7,$8,$9,$10,$11,$12) on conflict do nothing`,
    [id, mark, channel, agent, r.story_day, a.said, JSON.stringify(r.reading), r.second_reading && JSON.stringify(r.second_reading), r.conclusion, a.reply, a.conversation, a.message]);
  const rows = r.received as { id: string; kind: string; applied: boolean; text: string }[]; if (!rows.length) return;
  await db.q(`insert into answer_source(answer, source, owner, kind, rank, shown, applied, text) select $1, x.source, $2, x.kind, x.rank, true, x.applied, x.text from json_to_recordset($3) as x(source text, kind text, rank int, applied boolean, text text) on conflict do nothing`,
    [id, mark, JSON.stringify(rows.map((x, i) => ({ source: x.id, kind: x.kind, rank: i, applied: x.applied, text: x.text })))]);
}
type Open = { conversation: string; mark: string };
async function open(b: any, d: Desk, visitor: string, origin: string): Promise<Open | Response> {
  const conversation = String(b?.conversation ?? ''), key = String(b?.key ?? '');
  if (!/^[a-f0-9-]{16,64}$/.test(conversation) || !same(key, mac(d.secret, conversation))) return reply(403, { error: 'Not your conversation' }, origin);
  if (!d.db) return reply(503, { resting: true, why: 'error' }, origin);
  if (!await d.meter.mayRead(visitor)) return reply(429, { resting: true, why: 'you' }, origin);
  return { conversation, mark: markOf(d, conversation) };
}
async function receiptOf(d: Desk, conversation: string) {
  for (let i = 0; i < 4; i++) { const t = (await d.meko.getConversation(conversation, AGENT)).find((x) => x.meta?.receipt?.live); if (t) return t; await new Promise((r) => setTimeout(r, 1200)); }
  return null;
}
const visitOf = async (db: Rows) => (await db.q<Visit>("select * from visit where owner = current_setting('desk.visitor', true)"))[0];
const lessonOf = async (db: Rows): Promise<{ id: string; text: string } | null> => (await db.q<{ id: string; text: string }>("select id, text from memory_node where owner = current_setting('desk.visitor', true) and kind = 'lesson'"))[0] ?? null;
/** One recursive query finds everyone who was told, then the rule runs again for each. */
async function checkEveryone(d: Desk, db: Rows, to: string, tell: Tell = () => {}) {
  const fact = factOf(d); const [f] = await db.q<{ text: string }>('select text from memory_node where id = $1', [fact]); const old = parseRule(f.text)!, now = widened(to);
  const told = (await db.q<Told>(TOLD, [fact])).filter((t) => t.agent !== OTHER || !t.you);
  tell('found', { rows: told.length, yours: told.some((t) => t.you), sql: TOLD.trim(), ran_on: d.db!.label });
  return { fact, oldText: f.text, old, now, told, people: told.map((t) => checkAgain(t, old, now)) };
}
const shown = (people: Checked[]) => people.map(({ id, you, name, channel, day, bucket, next, why, via, generation, draft }) => ({ id, you, name, channel, day, bucket, next, why, via, generation, draft }));

/** The visitor sets the last serial code and approves it. A new fact goes into Meko, the old one is withdrawn for this visitor only, and everyone who was told is checked again. */
async function change(b: any, d: Desk, visitor: string, origin: string, tell: Tell = () => {}) {
  const to = String(b?.to ?? ''); if (!isCode(to) || monthNo(to) <= monthNo(OLD_END) || monthNo(to) > monthNo('9612')) return reply(400, { error: 'Pick a last serial code from 9401 to 9612. The real one is 9501.' }, origin);
  if (b?.approved !== true) return reply(403, { error: 'A person has to approve a change to a shared fact.' }, origin);
  const o = await open(b, d, visitor, origin); if (o instanceof Response) return o; const { conversation, mark } = o;
  const made: string[] = []; let claimed = false;
  try {
    const now = d.now?.() ?? new Date();
    // The receipt is read back from Meko. A new turn can take some seconds to show up there, and then the copy in Postgres stands in. The page is told which one it was.
    let t: { id: string; input: string; output: string; meta: any } | null = await receiptOf(d, conversation); const readFrom = t ? 'Meko' : 'Postgres';
    if (!t) { const [a] = await d.db!.as(mark, (db) => db.q("select a.*, (select json_agg(json_build_object('id', x.source, 'kind', x.kind, 'applied', x.applied) order by x.rank) from answer_source x where x.answer = a.id) as received from answer a where a.owner = current_setting('desk.visitor', true) and a.agent = $1", [AGENT]));
      if (!a) return reply(404, { error: 'Not readable yet' }, origin); t = { id: a.message_id, input: a.said, output: a.reply, meta: { receipt: { asked_at: new Date(a.written).toISOString(), story_day: a.day, reading: a.reading, second_reading: a.second_reading, conclusion: a.conclusion, received: a.received ?? [] } } }; }
    if (now.getTime() - Date.parse(t.meta.receipt.asked_at ?? 0) > HOURS * 3600_000) return reply(410, { error: 'This chat is from another day. Ask again to start a new one.' }, origin);
    tell('receipt', { read_from: readFrom, conversation, message: t.id });
    const received = t.meta.receipt.received.map((r: any) => ({ ...r }));
    const start = await d.db!.as(mark, async (db) => {
      claimed = (await db.q('insert into visit(owner, conversation, to_code, old_memory) values ($1,$2,$3,$4) on conflict do nothing returning owner', [mark, conversation, to, factOf(d)])).length > 0;
      const texts = new Map((await db.q<{ id: string; text: string }>("select id, text from memory_node where owner = ''")).map((x) => [x.id, x.text]));
      // The receipt keeps ids. The words come from the shared rows, which hold the same notes.
      await writeLink(db, mark, `you-${t.id}`, 'live chat', AGENT, { conversation, message: t.id, said: t.input, reply: t.output, receipt: { ...t.meta.receipt, received: received.map((r: any) => ({ ...r, text: texts.get(r.id) ?? '' })) } });
      return { visit: await visitOf(db), fact: texts.get(factOf(d))! };
    });
    let visit = start.visit;
    if (!claimed && !visit.new_memory) return reply(409, { error: 'This change is still being made.' }, origin);
    const old = parseRule(start.fact)!, day = STORY.changed, whatIf = to !== REAL_END;
    if (claimed) {
      const text = factText(widened(to));
      const add = async (text: string, kind: string) => { const id = await d.meko.addMemory({ conversation, agent: mark, text, meta: { kind, visitor: mark, replaces: factOf(d) } }); made.push(id); return id; };
      const fact = await add(text, 'fact'); tell('saved', { id: fact, text }); const why = whatIf ? `a visitor's what-if ends the expanded models at ${codeLabel(to)}` : 'CPSC notice 18-013 expanded this recall on October 20, 2017';
      const left = await add(withdrawnText({ old, day, why, by: fact }), 'withdrawn'); tell('withdrawn', { id: left, text: withdrawnText({ old, day, why, by: fact }) });
      visit = await d.db!.as(mark, async (db) => {
        await db.q("insert into memory_node(id, owner, kind, text, agent, day) values ($1,$2,'fact',$3,$2,$4), ($5,$2,'withdrawn',$6,$2,$4)", [fact, mark, text, day, left, withdrawnText({ old, day, why, by: fact })]);
        await db.q("update visit set new_memory = $1, withdrawn_memory = $2 where owner = current_setting('desk.visitor', true)", [fact, left]); return visitOf(db);
      });
    }
    const done = await d.db!.as(mark, async (db) => ({ all: await checkEveryone(d, db, visit.to_code, tell), gone: await db.q<{ id: string }>(LEFT, [factOf(d)]), mine: await db.q<{ id: string; text: string }>('select id, text from memory_node where owner = $1', [mark]) }));
    const { people } = done.all; const text = (id: string | null) => ({ id, text: done.mine.find((m) => m.id === id)?.text ?? null });
    return reply(200, { live: true, already: !claimed, to: visit.to_code, what_if: visit.to_code !== REAL_END, real_to: REAL_END, day, new_memory: text(visit.new_memory), withdrawn: text(visit.withdrawn_memory), old_memory: { id: done.all.fact, text: done.all.oldText }, no_longer_seen: done.gone.map((x) => x.id), mark, receipt: { conversation, message: t.id, read_from: readFrom },
      counts: count(people), told: people.length, you: shown(people).find((p) => p.you) ?? null, people: shown(people), sql: { text: TOLD.trim(), params: [done.all.fact], rows: people.length, ran_on: d.db!.label } }, origin);
  } catch (e) {
    // Half a change is worse than none: take back what was written, so the visitor can try again.
    if (claimed) { for (const id of made) await d.meko.retire({ conversation, agent: mark, id, promoted: false }).catch(() => {}); await d.db!.as(mark, (db) => db.q("delete from visit where owner = current_setting('desk.visitor', true)")).catch(() => {}); }
    console.log('change:', String((e as Error).message).slice(0, 200)); return reply(503, { resting: true, why: 'error' }, origin);
  }
}

/** The app counts why people could not be checked and proposes one habit. The visitor approves it, and it is saved in Meko for their visit. No turn. */
async function teach(b: any, d: Desk, visitor: string, origin: string) {
  if (b?.approved !== true) return reply(403, { error: 'A person has to approve a shared lesson.' }, origin);
  const o = await open(b, d, visitor, origin); if (o instanceof Response) return o; const { conversation, mark } = o;
  try {
    const got = await d.db!.as(mark, async (db) => { const visit = await visitOf(db); if (!visit?.new_memory) return null; return { visit, lesson: await lessonOf(db), all: await checkEveryone(d, db, visit.to_code) }; });
    if (!got) return reply(409, { error: 'Change the fact first.' }, origin);
    const ids = new Set(got.all.people.filter((p) => p.bucket === 'ask').map((p) => p.id)); const units = got.all.told.filter((t) => ids.has(t.id)).map((t) => t.second_reading?.units ?? []);
    const missing = Object.fromEntries((['model', 'serial code'] as AskFor[]).map((k) => [k, units.filter((u) => stillMissing(u, [k]).length).length]));
    const what = (Object.keys(missing) as AskFor[]).filter((k) => missing[k]); let lesson = got.lesson;
    if (!what.length) return reply(409, { error: 'Nobody is under Ask, so there is nothing to teach.' }, origin);
    if (!lesson) {
      const day = STORY.after; const text = lessonText({ day, asked: ids.size, of: got.all.people.length, what, change: got.visit.new_memory! });
      const id = await d.meko.addMemory({ conversation, agent: mark, text, meta: { kind: 'lesson', visitor: mark } }); lesson = { id, text };
      try { await d.db!.as(mark, (db) => db.q("insert into memory_node(id, owner, kind, text, agent, day) values ($1,$2,'lesson',$3,$2,$4)", [id, mark, text, day])); }
      catch (e) { await d.meko.retire({ conversation, agent: mark, id, promoted: false }).catch(() => {}); throw e; }
    }
    // Meko's own self-learning runs one saved question again, now that something was added. If it cannot, the lesson still stands.
    const replayed = d.prompt ? await d.meko.replaySearch?.(conversation, { prompt: d.prompt }).then((r) => ({ question: NEXT_ASKS, prompt: d.prompt, added: r.added }), (e) => { console.log('verify:', String(e?.message).slice(0, 160)); return null; }) ?? null : null;
    const waiting = got.all.told.filter((t) => ids.has(t.id)).map((t) => ({ id: t.id, you: t.you, name: t.you ? 'You' : t.customer, day: t.day, said: t.said, missing: stillMissing(t.second_reading?.units ?? [], what) }));
    return reply(200, { live: true, lesson, asked: ids.size, of: got.all.people.length, missing, waiting, replayed }, origin);
  } catch (e) { console.log('teach:', String((e as Error).message).slice(0, 200)); return reply(503, { resting: true, why: 'error' }, origin); }
}

/** Another agent gets the same question. It searches Meko itself and has to come up with the new answer by what it finds. */
async function again(b: any, d: Desk, visitor: string, origin: string) {
  const o = await open(b, d, visitor, origin); if (o instanceof Response) return o; const { conversation: first, mark } = o; let saving = false, claimed = false;
  try {
    const got = await d.db!.as(mark, async (db) => {
      const visit = await visitOf(db); if (!visit?.new_memory) return null;
      claimed = (await db.q("update visit set asked_again = true where owner = current_setting('desk.visitor', true) and not asked_again returning owner")).length > 0;
      const [q] = await db.q<{ said: string }>("select said from answer where owner = current_setting('desk.visitor', true) and agent = $1", [AGENT]);
      const [old] = await db.q<{ text: string }>('select text from memory_node where id = $1', [visit.old_memory]);
      return { visit, lesson: await lessonOf(db), said: q.said, old: parseRule(old.text)!, gone: new Set((await db.q<{ id: string }>(LEFT, [visit.old_memory])).map((x) => x.id)) };
    });
    if (!got) return reply(409, { error: 'Change the fact first.' }, origin);
    if (!claimed) return reply(409, { error: 'The returns desk has already answered this one.' }, origin);
    const { visit, lesson, said, old, gone } = got; const mine = new Set([visit.new_memory, visit.withdrawn_memory, lesson?.id]); const day = STORY.after;
    const conversation = await d.meko.conversation(OTHER, `again-${mark}`, 'Live desk: the same question at returns', { live: true, day, visitor: mark });
    const spent: { input: number; output: number }[] = [];
    const [found, reading] = await Promise.all([d.meko.search({ conversation, agent: OTHER, query: said, limit: 20 }), read(d.llm, said, 1, (input, output) => { spent.push({ input, output }); }).then((r) => oneMachine(r, said))]);
    let hits = found.hits.filter((h) => h.agent === mark && mine.has(h.id)), by = 'context_search';
    if (!hits.some((h) => h.id === visit.new_memory) && await d.meter.secondLook()) {
      by = 'memory_search with run_id'; hits = (await d.meko.searchWithin({ conversation: first, agent: OTHER, query: said })).filter((h) => h.agent === mark && mine.has(h.id)).map((h) => ({ ...h, kind: 'memory' as const }));
    }
    if (found.failed.length && !hits.length) throw new Error(`Search failed: ${found.failed.join(', ')}`);
    const shared = found.hits.filter((h) => d.seeds[h.id]); const kept = shared.filter((h) => !gone.has(h.id) && !statesOld(h.text, old)); const oldOnes = shared.filter((h) => !kept.includes(h));
    const others = found.hits.length - shared.length - found.hits.filter((h) => h.agent === mark && mine.has(h.id)).length + (found.setAside ?? 0);
    const notes: Note[] = [...hits.map((h) => ({ id: h.id, kind: h.id === visit.new_memory ? 'fact' : h.id === lesson?.id ? 'lesson' : 'withdrawn', text: h.text })), ...kept.map((h) => ({ id: h.id, kind: d.seeds[h.id], text: h.text }))];
    const a = answerLive(said, reading, notes.filter((n) => n.kind !== 'withdrawn' && n.kind !== 'lesson'));
    // The lesson matters only when a detail is missing. If the search did not bring it, the copy in Postgres does, and the page is told.
    const lessonFrom = !lesson ? null : hits.some((h) => h.id === lesson.id) ? 'Meko' : 'Postgres'; if (lesson && lessonFrom === 'Postgres') notes.push({ id: lesson.id, kind: 'lesson', text: lesson.text });
    const missing = lesson && a.conclusion === 'cannot_tell' ? stillMissing(reading.units, parseLesson(lesson.text) ?? []) : []; const askedFirst = missing.length ? { missing, because_of: lesson!.id } : null;
    if (askedFirst) a.reply = askFirstReply(missing);
    const received = notes.map((n, i) => ({ s: `S${i + 1}`, id: n.id, kind: n.kind, shown: true, applied: n.id === a.applied, text: n.text }));
    const receipt = { live: true, again: true, visitor: mark, first, story_day: day, reading, second_reading: null, conclusion: a.conclusion, per_unit: a.per_unit, rule: a.rule, received: received.map(({ text, ...r }) => r), withdrawn_for_you: oldOnes.map((h) => h.id), set_aside: others, found_by: by, asked_first: askedFirst };
    saving = true;
    const message = await d.meko.addTurn({ conversation, agent: OTHER, input: said, output: a.reply, reasoning: `${a.applied ? `Used ${a.applied}. ` : 'Used no memory. '}Left out ${oldOnes.length} withdrawn. ${askedFirst ? `Lesson ${askedFirst.because_of} says to ask for the ${missing.join(' and ')} first. ` : ''}Conclusion by rule: ${a.conclusion}.`, plan: ['context_search', 'leave out what was withdrawn', 'read the customer', 'apply the recall rule', 'reply'], meta: { receipt }, seed: `again-${mark}` });
    const rest = (async () => { for (const s of spent) await d.meko.trackTokens?.({ conversation, agent: OTHER, model: d.llm.name, name: 'read the customer', ...s }); await d.db!.as(mark, (db) => writeLink(db, mark, `you-again-${message}`, 'returns', OTHER, { conversation, message, said, reply: a.reply, receipt: { ...receipt, received } })); })().catch((e) => console.log('after again:', String(e?.message).slice(0, 160)));
    d.later ? d.later(rest) : await rest;
    return reply(200, { live: true, agent: OTHER, day, said, reply: a.reply, conclusion: a.conclusion, reading, notes: received, withdrawn_for_you: oldOnes.map((h) => ({ id: h.id, text: h.text })), set_aside: others, found_by: by, asked_first: askedFirst, lesson_from: lessonFrom, conversation, message }, origin);
  } catch (e) {
    if (claimed && !saving) await d.db!.as(mark, (db) => db.q("update visit set asked_again = false where owner = current_setting('desk.visitor', true)")).catch(() => {});
    console.log('again:', String((e as Error).message).slice(0, 200)); return reply(503, { resting: true, why: 'error' }, origin);
  }
}

/** After the lesson: the next customer, whoever the visitor was. The returns desk searches Meko for what this visitor's desks know, and asks before it answers. The search is real. The chat is not saved, so it uses no turn. */
async function next(b: any, d: Desk, visitor: string, origin: string) {
  const o = await open(b, d, visitor, origin); if (o instanceof Response) return o; const { conversation, mark } = o;
  try {
    const got = await d.db!.as(mark, async (db) => ({ visit: await visitOf(db), lesson: await lessonOf(db) })); if (!got.visit?.new_memory || !got.lesson) return reply(409, { error: 'Share the lesson first.' }, origin);
    const { visit, lesson } = got;
    const [found, reading] = await Promise.all([d.meko.searchWithin({ conversation, agent: OTHER, query: NEXT_ASKS }), read(d.llm, NEXT_ASKS, 1)]);
    const mine = found.filter((h) => h.agent === mark); const own = await d.db!.as(mark, (db) => db.q<{ id: string; text: string }>("select id, text from memory_node where owner = current_setting('desk.visitor', true)"));
    const from = mine.some((h) => h.id === lesson.id) ? 'Meko' : 'Postgres'; const fact = (mine.find((h) => h.id === visit.new_memory) ?? own.find((h) => h.id === visit.new_memory))!;
    const a = answerLive(NEXT_ASKS, reading, [{ id: fact.id, kind: 'fact', text: fact.text }]); const missing = a.conclusion === 'cannot_tell' ? stillMissing(reading.units, parseLesson(lesson.text) ?? []) : [];
    return reply(200, { live: true, saved: false, agent: OTHER, day: STORY.after, said: NEXT_ASKS, without_lesson: a.reply, reply: missing.length ? askFirstReply(missing) : a.reply, conclusion: a.conclusion, asked_first: missing.length ? { missing, because_of: lesson.id } : null, lesson, lesson_from: from, found_by: 'memory_search with run_id' }, origin);
  } catch (e) { console.log('next:', String((e as Error).message).slice(0, 200)); return reply(503, { resting: true, why: 'error' }, origin); }
}

/** The visitor approves the message written for them. The notice is filed in Meko with their line in it, and read back. */
async function approve(b: any, d: Desk, visitor: string, origin: string) {
  if (b?.approved !== true) return reply(403, { error: 'Only a person can approve a message.' }, origin);
  const o = await open(b, d, visitor, origin); if (o instanceof Response) return o; const { conversation, mark } = o;
  try {
    const r = await d.db!.as(mark, async (db) => { const visit = await visitOf(db); if (!visit?.new_memory) return null; const all = await checkEveryone(d, db, visit.to_code); const [now] = await db.q<{ text: string; day: string }>('select text, day from memory_node where id = $1', [visit.new_memory]); return { visit, all, now }; });
    if (!r) return reply(409, { error: 'Change the fact first.' }, origin);
    const text = notice({ old: r.all.oldText, now: r.now.text, newId: r.visit.new_memory!, whatIf: r.visit.to_code !== REAL_END, day: r.now.day, rows: r.all.people, approved: true });
    const hash = await d.meko.putArtifact({ conversation, agent: mark, filename: `correction-notice-${mark}.md`, text }); const back = await d.meko.getArtifact(conversation, hash);
    await d.db!.as(mark, (db) => db.q("update visit set approved = true, notice_hash = $1 where owner = current_setting('desk.visitor', true)", [hash]));
    return reply(200, { live: true, notice: back, artifact: hash, same_as_sent: back === text, counts: count(r.all.people), told: r.all.people.length, you: shown(r.all.people).find((p) => p.you) ?? null }, origin);
  } catch (e) { console.log('approve:', String((e as Error).message).slice(0, 200)); return reply(503, { resting: true, why: 'error' }, origin); }
}

/** Runs every hour. One SELECT shows the database is in use, and what visitors added a day ago leaves Meko and Postgres. Their chats stay. */
export async function sweep(d: Desk, most = 8): Promise<{ answers: number; removed: number }> {
  const { answers, old } = await d.db!.as('', async (db) => ({ answers: (await db.q<{ n: number }>('select count(*)::int as n from answer'))[0].n, old: await db.q<{ owner: string; conversation: string; memories: string[] }>('select * from old_visits($1)', [most]) }));
  let removed = 0;
  for (const v of old) {
    const own = await d.db!.as(v.owner, (db) => db.q<{ id: string }>("select id from memory_node where owner = current_setting('desk.visitor', true)")); let gone = true;
    for (const id of new Set([...v.memories, ...own.map((x) => x.id)])) await d.meko.retire({ conversation: v.conversation, agent: v.owner, id, promoted: false }).then(() => { removed++; }, (e) => { if (!/not.?found/i.test(String(e?.message))) gone = false; });
    if (gone) await d.db!.as(v.owner, async (db) => { for (const t of ['answer_source', 'answer', 'memory_node', 'visit']) await db.q(`delete from ${t} where owner = current_setting('desk.visitor', true)`); });
  }
  return { answers, removed };
}

export type AiRun = (model: string, input: object) => Promise<any>;
/** Workers AI behind the same small interface as every other model. `spend` hears what each call cost, in neurons. */
export class WorkersAi implements Llm {
  name: string; usage = { calls: 0, cached: 0, inputTokens: 0, outputTokens: 0 }; private run: AiRun; private spend: (neurons: number) => Promise<unknown>; private price: [number, number];
  constructor(name: string, price: [number, number], run: AiRun, spend: (neurons: number) => Promise<unknown>) { this.name = name; this.price = price; this.run = run; this.spend = spend; }
  async ask(a: Ask) {
    const r = await this.run(this.name, { messages: [{ role: 'system', content: a.system }, { role: 'user', content: a.user }], temperature: 0, max_tokens: a.maxTokens ?? 200, ...(a.schema ? { response_format: { type: 'json_schema', json_schema: a.schema } } : {}) });
    const i = r.usage?.prompt_tokens ?? 600, o = r.usage?.completion_tokens ?? 120;
    this.usage.calls++; this.usage.inputTokens += i; this.usage.outputTokens += o; a.onUsage?.(i, o);
    await this.spend((i * this.price[0] + o * this.price[1]) / 1e6);
    return typeof r.response === 'string' ? r.response : JSON.stringify(r.response);
  }
}
