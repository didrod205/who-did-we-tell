import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { findItemCodes, findMarks, findModels, kindOf, readItem } from '../src/items.ts'; import { followUp } from '../src/rule.ts';
const json = (p: string) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8')); const cases = json('../data/cpsc/rules.json').cases, real = json('../data/real_measure.json');
const codes = (t: string, k: any) => findItemCodes(t, k).map((x) => x.value);
test('codes are read the way people write them, for every kind in the real notices', () => {
  assert.deepEqual([...new Set(cases.map((c: any) => kindOf(c.code)))].sort(), ['date', 'digits', 'lamp', 'month', 'serial', 'vin7', 'yyww', null].sort());
  assert.deepEqual(codes('made 1 March 2008, or 03/01/2008, or 2008-03-01, or March 1, 2008', 'date'), ['20080301']); assert.deepEqual(codes('week 49 of 2010, stamp 1049', 'yyww'), ['1049']); assert.deepEqual(codes('stamp 1099', 'yyww'), []);
  assert.deepEqual(codes('marked 3H, so August 2013', 'lamp'), ['201308']); assert.deepEqual(codes('November 2008 or 11/2008', 'month'), ['200811']); assert.deepEqual(codes('VIN ends in 4202761', 'vin7'), ['4202761']); assert.deepEqual(codes('serial A2310', 'serial'), ['2310']);
});
test('a model that is not in the notice is another model, and a longer name is not cut short', () => {
  const m = (t: string, k: string[]) => findModels(t, k).map((x) => x.value); assert.deepEqual(m('the 2G505B and the 2G505', ['2G505', '2G505B']), ['2G505B', '2G505']); assert.deepEqual(m('an RG60', ['RG30', 'RG48']), ['RG60']); assert.deepEqual(m('my HGS011F', ['HGS011', 'HGS011F']), ['HGS011F']); assert.deepEqual(m('a 1000 S2', ['Talon 1000 S2']), ['Talon 1000 S2']);
  assert.deepEqual(findMarks('no green dot, supplier number 21944'), { 'supplier number': '21944', 'green dot': 'no' });
});
test('with perfect answers from the model, reader and rule give the right result for all 84 chats about real recalls', async () => {
  const { chats } = json('../data/real_set.json'); assert.equal(chats.length, 84);
  for (const c of chats) { const k = cases.find((x: any) => x.id === c.case);
    const llm: any = { name: 'x', ask: async (a: any) => { const f: any = { wants: '', asks_if_safe: !!c.given }; for (const m of a.user.matchAll(/whose_(\d+): (.*)/g)) { const v = m[2]; const raw = c.given && [findModels(v, [...(k.before.models ?? []), ...(k.after.models ?? [])])[0]?.value, codes(v, kindOf(k.code))[0]]; f[`whose_${m[1]}`] = !raw || raw.some((x: any) => x && (x === c.given.model || x === c.given.code)) ? 'customer' : 'someone_else'; } return JSON.stringify(f); } };
    const r = await readItem(llm, c.said, { scopes: [k.before, k.after], code: k.code }, 1); const got = r.topic === 'other' ? 'leave' : { contact: 'contact', ask: 'ask', no_change: 'leave' }[followUp(k.before, k.after, r.item)]; assert.equal(got, c.expected, `${c.id} ${JSON.stringify(r)}`); }
});
test('the numbers on the page are the counts of the listed chats', () => {
  for (const [w, k] of [['ours', real.ours], ['reread', real.reread]] as const) { const n = (f: (c: any) => boolean) => real.chats.filter(f).length; assert.equal(k.chats, real.chats.length); assert.equal(k.right, n((c) => c[w] === c.expected)); assert.equal(k.missed, n((c) => c.expected !== 'leave' && c[w] === 'leave')); assert.equal(k.contacted_for_nothing, n((c) => c.expected === 'leave' && ['contact', 'ask'].includes(c[w]))); assert.equal(k.to_a_person, n((c) => c[w] === 'person')); }
});
