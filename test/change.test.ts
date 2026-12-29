// The visitor's own change, end to end, with real Postgres rules (embedded) and stand-ins for Meko and the model.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import { createHash } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { FakeLlm, FakeMeko } from './fakes.ts'; import { handle, sweep, type Desk } from '../worker/desk.ts'; import { Counter, LIMITS, TURNS_EACH, type Store } from '../worker/limits.ts';
import { asVisitor, deskRole, type DeskDb } from '../src/desk-db.ts'; import { seedDesk } from '../scripts/seed-desk-db.ts'; import { DOCS, NOTES, OLD_FACT } from '../src/world.ts';
const PAGE = 'https://page.example'; const S = JSON.parse(readFileSync(new URL('../data/saved_run.json', import.meta.url), 'utf8'));
const store = () => { const m = new Map<string, number>(); return { get: async (k) => m.get(k), put: async (k, v) => { m.set(k, v); }, delete: async (ks) => { for (const k of ks) m.delete(k); }, list: async ({ prefix }) => new Map([...m].filter(([k]) => k.startsWith(prefix))) } as Store; };
async function desk() {
  const meko = new FakeMeko(), llm = new FakeLlm(); const seeds: Record<string, string> = {}; let when = new Date('2027-01-19T10:00:00Z'), n = 0;
  meko.conversation = async (_: string, s: string) => { const id = createHash('sha256').update(s).digest('hex').slice(0, 32); if (!meko.turns.has(id)) meko.turns.set(id, []); return id; };
  const fact = await meko.addMemory({ text: OLD_FACT, agent: 'recall_clerk' }); await meko.promote('', '', [fact]); seeds[fact] = 'fact';
  for (const t of NOTES) seeds[await meko.addMemory({ text: t, agent: 'recall_clerk' })] = 'memory';
  for (const t of Object.values(DOCS)) seeds[await meko.addMemory({ text: t, agent: 'recall_clerk' })] = 'document';
  const pg = new PGlite(); await seedDesk((s, p) => pg.query(s, p as any[]), (s) => pg.exec(s), seeds); await pg.exec(`create role desk_worker; ${deskRole('desk_worker')}`);
  // One connection here, so one piece of work at a time.
  let line: Promise<unknown> = Promise.resolve(); const db: DeskDb = { label: 'test', as: (mark, work) => { const mine = line.then(async () => { await pg.query('set role desk_worker'); try { return await asVisitor(pg as any, mark, work); } finally { await pg.query('reset role'); } }); line = mine.catch(() => {}); return mine; } };
  const d: Desk = { meko, llm, db, meter: new Counter(store(), LIMITS, () => when), secret: 's3cret-for-tests', origins: [PAGE], seeds, now: () => when, id: () => `${++n}`.padStart(16, 'a') };
  const call = async (path: string, body: object, ip = '1.1.1.1') => { const r = await handle(new Request(`https://desk.example${path}`, { method: 'POST', headers: { origin: PAGE, 'cf-connecting-ip': ip }, body: JSON.stringify(body) }), d); return { status: r.status, body: await r.json() as any }; };
  const ask = async (said: string, ip: string) => (await call('/ask', { said, label: { model: 'SHX7ER', code: '9406' } }, ip)).body;
  return { meko, llm, d, pg, db, call, ask, fact, turns: () => [...meko.turns.values()].flat().length, go: (x: string) => { when = new Date(x); } };
}
const t = await desk(); const a = await t.ask('Is my SHX7ER safe? The label says FD 9406.', '1.1.1.1'); const me = { conversation: a.conversation, key: a.key };

test('a change needs a person, a sensible serial code and the key given with the answer', async () => {
  assert.equal((await t.call('/change', { ...me, to: '9501' })).status, 403); assert.equal((await t.call('/change', { ...me, to: '9312', approved: true })).status, 400);
  assert.equal((await t.call('/change', { ...me, key: 'x'.repeat(40), to: '9501', approved: true })).status, 403); assert.equal((await t.call('/again', me)).status, 409); assert.equal((await t.call('/approve', { ...me, approved: true })).status, 409);
});
test('the change is saved, and one query over the links gives the saved run\'s result plus the visitor', async () => {
  const before = t.turns(); const r = (await t.call('/change', { ...me, to: '9501', approved: true })).body; assert.equal(r.live, true, JSON.stringify(r)); assert.equal(t.turns(), before, 'no turn is used');
  assert.equal(r.told, 73); assert.deepEqual(r.counts, { contact: 18, ask: 14, no_change: 23, not_dependent: 15, needs_person: 3 });
  const saved = new Map<string, any>(S.stages.checked.verdicts.map((v: any) => [v.answer, v]));
  for (const p of r.people.filter((p: any) => !p.you)) { const v = saved.get(p.id); assert.deepEqual([p.bucket, p.next, p.why, p.draft], [v.bucket, v.new_conclusion, v.why, v.draft], p.id);
    // With no rule applied, any of the links shown is a fair one to name.
    if (v.new_conclusion !== 'not_applicable') assert.deepEqual([p.via, p.generation], [v.via, v.generation], p.id); }
  assert.equal(r.you.bucket, 'contact'); assert.match(r.you.draft, /yours is now included\. For SHX7ER models it covers FD 8801 to FD 9501/); assert.match(r.new_memory.text, /SHX7ER.*FD 8801 to FD 9501/); assert.match(r.withdrawn.text, /^WITHDRAWN on 2017-10-20\. .*recall 16-003 on its own, 3 groups/);
  assert.match(r.sql.text, /with recursive/); assert.equal(r.sql.rows, 73); assert.equal(t.meko.mem.get(r.new_memory.id)!.agent, r.mark);
  const twice = (await t.call('/change', { ...me, to: '9512', approved: true })).body; assert.equal(twice.already, true); assert.equal(twice.to, '9501'); assert.equal(twice.new_memory.id, r.new_memory.id);
});
test('another desk gives the new answer, from the visitor\'s fact, for one more turn', async () => {
  const before = t.turns(); const r = (await t.call('/again', me)).body; assert.equal(r.agent, 'returns_desk'); assert.equal(r.conclusion, 'stop_using'); assert.match(r.reply, /FD 8801 to FD 9501/);
  assert.equal(t.turns(), before + 1); assert.ok(r.withdrawn_for_you.some((x: any) => x.id === t.fact)); assert.ok(!r.notes.some((x: any) => x.id === t.fact)); assert.equal(TURNS_EACH, 2);
  assert.equal((await t.call('/again', me)).status, 409); assert.equal(t.turns(), before + 1);
});
test('another visitor still gets the old answer and sees nothing of the first one', async () => {
  const b = await t.ask('Is my SHX7ER safe? The label says FD 9406.', '2.2.2.2'); assert.equal(b.conclusion, 'safe_to_use'); assert.equal(b.notes.find((x: any) => x.applied).id, t.fact); assert.ok(b.set_aside >= 2);
  const mine = { conversation: b.conversation, key: b.key }; const r = (await t.call('/change', { ...mine, to: '9403', approved: true }, '2.2.2.2')).body; assert.equal(r.told, 73); assert.equal(r.you.bucket, 'no_change');
  const again = (await t.call('/again', mine, '2.2.2.2')).body; assert.equal(again.conclusion, 'safe_to_use'); assert.match(again.reply, /FD 8801 to FD 9403/); assert.equal(r.what_if, true); assert.match(r.new_memory.text, /^What-if, not a real notice\./); assert.doesNotMatch(JSON.stringify([r.new_memory, again.notes]), /SGE63E[^;]*FD 8801 to FD 9501/);
});
test('Postgres itself keeps visitors apart, even from a query that forgets to', async () => {
  const marks = (await t.pg.query<{ owner: string }>("select owner from visit order by opened")).rows.map((x) => x.owner); assert.equal(marks.length, 2);
  for (const table of ['answer', 'answer_source', 'memory_node', 'visit']) { const seen = await t.db.as(marks[0], (db) => db.q(`select distinct owner from ${table}`)); assert.ok(seen.every((x: any) => x.owner === '' || x.owner === marks[0]), table); }
  assert.equal((await t.db.as('', (db) => db.q("select 1 from answer where owner <> ''"))).length, 0);
  await assert.rejects(t.db.as(marks[0], (db) => db.q("insert into memory_node(id, owner, kind, text, agent, day) values ('x', $1, 'fact', 'x', 'x', 'x')", [marks[1]])), /row-level security/);
  await assert.rejects(t.db.as(marks[0], (db) => db.q("insert into memory_node(id, owner, kind, text, agent, day) values ('y', '', 'fact', 'x', 'x', 'x')")), /row-level security/);
  await t.db.as(marks[0], (db) => db.q("update memory_node set text = 'changed'")); assert.equal((await t.pg.query<{ text: string }>('select text from memory_node where id = $1', [t.fact])).rows[0].text, OLD_FACT);
});
test('the approved message puts the visitor in the filed notice', async () => {
  const r = (await t.call('/approve', { ...me, approved: true })).body; assert.equal(r.same_as_sent, true); assert.match(r.notice, /- \*\*You\*\*, live chat, 2016-06-14/); assert.match(r.notice, /Message: approved by you/); assert.match(r.notice, /\| Contact them, the answer is different now \| 18 \|/); assert.match(r.notice, /73 answers had the old fact/); assert.doesNotMatch(r.notice, /[\u00b7\u2014]/);
});
test('if saving fails halfway, nothing is left behind and the visitor can try again', async () => {
  const c = await t.ask('Can I run my dishwasher overnight?', '3.3.3.3'); const mine = { conversation: c.conversation, key: c.key }; const real = t.meko.addMemory.bind(t.meko); let n = 0; const size = t.meko.mem.size;
  t.meko.addMemory = async (x: any) => { if (++n === 2) throw new Error('down'); return real(x); }; assert.equal((await t.call('/change', { ...mine, to: '9501', approved: true }, '3.3.3.3')).status, 503); assert.equal(t.meko.mem.size, size);
  t.meko.addMemory = real; const r = (await t.call('/change', { ...mine, to: '9501', approved: true }, '3.3.3.3')).body; assert.equal(r.already, false); assert.equal(r.told, 73);
});
test('each finished step of a change is sent as its own line, and the last line is the whole response', async () => {
  const u = await desk(); const b = await u.ask('Is my SHX7ER safe? The label says FD 9406.', '5.5.5.5');
  const r = await handle(new Request('https://desk.example/change', { method: 'POST', headers: { origin: PAGE }, body: JSON.stringify({ conversation: b.conversation, key: b.key, to: '9501', approved: true, stream: true }) }), u.d);
  const lines = (await r.text()).trim().split('\n').map((x) => JSON.parse(x)); assert.deepEqual(lines.map((x) => x.step), ['receipt', 'saved', 'withdrawn', 'found', 'done']);
  const done = lines.at(-1); assert.equal(done.status, 200); assert.equal(done.body.told, 73); assert.equal(lines[1].id, done.body.new_memory.id); assert.equal(lines[2].id, done.body.withdrawn.id); assert.equal(lines[3].rows, 73); assert.equal(lines[3].yours, true);
});
test('a visitor who gave no label teaches the desks, and the next desk asks first', async () => {
  const u = await desk(); const b = await u.ask('Is my SHX7ER safe?', '6.6.6.6'); const mine = { conversation: b.conversation, key: b.key }; const to = (p: string, x = {}) => u.call(p, { ...mine, ...x }, '6.6.6.6');
  assert.equal(b.conclusion, 'cannot_tell'); assert.equal((await to('/teach', { approved: true })).status, 409);
  const c = (await to('/change', { to: '9501', approved: true })).body; assert.equal(c.you.bucket, 'ask'); assert.equal(c.counts.ask, 15); assert.equal((await to('/teach')).status, 403);
  const before = u.turns(); const l = (await to('/teach', { approved: true })).body; assert.equal(u.turns(), before); assert.equal(l.asked, 15); assert.equal(l.of, 73); assert.match(l.lesson.text, /^LESSON from .*15 of 73 customers.*first ask for: model, serial code\./); assert.equal((await to('/teach', { approved: true })).body.lesson.id, l.lesson.id);
  const r = (await to('/again')).body; assert.deepEqual(r.asked_first, { missing: ['serial code'], because_of: l.lesson.id }); assert.equal(r.lesson_from, 'Meko'); assert.match(r.reply, /^Before I answer: what is the FD code in its serial number\?/); assert.equal(u.turns(), before + 1);
  // It is this visitor's lesson. The next one is not touched by it, and it goes a day later with the rest.
  const other = await u.ask('Is my SHX7ER safe?', '7.7.7.7'); assert.doesNotMatch(JSON.stringify(other), /LESSON/);
  await u.pg.query("update visit set opened = now() - interval '25 hours'"); assert.equal((await sweep(u.d)).removed, 3); assert.ok(![...u.meko.mem.values()].some((m) => m.agent.startsWith('visitor-')));
});
test('a day later the visitor\'s facts leave Meko and Postgres, and an old chat cannot start again', async () => {
  await t.pg.query("update visit set opened = now() - interval '25 hours'"); const out = await sweep(t.d); assert.equal(out.removed, 6); assert.ok(out.answers >= 74); assert.equal((await t.pg.query('select 1 from visit')).rows.length, 0); assert.equal((await t.pg.query("select 1 from answer where owner <> ''")).rows.length, 0);
  assert.ok(![...t.meko.mem.values()].some((m) => m.agent.startsWith('visitor-'))); t.go('2027-01-20T11:00:00Z'); assert.equal((await t.call('/change', { ...me, to: '9501', approved: true })).status, 410);
});
test('when Meko cannot show a new turn yet, the copy in Postgres stands in and the page is told', async () => {
  t.go(new Date().toISOString()); const c = await t.ask('Is my SHX7ER safe? The label says FD 9406.', '4.4.4.4'); const real = t.meko.getConversation; t.meko.getConversation = async () => [];
  const r = (await t.call('/change', { conversation: c.conversation, key: c.key, to: '9501', approved: true }, '4.4.4.4')).body; t.meko.getConversation = real; assert.equal(r.receipt.read_from, 'Postgres'); assert.equal(r.you.bucket, 'contact'); assert.equal(r.told, 73);
});

test('when context_search does not bring the new fact back, the desk asks memory_search inside the first conversation', async () => {
  const u = await desk(); const b = await u.ask('Is my SHX7ER safe? The label says FD 9406.', '4.4.4.4'); const mine = { conversation: b.conversation, key: b.key }; const c = (await u.call('/change', { ...mine, to: '9501', approved: true }, '4.4.4.4')).body;
  const all = u.meko.search.bind(u.meko); u.meko.search = async () => { const r = await all(); return { ...r, hits: r.hits.filter((h) => h.id !== c.new_memory.id) }; };
  const asked: any[] = []; const within = u.meko.searchWithin.bind(u.meko); u.meko.searchWithin = async (x: any) => { asked.push(x); return within(x); };
  const r = (await u.call('/again', mine, '4.4.4.4')).body; assert.equal(r.found_by, 'memory_search with run_id'); assert.equal(r.conclusion, 'stop_using'); assert.deepEqual(asked.map((x) => x.conversation), [b.conversation]);
});
test('the real Meko client has that search and sends run_id', async () => {
  const { Meko } = await import('../src/meko.ts'); const m: any = Object.create(Meko.prototype); const sent: any[] = []; m.tool = async (n: string, a: any) => { sent.push([n, a]); return { results: [{ id: 'i', memory: 't', agent_id: 'v' }] }; };
  assert.deepEqual(await m.searchWithin({ conversation: 'c', agent: 'a', query: 'q' }), [{ id: 'i', text: 't', agent: 'v' }]); assert.equal(sent[0][0], 'memory_search'); assert.equal(sent[0][1].run_id, 'c');
});
