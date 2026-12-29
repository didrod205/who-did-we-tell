import { test } from 'node:test'; import assert from 'node:assert/strict';
import { Engine, NeedsApproval, OldFact } from '../src/engine.ts'; import { openDb } from '../src/db.ts'; import { change, nextCustomers, oldFactReturns } from '../src/run.ts';
import { COPY, DOCS, NEW_FACT, NEXT, OLD_FACT, OLD_NOTICE } from '../src/world.ts'; import { factText } from '../src/change.ts'; import { RULE_2017, widened } from '../src/notices.ts'; import { FakeLlm, FakeMeko } from './fakes.ts';
import { decide, findCodes, findModels, parseLesson, parseRule, parseWithdrawn, sameRule, withdrawnText } from '../src/rule.ts'; import { askFirstReply, stillMissing } from '../src/reader.ts';
const msg = (n: number, said: string, day = '2016-04-20', agent = 'store_chat') => ({ session: `t${n}`, customer: { id: `c${n}`, name: `Person ${n}`, reach: 'x@example.com' }, agent, day, said });
async function moved(sheet = false) {
  const meko = new FakeMeko(), llm = new FakeLlm(), e = new Engine(meko, await openDb('memory'), llm);
  const fact = await e.remember({ agent: 'parts_repair', text: OLD_FACT, kind: 'fact', day: '2015-10-01', session: 'f', title: 'f', why: 'f' }); await e.promote(fact, 'Lead', '2015-10-01'); if (sheet) await e.weeklySheet(fact, '2015-12-14', 's');
  await e.answer(msg(1, 'Is my SHX7ER safe? FD 9406')); await e.answer(msg(2, 'Is my SHX7ER safe?')); await e.answer(msg(3, 'Is my dishwasher safe?')); await e.answer(msg(4, 'Is my SHX7ER safe? FD 9602'));
  const id = await change(e, fact); await e.confirmChange(id, 'Lead'); await e.recheck(id); const r = await e.replaceFact(id, 'Lead');
  return { meko, llm, e, fact, id, r };
}
test('an old range that is typed up again, or uploaded again, is stopped before it is saved', async () => {
  const { e, meko, r } = await moved(); const before = meko.mem.size; let uploads = 0; meko.uploadDocument = async () => { uploads++; return 'k'; };
  const tries = await oldFactReturns(e);
  assert.deepEqual(tries.map((t) => t.saved), [false, false]); assert.equal(meko.mem.size, before); assert.equal(uploads, 0);
  const kept = await e.db.q('select * from refusal'); assert.equal(kept.length, 2);
  for (const k of kept) { assert.equal(k.blocked_by, r.withdrawn); assert.equal(k.use_instead, r.newId); assert.match(k.why, /cpsc-recall-18-013/); }
  assert.ok([...meko.turns.values()].flat().some((t) => t.meta?.refusal && /Not saved/.test(t.output)));
});
test('another agent with an empty database is stopped too, because the note is in shared memory', async () => {
  const { meko, llm } = await moved(); const other = new Engine(meko, await openDb('memory'), llm);
  await assert.rejects(other.remember({ agent: 'store_chat', text: COPY, kind: 'note', day: '2017-10-24', session: 'n', title: 'n', why: 'n' }), OldFact);
  await assert.rejects(other.addDocument({ conversation: 'n', agent: 'store_chat', filename: 'x.md', text: DOCS[OLD_NOTICE], day: '2017-10-24' }), OldFact);
  await other.remember({ agent: 'store_chat', text: NEW_FACT, kind: 'note', day: '2017-10-24', session: 'n', title: 'n', why: 'n' });
});
test('an old range that got into Meko some other way is not used in an answer', async () => {
  const { e, meko } = await moved(); const stray = await meko.addMemory({ agent: 'x', text: COPY }); const real = meko.search.bind(meko);
  meko.search = async () => { const r = await real(); return { ...r, hits: [...r.hits].sort((a, b) => Number(b.id === stray) - Number(a.id === stray)) }; };
  assert.equal((await e.answer(msg(9, 'Is my SHX7ER safe? FD 9406', '2017-10-24'))).conclusion, 'stop_using');
});
test('the withdrawn note never counts as a recall range itself', () => {
  const old = parseRule(OLD_FACT)!; const t = withdrawnText({ old, day: '2017-10-20', why: 'the range changed in n.md', by: 'm9' });
  assert.equal(parseRule(t), null); const w = parseWithdrawn(t)!; assert.ok(sameRule(w.rule, old)); assert.equal(w.by, 'm9'); assert.equal(w.why, 'the range changed in n.md'); assert.equal(parseWithdrawn(OLD_FACT), null);
});
test('a person can bring an old range back, and the note that forbids it goes', async () => {
  const { e, meko, r } = await moved(); const id = await change(e, r.newId, 'back', { notice: { name: 'n3.md', text: 'The recall is narrowed again.' }, fact: OLD_FACT, day: '2017-10-30' });
  await e.confirmChange(id, 'Lead'); await e.recheck(id); const x = await e.replaceFact(id, 'Lead'); assert.ok(meko.mem.has(x.newId)); assert.ok(!meko.mem.has(r.withdrawn));
});
test('the lesson is counted from the Ask group and does nothing until a person shares it', async () => {
  const { e, id } = await moved(); const l = (await e.proposeLesson(id))!;
  assert.deepEqual([l.ask, l.of, l.missing], [2, 4, { model: 1, 'serial code': 2 }]);
  const first = await e.answer(msg(20, 'Is my SHX7ER safe?', '2017-10-24')); assert.equal(first.askedFirst, false); assert.match(first.reply, /some dishwashers are in recall 16-003, as expanded by 18-013/i);
  await assert.rejects(e.promote(l.id, '', '2017-10-24'), NeedsApproval); await e.promote(l.id, 'Lead', '2017-10-24');
  const then = await e.answer(msg(21, 'Is my SHX7ER safe?', '2017-10-25')); assert.equal(then.askedFirst, true); assert.match(then.reply, /^Before I answer: what is the FD code/);
  const turn = (await e.meko.getConversation('t21', 'store_chat'))[0]; assert.equal(turn.meta.receipt.asked_first.because_of, l.id);
  assert.equal((await e.answer(msg(21, 'FD 9406', '2017-10-25'))).conclusion, 'stop_using');
  for (const q of ['Is my SHX7ER safe? FD 9406', 'Where is my SHX7ER order?']) assert.equal((await e.answer(msg(30 + q.length, q, '2017-10-25'))).askedFirst, false);
  await e.db.q("update memory_node set status='retired' where id=$1", [l.id]); assert.equal((await e.answer(msg(22, 'Is my SHX7ER safe?', '2017-10-26'))).askedFirst, false);
});
test('what to ask is read from the note, so another note changes the question', () => {
  assert.deepEqual(parseLesson('LESSON from x. When a customer asks whether a dishwasher is safe, first ask for: serial code.'), ['serial code']); assert.equal(parseLesson('Ask nicely.'), null);
  const u = [{ model: null, code: null }]; assert.deepEqual(stillMissing(u, ['serial code']), ['serial code']); assert.match(askFirstReply(['model']), /which model number is it\?/); assert.doesNotMatch(askFirstReply(['model', 'serial code']), /FD \d+ to/);
});
test('a chat handed to a person says so on its page', async () => {
  const { e, llm } = await moved(); llm.failOn = /FD 9005/; await e.answer(msg(40, 'Is my SHX7ER safe? FD 9005', '2017-10-25')); const [f] = await e.db.q("select id from memory_node where kind='fact' and status='active'");
  const id = await change(e, f.id, 'again', { notice: { name: 'what-if.md', text: 'A made-up test.' }, fact: factText(widened('9512')), day: '2017-11-14' }); await e.confirmChange(id, 'Lead'); await e.recheck(id);
  const s = await e.story('t40-1'); assert.match(s!.steps.at(-1)!.text, /A person reads this chat/); assert.doesNotMatch(s!.steps.at(-1)!.text, /No message is needed/);
});
test('after the lesson the next customers are asked first, and only when something is missing', async () => {
  for (const n of NEXT) { const t = [n.said, n.back ?? ''].join('\n'); const u = [{ model: findModels(t)[0] ?? null, code: findCodes(t)[0]?.code ?? null }]; assert.equal(decide(RULE_2017, u).overall, n.right, n.said); }
  const { e, id } = await moved(true); const r = await nextCustomers(e, id); assert.deepEqual([r.customers, r.left_something_out, r.asked_first, r.asked_first_for_nothing, r.wrote_back, r.right], [6, 4, 4, 0, 3, 6]); assert.match(r.lesson!.id, /./);
});
