import { test } from 'node:test'; import assert from 'node:assert/strict';
import { Engine, NeedsApproval, OldFact } from '../src/engine.ts'; import { openDb } from '../src/db.ts'; import { change, oldFactReturns } from '../src/run.ts';
import { COPY, DOCS, NEW_FACT, NEW_FACT_2, NEW_NOTICE_2, OLD_FACT, makeSecondSet } from '../src/world.ts'; import { FakeLlm, FakeMeko } from './fakes.ts';
import { compare, parseLesson, parseRule, parseWithdrawn, sameRule, withdrawnText, type Rule } from '../src/rule.ts'; import { askFirstReply, stillMissing } from '../src/reader.ts';
const msg = (n: number, said: string, day = '2026-11-05', agent = 'store_chat') => ({ session: `t${n}`, customer: { id: `c${n}`, name: `Person ${n}`, reach: 'x@example.com' }, agent, day, said });
async function moved() {
  const meko = new FakeMeko(), llm = new FakeLlm(), e = new Engine(meko, await openDb('memory'), llm);
  const fact = await e.remember({ agent: 'parts_repair', text: OLD_FACT, kind: 'fact', day: '2026-11-02', session: 'f', title: 'f', why: 'f' }); await e.promote(fact, 'Lead', '2026-11-02');
  await e.answer(msg(1, 'Is my QT-417 safe? 26W27')); await e.answer(msg(2, 'Is my QT-417 safe?')); await e.answer(msg(3, 'Is my heater safe?')); await e.answer(msg(4, 'Is my QT-417 safe? 26W40'));
  const id = await change(e, fact); await e.confirmChange(id, 'Lead'); await e.recheck(id); const r = await e.replaceFact(id, 'Lead');
  return { meko, llm, e, fact, id, r };
}
test('an old range that is typed up again, or uploaded again, is stopped before it is saved', async () => {
  const { e, meko, r } = await moved(); const before = meko.mem.size; let uploads = 0; meko.uploadDocument = async () => { uploads++; return 'k'; };
  const tries = await oldFactReturns(e);
  assert.deepEqual(tries.map((t) => t.saved), [false, false]); assert.equal(meko.mem.size, before); assert.equal(uploads, 0);
  const kept = await e.db.q('select * from refusal'); assert.equal(kept.length, 2);
  for (const k of kept) { assert.equal(k.blocked_by, r.withdrawn); assert.equal(k.use_instead, r.newId); assert.match(k.why, /recall-notice-2026-11-23/); }
  assert.ok([...meko.turns.values()].flat().some((t) => t.meta?.refusal && /Not saved/.test(t.output)));
});
test('another agent with an empty database is stopped too, because the note is in shared memory', async () => {
  const { meko, llm } = await moved(); const other = new Engine(meko, await openDb('memory'), llm);
  await assert.rejects(other.remember({ agent: 'store_chat', text: COPY, kind: 'note', day: '2026-11-25', session: 'n', title: 'n', why: 'n' }), OldFact);
  await assert.rejects(other.addDocument({ conversation: 'n', agent: 'store_chat', filename: 'x.md', text: DOCS['recall-notice-2026-11-02.md'], day: '2026-11-25' }), OldFact);
  await other.remember({ agent: 'store_chat', text: 'QT-417, weeks 10 to 31 of 2026.', kind: 'note', day: '2026-11-25', session: 'n', title: 'n', why: 'n' });
});
test('an old range that got into Meko some other way is not used in an answer', async () => {
  const { e, meko } = await moved(); const stray = await meko.addMemory({ agent: 'x', text: COPY }); const real = meko.search.bind(meko);
  meko.search = async () => { const r = await real(); return { ...r, hits: [...r.hits].sort((a, b) => Number(b.id === stray) - Number(a.id === stray)) }; };
  assert.equal((await e.answer(msg(9, 'Is my QT-417 safe? 26W27', '2026-11-26'))).conclusion, 'stop_using');
});
test('the withdrawn note never counts as a recall range itself', () => {
  const old = parseRule(OLD_FACT)!; const t = withdrawnText({ old, day: '2026-11-23', why: 'the range changed in n.md', by: 'm9' });
  assert.equal(parseRule(t), null); const w = parseWithdrawn(t)!; assert.ok(sameRule(w.rule, old)); assert.equal(w.by, 'm9'); assert.equal(w.why, 'the range changed in n.md'); assert.equal(parseWithdrawn(OLD_FACT), null);
});
test('a person can bring an old range back, and the note that forbids it goes', async () => {
  const { e, meko, r } = await moved(); const id = await change(e, r.newId, 'back', { notice: { name: 'n3.md', text: 'The recall is narrowed again.' }, fact: OLD_FACT, day: '2026-11-30' });
  await e.confirmChange(id, 'Lead'); await e.recheck(id); const x = await e.replaceFact(id, 'Lead'); assert.ok(meko.mem.has(x.newId)); assert.ok(!meko.mem.has(r.withdrawn));
});
test('the lesson is counted from the Ask group and does nothing until a person shares it', async () => {
  const { e, id } = await moved(); const l = (await e.proposeLesson(id))!;
  assert.deepEqual([l.ask, l.of, l.missing], [2, 4, { model: 1, 'build week': 2 }]);
  const first = await e.answer(msg(20, 'Is my QT-417 safe?', '2026-11-26')); assert.equal(first.askedFirst, false); assert.match(first.reply, /weeks 10 to 31/);
  await assert.rejects(e.promote(l.id, '', '2026-11-26'), NeedsApproval); await e.promote(l.id, 'Lead', '2026-11-26');
  const then = await e.answer(msg(21, 'Is my QT-417 safe?', '2026-11-27')); assert.equal(then.askedFirst, true); assert.doesNotMatch(then.reply, /weeks 10/); assert.match(then.reply, /build week/);
  const turn = (await e.meko.getConversation('t21', 'store_chat'))[0]; assert.equal(turn.meta.receipt.asked_first.because_of, l.id);
  assert.equal((await e.answer(msg(21, '26W27', '2026-11-27'))).conclusion, 'stop_using');
  for (const q of ['Is my QT-417 safe? 26W27', 'Where is my QT-417 order?']) assert.equal((await e.answer(msg(30 + q.length, q, '2026-11-27'))).askedFirst, false);
  await e.db.q("update memory_node set status='retired' where id=$1", [l.id]); assert.equal((await e.answer(msg(22, 'Is my QT-417 safe?', '2026-11-28'))).askedFirst, false);
});
test('what to ask is read from the note, so another note changes the question', () => {
  assert.deepEqual(parseLesson('LESSON from x. When a customer asks whether a heater is safe, first ask for: build week.'), ['build week']); assert.equal(parseLesson('Ask nicely.'), null);
  const u = [{ model: null, code: null }]; assert.deepEqual(stillMissing(u, ['build week']), ['build week']); assert.match(askFirstReply(['model']), /which model is it\?/); assert.doesNotMatch(askFirstReply(['model', 'build week']), /weeks \d+ to/);
});
test('a model added to the list, and a changed remedy, both reach the people they touch', async () => {
  for (const [to, expect] of [['QT-417 and QT-560 heaters built in weeks 10 to 22 of 2026 are recalled.', { 't1-1': 'contact', 't2-1': 'no_change' }], ['QT-417 heaters built in weeks 10 to 22 of 2026 are recalled. Remedy: full refund or a new heater.', { 't1-1': 'no_change', 't2-1': 'contact' }]] as const) {
    const e = new Engine(new FakeMeko(), await openDb('memory'), new FakeLlm()); const fact = await e.remember({ agent: 'parts_repair', text: OLD_FACT, kind: 'fact', day: '2026-11-02', session: 'f', title: 'f', why: 'f' }); await e.promote(fact, 'Lead', '2026-11-02');
    await e.answer(msg(1, 'Is my QT-560 safe? 26W15')); await e.answer(msg(2, 'Is my QT-417 safe? 26W15'));
    const id = await change(e, fact, 'c', { notice: { name: 'n.md', text: 'n' }, fact: to, day: '2026-11-23' }); await e.confirmChange(id, 'Lead'); await e.recheck(id);
    const v = await e.db.q('select answer, bucket, draft from verdict order by answer'); assert.deepEqual(Object.fromEntries(v.map((x) => [x.answer, x.bucket])), expect);
    const d = v.find((x) => x.draft)!.draft; assert.match(d, /QT-560|full refund or a new heater/); assert.equal((d.match(/sorry/gi) ?? []).length, 1); await e.replaceFact(id, 'Lead');
    assert.match((await e.answer(msg(5, to.includes('560') ? 'Is my QT-560 safe? 26W15' : 'Is my QT-417 safe? 26W15', '2026-11-25'))).reply, to.includes('560') ? /QT-417 and QT-560/ : /full refund or a new heater/);
  }
});
test('a chat handed to a person says so on its page', async () => {
  const { e, llm } = await moved(); llm.failOn = /26W12/; await e.answer(msg(40, 'Is my QT-417 safe? 26W12', '2026-11-27')); const [f] = await e.db.q("select id from memory_node where kind='fact' and status='active'");
  const id = await change(e, f.id, 'again', { notice: NEW_NOTICE_2, fact: NEW_FACT_2, day: '2026-12-14' }); await e.confirmChange(id, 'Lead'); await e.recheck(id);
  const s = await e.story('t40-1'); assert.match(s!.steps.at(-1)!.text, /A person reads this chat/); assert.doesNotMatch(s!.steps.at(-1)!.text, /No message is needed/);
});
test('the second set is what it says', () => {
  const cs = makeSecondSet(41); const n = (t: string) => cs.filter((c) => c.truth === t).length; assert.deepEqual([cs.length, n('ask'), cs.filter((c) => c.ifAsked).length], [40, 14, 10]);
  const rule: Rule = parseRule(NEW_FACT_2)!, before = parseRule(NEW_FACT)!; assert.ok(rule.to.week > before.to.week);
  for (const c of cs.filter((x) => x.ifAsked)) { const w = /(?:26W|W|week )(\d+)/.exec(c.ifAsked!.said)!; const r = { topic: 'product_safety' as const, units: [{ model: 'QT-417', code: { year: 2026, week: Number(w[1]) } }], flags: [] }; assert.equal(compare({ first: r, second: r, oldRule: before, withoutRule: null, newRule: rule }).bucket, c.ifAsked!.truth); }
});
