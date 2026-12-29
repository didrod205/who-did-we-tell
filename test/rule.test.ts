import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import { createHash } from 'node:crypto';
import { codeAt, compare, decide, findModels, monthNo, normModel, parseCodes, parseRule, sameRule, tableText, type Reading, type Rule } from '../src/rule.ts';
import { LISTED, OTHER_SERIALS, RULE_2015, RULE_2017, STARRED, TABLE_2015, TABLE_2017, together, widened } from '../src/notices.ts';
import { assemble, draftCorrection, safetyReply } from '../src/reader.ts'; import { COPY, DOCS, NEW_FACT, NEW_NOTICE, OLD_FACT, OLD_NOTICE } from '../src/world.ts'; import { ifYouOwnOne } from '../src/live.ts';
const unit = (code: string | null, model: string | null = 'SHX7ER') => ({ model, code }); const rd = (...units: any[]): Reading => ({ topic: 'product_safety', units, flags: [] });
const go = (first: Reading, second: Reading | null = first, withoutRule: Rule | null = null, newRule = RULE_2017) => compare({ first, second, oldRule: RULE_2015, withoutRule, newRule }).bucket;
const at = (r: Rule, model: string, code: string) => decide(r, [unit(code, model)]).overall === 'stop_using';

test('serial codes are read in the forms people use, and never guessed', () => {
  for (const s of ['FD 9406', 'FD9406', 'fd 9406 00231', 'FD 94/06', 'FD-9406', 'F.D. 9406', 'serial number 9406', 'serial number is 9406']) assert.deepEqual(parseCodes(s), ['9406'], s);
  for (const s of ['FD 9 and then nothing', 'bought 14 October 2014', 'FD 9413', 'FD 9400', 'June 2014', 'in 9406 days', 'order 9406']) assert.deepEqual(parseCodes(s), [], s);
  assert.equal(monthNo('9401') - monthNo('9312'), 1); assert.equal(codeAt(monthNo('9312') + 1), '9401');
});
test('a model number is matched by how it begins, and half of one is no model at all', () => {
  for (const [s, m] of [['shx7er', 'SHX7ER'], ['SHX7ER55UC/01', 'SHX7ER'], ['SHE 9PT', 'SHE9PT'], ['DWHD651JFP', 'DWHD65'], ['JDB9600CWX', 'JDB9600CWX'], ['DF 2417', 'DF2417']]) assert.deepEqual(findModels(`Mine is a ${s}.`), [m], s);
  assert.equal(normModel('SHE68'), null, 'SHE68E and SHE68T have different codes'); assert.equal(normModel('SHE3AR75UC'), 'SHE3AR'); assert.deepEqual(findModels('she 2015 bought it, no idea'), []);
  assert.equal(decide(RULE_2015, [unit('9406', normModel('630.13003'))]).overall, 'cannot_tell'); assert.equal(OTHER_SERIALS.length, 4);
});
test('the two tables hold what the notices list, and every edge is where they put it', () => {
  assert.deepEqual(TABLE_2015.map((r) => [r.models.length, r.from, r.to]), [[22, '8801', '9312'], [3, '8904', '9312'], [2, '8908', '9312']]);
  assert.deepEqual(TABLE_2017.map((r) => [r.models.length, r.from, r.to]), [[18, '9209', '9403'], [16, '9401', '9501'], [3, '9401', '9501'], [3, '9404', '9501'], [1, '9209', '9403'], [2, '9401', '9501']]);
  assert.deepEqual([...STARRED].sort(), TABLE_2017.flatMap((r) => r.models).filter((m) => TABLE_2015.some((r) => r.models.includes(m))).sort(), 'the starred models are the ones in both tables'); assert.equal(LISTED.length, 27 + 43 - STARRED.length);
  // One by one: covered after the expansion means covered by either table, and nothing else.
  const inTable = (t: typeof TABLE_2015, m: string, n: number) => t.some((r) => r.models.includes(m) && n >= monthNo(r.from) && n <= monthNo(r.to));
  for (const m of LISTED) for (let n = monthNo('8701'); n <= monthNo('9612'); n++) { const c = codeAt(n); assert.equal(at(RULE_2015, m, c), inTable(TABLE_2015, m, n), `${m} ${c}`); assert.equal(at(RULE_2017, m, c), inTable(TABLE_2015, m, n) || inTable(TABLE_2017, m, n), `${m} ${c}`); }
  assert.throws(() => together([{ models: ['X'], from: '8801', to: '9301' }], [{ models: ['X'], from: '9401', to: '9501' }]), /do not meet/);
});
test('every note that states the recall is read back as the same table, and a torn one is not used', () => {
  for (const t of [OLD_FACT, COPY, DOCS[OLD_NOTICE]]) assert.ok(sameRule(parseRule(t), RULE_2015)); for (const t of [NEW_FACT, NEW_NOTICE.text]) assert.ok(sameRule(parseRule(t), RULE_2017));
  assert.equal(parseRule(OLD_FACT.replace('; DWHD64, DWHD65: FD 8908 to FD 9312', '')), null); assert.equal(parseRule('SHX7ER: FD 8801 to FD 9312'), null); assert.equal(parseRule(OLD_FACT.replace(/FD 8904/, 'FD 8913')), null);
});
test('a what-if moves only the models the notice expanded, and says what it is', () => {
  const w = widened('9512'); assert.equal(w.whatIf, true); assert.ok(at(w, 'SHX7ER', '9512')); assert.ok(!at(w, 'SGE68U', '9502')); assert.ok(!at(w, 'SHE68E', '9401')); assert.ok(sameRule(widened('9501'), RULE_2017)); assert.equal(widened('9501').whatIf, undefined);
});
test('three ways', () => { assert.equal(go(rd(unit('9406'))), 'contact'); assert.equal(go(rd(unit('9105'))), 'no_change'); assert.equal(go(rd(unit('9502'))), 'no_change'); assert.equal(go(rd(unit(null))), 'ask'); assert.equal(go(rd(unit('9406', null))), 'ask'); assert.equal(go(rd(unit('9301', 'SHE53T'))), 'contact'); assert.equal(go(rd(unit('9402', 'SHE68E'))), 'no_change'); });
test('two dishwashers: one change is enough', () => assert.equal(go(rd(unit('9105'), unit('9406'))), 'contact'));
test('a failed check is not a clean result', () => assert.equal(go(rd(unit('9105')), null), 'needs_person'));
test('readings that disagree go to a person', () => { assert.equal(go(rd(unit('9406')), rd(unit('9105'))), 'needs_person'); assert.equal(go(rd(unit('9406')), { topic: 'other', units: [], flags: [] }), 'needs_person'); });
test('an answer that stands without the old fact did not depend on it', () => assert.equal(go(rd(unit('9406')), rd(unit('9406')), RULE_2015), 'not_dependent'));
test('the reader cannot invent a serial code or a model', () => assert.deepEqual(assemble({ asks_if_dishwasher_is_safe: true, whose_1: 'customer', serial: 'FD 9105' }, 'Is my dishwasher safe?').units, []));
test('someone else\'s dishwasher is left out', () => assert.deepEqual(assemble({ asks_if_dishwasher_is_safe: true, whose_1: 'someone_else', whose_2: 'customer' }, 'His SHX7ER is FD 9105, mine is FD 9506').units.map((u) => u.code), ['9506']));
test('an unassigned serial code, or two possible models, is flagged', () => { assert.equal(assemble({ asks_if_dishwasher_is_safe: true }, 'SHX7ER FD 9105').flags.length, 1); assert.equal(assemble({ asks_if_dishwasher_is_safe: true, whose_1: 'customer' }, 'SHX7ER or SHE9PT, FD 9105').flags.length, 1); });
test('answers and corrections ask only for what the notices ask, and never call a dishwasher safe', () => {
  const all: string[] = []; for (const r of [RULE_2015, RULE_2017, widened('9506')]) for (const us of [[unit('9406')], [unit('9105')], [unit('9602')], [unit(null)], [unit('9406', 'SHE3AR')], []]) {
    const d = decide(r, us); const t = safetyReply(r, us, d.perUnit); all.push(t); if (d.overall !== 'safe_to_use') assert.match(t, /contact the manufacturer for a free inspection and repair/);
    for (const bucket of ['contact', 'ask'] as const) if (us.length && us[0].code || bucket === 'ask') all.push(draftCorrection({ name: 'Ada', bucket, units: us, told: ['safe_to_use'], next: ['stop_using'], oldRule: RULE_2015, newRule: r, day: 'June 14, 2016' }).text); }
  for (const t of all) { assert.doesNotMatch(t, /unplug|refund|\bis safe\b|keep using|Bosch|BSH|Gaggenau|Thermador|Jenn/i, t); assert.doesNotMatch(t, /[\u00b7\u2014]/); }
  const c = draftCorrection({ name: 'Ada', bucket: 'contact', units: [unit('9105'), unit('9406')], told: ['stop_using', 'safe_to_use'], next: ['stop_using', 'stop_using'], oldRule: RULE_2015, newRule: RULE_2017, day: 'June 14, 2016' }).text;
  assert.ok(c.includes('FD 9406') && !c.includes('FD 9105'), 'only the dishwasher whose answer changed is named'); assert.match(c, /That matched the notice on that day\. On October 20, 2017/); assert.match(c, /CPSC notice 18-013/);
  assert.match(ifYouOwnOne([unit('9406')]).text, /is in the real recall/); assert.equal(ifYouOwnOne([unit('9602')]).listed, false);
});
test('the customers were fixed before the run, and the rule agrees with their key when the reading is right', () => {
  const set = JSON.parse(readFileSync(new URL('../data/demo_set.json', import.meta.url), 'utf8')); assert.equal(createHash('sha256').update(JSON.stringify(set.cases)).digest('hex'), set.sha256_of_cases); assert.equal(set.cases.length, 74);
  for (const c of set.cases) { const t = c.messages.map((m: any) => m.said).join('\n'), n = parseCodes(t).length; const form: any = { asks_if_dishwasher_is_safe: c.truth !== 'not_dependent' }; for (let i = 1; i <= n; i++) form[`whose_${i}`] = i === 1 && /someone else/.test(c.group) ? 'someone_else' : 'customer'; assert.equal(go(assemble(form, t)), c.truth, t); assert.ok(c.messages[0].day > '2015-10-01' && c.messages[0].day < '2017-10-20'); }
});
