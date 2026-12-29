import { test } from 'node:test'; import assert from 'node:assert/strict';
import { Engine, NeedsApproval } from '../src/engine.ts'; import { openDb } from '../src/db.ts';
import { change } from '../src/run.ts'; import { COPY, NEW_FACT, OLD_FACT } from '../src/world.ts'; import { FakeLlm, FakeMeko } from './fakes.ts';
const msg = (n: number, said: string, agent = 'store_chat', day = '2026-11-05') => ({ session: `t${n}`, customer: { id: `c${n}`, name: `Person ${n}`, reach: 'x@example.com' }, agent, day, said });
async function world() {
  const meko = new FakeMeko(), llm = new FakeLlm(), e = new Engine(meko, await openDb('memory'), llm);
  const fact = await e.remember({ agent: 'parts_repair', text: OLD_FACT, kind: 'fact', day: '2026-11-02', session: 'f', title: 'f', why: 'f' });
  await e.promote(fact, 'Lead', '2026-11-02');
  await e.answer(msg(1, 'Is my QT-417 safe? 26W27')); await e.answer(msg(2, 'Is my QT-417 safe? 26W15')); await e.answer(msg(3, 'Is my QT-417 safe?')); await e.answer(msg(4, 'Where is my QT-417 order?'));
  const sheet = await e.weeklySheet(fact, '2026-11-09', 's');
  await e.answer(msg(5, 'Is my QT-417 safe? 26W28', 'phone_notes', '2026-11-10'));
  return { meko, llm, e, fact, sheet };
}
const buckets = async (e: Engine) => Object.fromEntries((await e.db.q('select answer, bucket from verdict')).map((v) => [v.answer, v.bucket]));

test('finds who was told, through the second generation too', async () => {
  const { e, fact } = await world(); const id = await change(e, fact); await e.confirmChange(id, 'Lead'); await e.recheck(id);
  assert.deepEqual(await buckets(e), { 't1-1': 'contact', 't2-1': 'no_change', 't3-1': 'ask', 't4-1': 'not_dependent', 't5-1': 'contact' });
  assert.equal((await e.db.q('select generation from verdict where answer=\'t5-1\''))[0].generation, 2);
});
test('a retyped copy with no link is found by its wording', async () => {
  const { e, meko, fact, sheet } = await world(); const copy = await meko.addMemory({ agent: 'returns_desk', text: COPY });
  const keep = meko.search.bind(meko); meko.search = async () => ({ ...(await keep()), hits: (await keep()).hits.filter((h) => h.id === copy) });
  await e.answer(msg(6, 'Is my QT-417 safe? 26W30', 'returns_desk', '2026-11-12')); meko.search = keep;
  const id = await change(e, fact); await e.confirmChange(id, 'Lead'); const r = await e.recheck(id);
  assert.equal(r.copies, 1); assert.equal((await buckets(e))['t6-1'], 'contact');
  assert.match((await e.story('t6-1'))!.steps.map((x) => x.text).join(' '), /no link to where it came from/);
  const x = await e.replaceFact(id, 'Lead'); assert.deepEqual(new Set(x.retired), new Set([fact, sheet.id, copy])); assert.ok(!meko.mem.has(copy));
});
test('the old notice document counts as the old fact, and leaves search with it', async () => {
  const { e, meko, fact } = await world(); const doc = await meko.addMemory({ agent: 'x', text: 'Notice. QT-417 heaters. Affected units were built in weeks 10 to 22 of 2026.' });
  const s0 = meko.search.bind(meko); meko.search = async () => { const r = await s0(); return { ...r, hits: r.hits.map((h) => (h.id === doc ? { ...h, kind: 'document' as const } : h)) }; };
  await e.answer(msg(7, 'Is my QT-417 safe? 26W25')); const id = await change(e, fact); await e.confirmChange(id, 'Lead'); await e.recheck(id);
  assert.equal((await buckets(e))['t7-1'], 'contact'); await e.replaceFact(id, 'Lead'); assert.ok(!meko.mem.has(doc));
});
test('a stopped run carries on from Meko even if Postgres lost the results, and checks nothing twice', async () => {
  const { e, llm, meko, fact } = await world(); const id = await change(e, fact); await e.confirmChange(id, 'Lead');
  await assert.rejects(e.recheck(id, { stopAfter: 2 }), /Stopped on purpose/); await e.db.q('delete from verdict');
  const before = llm.usage.calls; const r = await e.recheck(id);
  assert.equal(r.restored, 2); assert.equal(r.checkedNow, 3); assert.equal(Object.keys(await buckets(e)).length, 5);
  assert.equal(meko.turns.get(`change-${id}`)!.filter((t) => t.meta?.verdict).length, 5); assert.ok(llm.usage.calls - before <= 6);
});
test('when the reader is down the answer goes to a person', async () => {
  const { e, llm, fact } = await world(); llm.failOn = /26W15/; const id = await change(e, fact); await e.confirmChange(id, 'Lead'); await e.recheck(id);
  assert.equal((await buckets(e))['t2-1'], 'needs_person');
});
test('nothing moves without a person', async () => {
  const { e, fact } = await world(); const id = await change(e, fact);
  await assert.rejects(e.recheck(id), NeedsApproval); await assert.rejects(e.confirmChange(id, ''), NeedsApproval); await e.confirmChange(id, 'Lead');
  await assert.rejects(e.replaceFact(id, 'Lead'), /Check the old answers/); await e.recheck(id);
  await assert.rejects(e.replaceFact(id, ''), NeedsApproval); await assert.rejects(e.reviewDraft(id, 't1-1', '', 'approved'), NeedsApproval);
});
test('afterwards every desk gives the new answer, and the trail stays', async () => {
  const { e, meko, fact } = await world(); const id = await change(e, fact); await e.confirmChange(id, 'Lead'); await e.recheck(id);
  meko.canRetireShared = false; const r = await e.replaceFact(id, 'Lead');
  assert.deepEqual(r.manual, [fact]); // still in Meko until a person deletes it, but our agents skip it
  for (const [i, a] of ['store_chat', 'phone_notes'].entries()) assert.equal((await e.answer(msg(20 + i, 'Is my QT-417 safe? 26W27', a, '2026-11-24'))).conclusion, 'stop_using');
  const [old] = await e.db.q('select * from memory_node where id=$1', [fact]); assert.equal(old.text, OLD_FACT); assert.equal(old.status, 'retired'); assert.equal(old.superseded_by, r.newId);
  assert.match(await meko.getArtifact('', r.report), /Contact them, the answer is different now \| 2/);
  const s = await e.story('t5-1'); assert.ok(s!.receipt_found); assert.match(s!.steps.map((x) => x.text).join(' '), /from this earlier note/);
});
test('a change that is not a change is refused', async () => {
  const { e, fact } = await world(); const p = (text: string) => e.proposeChange({ id: 'x', oldMemory: fact, text, notice: 'n', day: '2026-11-23' });
  await assert.rejects(p(OLD_FACT), /has not changed/); await assert.rejects(p('Heaters are bad now'), /cannot|can read/); await assert.rejects(p(NEW_FACT.replace('QT-417', 'QT-560')), /different model/);
});

test('real model calls are put on the trace, and a server without that tool changes nothing', async () => {
  const { meko, llm, e } = await world(); const seen: any[] = []; const ask = llm.ask.bind(llm);
  llm.ask = async (a: any) => { a.onUsage?.(11, 3); return ask(a); };
  await e.answer(msg(8, 'Is my QT-417 safe? 26W27')); assert.equal(e.tracked.sent, 0);
  (meko as any).trackTokens = async (a: any) => { seen.push(a); };
  await e.answer(msg(9, 'Is my QT-417 safe? 26W27')); assert.equal(seen.length, 1); assert.deepEqual([seen[0].input, seen[0].output, seen[0].conversation], [11, 3, 't9']);
  (meko as any).trackTokens = async () => { throw new Error('down'); };
  const a = await e.answer(msg(10, 'Is my QT-417 safe? 26W27')); assert.equal(a.conclusion, 'safe_to_use'); assert.deepEqual(e.tracked.failed, ['down']);
});

test('a recall the first search missed is found by looking again, and a failed second look is not "no record"', async () => {
  const { meko, e } = await world(); const real = meko.search.bind(meko); let n = 0;
  meko.search = async () => (n++ ? real() : { hits: [], failed: [], pastConversations: 0 });
  assert.equal((await e.answer(msg(11, 'Is my QT-417 safe? 26W27'))).conclusion, 'safe_to_use'); assert.equal(n, 2);
  meko.search = async () => (n++ ? { hits: [], failed: ['memory'], pastConversations: 0 } : { hits: [], failed: [], pastConversations: 0 });
  n = 0; await e.answer(msg(12, 'Is my QT-417 safe? 26W27')); const turn = (await meko.getConversation('t12'))[0];
  assert.deepEqual(turn.meta.receipt.search_failed, ['memory']);
});
