import { test } from 'node:test'; import assert from 'node:assert/strict';
import { compare, decide, parseCodes, parseRule, weekLabel, type Reading, type Rule } from '../src/rule.ts';
import { assemble, draftCorrection, draftOk } from '../src/reader.ts';
const r = (a: number, b: number): Rule => ({ model: 'QT-417', from: { year: 2026, week: a }, to: { year: 2026, week: b } });
const unit = (w: number | null, model: string | null = 'QT-417') => ({ model, code: w === null ? null : { year: 2026, week: w } });
const rd = (...units: any[]): Reading => ({ topic: 'product_safety', units, flags: [] });
const go = (first: Reading, second: Reading | null = first, withoutRule: Rule | null = null, newRule = r(10, 31)) => compare({ first, second, oldRule: r(10, 22), withoutRule, newRule }).bucket;

test('build weeks are read in every form we accept, and never guessed', () => {
  for (const s of ['26W18', '2026-W18', '26-W18', '2026W18', 'week 18 of 2026', 'week 18, 2026', 'W18 2026', '2026 week 18', 'wk 18/26']) assert.deepEqual(parseCodes(s).map(weekLabel), ['26W18'], s);
  for (const s of ['26W1?', '26W and then nothing', 'bought 14 October 2026', 'weeks 10 to 22', 'week 27', '26W77', 'last month']) assert.deepEqual(parseCodes(s), [], s);
});
test('range edges are inside', () => { for (const [w, c] of [[9, 'safe_to_use'], [10, 'stop_using'], [22, 'stop_using'], [23, 'safe_to_use']] as const) assert.equal(decide(r(10, 22), [unit(w)]).overall, c); });
test('the year counts', () => assert.equal(decide(r(10, 22), [{ model: 'QT-417', code: { year: 2025, week: 15 } }]).overall, 'safe_to_use'));
test('a rule needs a model, a range and a year', () => { assert.ok(parseRule('QT-417 weeks 10 to 22 of 2026')); assert.equal(parseRule('QT-417 weeks 10 to 22'), null); assert.equal(parseRule('weeks 10 to 22 of 2026'), null); });
test('three ways', () => { assert.equal(go(rd(unit(27))), 'contact'); assert.equal(go(rd(unit(15))), 'no_change'); assert.equal(go(rd(unit(35))), 'no_change'); assert.equal(go(rd(unit(null))), 'ask'); assert.equal(go(rd(unit(27, null))), 'ask'); });
test('a range that shrinks also changes answers', () => assert.equal(go(rd(unit(20)), rd(unit(20)), null, r(10, 15)), 'contact'));
test('two heaters: one change is enough', () => assert.equal(go(rd(unit(15), unit(27))), 'contact'));
test('a failed check is not a clean result', () => assert.equal(go(rd(unit(15)), null), 'needs_person'));
test('readings that disagree go to a person', () => { assert.equal(go(rd(unit(27)), rd(unit(15))), 'needs_person'); assert.equal(go(rd(unit(27)), { topic: 'other', units: [], flags: [] }), 'needs_person'); });
test('an answer that stands without the old fact did not depend on it', () => assert.equal(go(rd(unit(27)), rd(unit(27)), r(10, 22)), 'not_dependent'));
test('the reader cannot invent a build week or a model', () => assert.deepEqual(assemble({ asks_if_heater_is_safe: true, whose_1: 'customer', build_code: '26W18' }, 'Is my heater safe?').units, []));
test('someone else\'s heater is left out', () => assert.deepEqual(assemble({ asks_if_heater_is_safe: true, whose_1: 'someone_else', whose_2: 'customer' }, 'His QT-417 is 26W12, mine is 26W35').units.map((u) => u.code!.week), [35]));
test('an unassigned build week, or two possible models, is flagged', () => {
  assert.equal(assemble({ asks_if_heater_is_safe: true }, 'QT-417 26W12').flags.length, 1);
  assert.equal(assemble({ asks_if_heater_is_safe: true, whose_1: 'customer' }, 'QT-417 or QT-560, 26W12').flags.length, 1);
});
test('drafts with a wrong range or an invented number are refused', () => {
  const a = { bucket: 'contact', newRule: r(10, 31), units: [unit(27)], day: 'November 5, 2026', name: 'Ada' };
  assert.ok(draftOk('QT-417, weeks 10 to 31 of 2026. Stop using it and unplug it.', a, 'QT-417 26W27'));
  assert.ok(!draftOk('QT-417, weeks 10 to 22 of 2026. Stop using it and unplug it.', a, 'QT-417 26W27'));
  assert.ok(!draftOk('QT-417, weeks 10 to 31 of 2026. Stop using it and unplug it. Call 555.', a, 'QT-417 26W27'));
  assert.ok(!draftOk('QT-417, weeks 10 to 31 of 2026. Unplug it, check the label. Your heater is recalled.', { ...a, bucket: 'ask' }, ''));
});

test('a correction says when, what we said, what changed, one thing to do and where to reach us, and is sorry once', () => {
  const base = { name: 'Ada', oldRule: r(10, 22), newRule: r(10, 31), day: 'November 3, 2026' };
  const go2 = (bucket: 'contact' | 'ask', units: any[], newRule = base.newRule) => draftCorrection({ ...base, newRule, bucket, units, told: decide(base.oldRule, units).perUnit, next: decide(newRule, units).perUnit }).text;
  const contact = go2('contact', [unit(27)]); const two = go2('contact', [unit(21), unit(27)]);
  assert.ok(draftOk(contact, { ...base, bucket: 'contact', units: [unit(27)] }, 'QT-417 26W27'), contact);
  assert.ok(two.includes('26W27') && !two.includes('26W21'), 'only the heater whose answer changed is named');
  for (const units of [[], [{ model: 'QT-417', code: null }], [{ model: null, code: { year: 2026, week: 27 } }]]) { const t = go2('ask', units); assert.ok(draftOk(t, { ...base, bucket: 'ask', units }, ''), t); }
  for (const t of [contact, two, go2('ask', [])]) { assert.equal((t.match(/sorry/gi) ?? []).length, 1); assert.ok(t.includes('November 3, 2026') && /told you/.test(t) && /Reply to this message/.test(t)); }
  assert.ok(/You can use it again/.test(go2('contact', [unit(20)], r(10, 15))));
});
