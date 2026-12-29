import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { changedKinds, followUp, judge } from '../src/rule.ts';
const json = (p: string) => JSON.parse(readFileSync(new URL(`../${p}`, import.meta.url), 'utf8'));
const { cases } = json('data/cpsc/rules.json'); const real = json('data/real_expansions.json');
for (const c of cases) test(`real notice ${c.number}: ${c.product}, just inside and just outside the edges`, () => {
  assert.equal(changedKinds(c.before, c.after).length > 0, true);
  for (const k of c.checks) { const at = JSON.stringify(k.item); assert.equal(judge(c.before, k.item), k.before, `before ${at}`); assert.equal(judge(c.after, k.item), k.after, `after ${at}`); assert.equal(followUp(c.before, c.after, k.item), k.then, at); }
});
test('the real notices cover all three kinds of change', () => assert.deepEqual([...new Set(cases.flatMap((c: any) => changedKinds(c.before, c.after)))].sort(), ['models', 'range', 'remedy']));
test('the count on the first screen adds up from the list', () => {
  assert.equal(real.headline.widened, real.recalls.length); assert.equal(new Set(real.recalls.map((r: any) => r.number)).size, real.recalls.length);
  const stated = real.recalls.filter((r: any) => r.units_basis === 'stated'); assert.equal(real.headline.notices_that_state_it, stated.length);
  assert.equal(real.headline.units_stated_as_added, stated.reduce((s: number, r: any) => s + r.units_added, 0)); assert.equal(real.second_count.units_read_by_pattern, real.headline.units_stated_as_added);
  for (const r of real.recalls) { assert.ok(r.earlier.date < r.date, r.number); assert.match(r.url, /^https?:\/\/(www\.)?cpsc\.gov\//); assert.equal(r.units_basis === 'not_stated', r.units_added === null); }
});
