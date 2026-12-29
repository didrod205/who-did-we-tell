// Everything that decides a conclusion lives here, and none of it is a model.
export type Week = { year: number; week: number };
export type Rule = { model: string; from: Week; to: Week };
export type Unit = { model: string | null; code: Week | null };
export type Conclusion = 'safe_to_use' | 'stop_using' | 'cannot_tell' | 'no_basis' | 'not_applicable';

const num = (w: Week) => w.year * 100 + w.week;
export const weekLabel = (w: Week) => `${String(w.year).slice(2)}W${String(w.week).padStart(2, '0')}`;
export const sameRule = (a: Rule | null, b: Rule | null) =>
  !!a && !!b && a.model === b.model && num(a.from) === num(b.from) && num(a.to) === num(b.to);
export const ruleText = (r: Rule) => `weeks ${r.from.week} to ${r.to.week} of ${r.to.year}`;

export function normModel(s: string | null | undefined): string | null {
  const m = /\bQ\s?T[\s-]?(\d{3})\b/i.exec(s ?? '');
  return m ? `QT-${m[1]}` : null;
}

/** Every build week written in a form the label or a person would use, always with its year. A week with no year is not a build week we can place. */
export function findCodes(text: string): { week: Week; raw: string }[] {
  const out = new Map<number, { week: Week; raw: string; at: number }>();
  const add = (y: string, w: string, m: RegExpMatchArray) => {
    const week = { year: 2000 + Number(y.slice(-2)), week: Number(w) };
    if (week.week >= 1 && week.week <= 53 && !out.has(num(week))) out.set(num(week), { week, raw: m[0], at: m.index! });
  };
  for (const m of text.matchAll(/\b(20\d{2}|\d{2})[\s-]{0,2}w(?:eek|k)?[\s.-]{0,2}(\d{2})(?!\d|\s?\?)/gi)) add(m[1], m[2], m);
  for (const m of text.matchAll(/\bw(?:eek|k)?[\s.]{0,2}(\d{1,2})(?:\s*,?\s*(?:of|in)?\s*)(20\d{2})\b/gi)) add(m[2], m[1], m);
  for (const m of text.matchAll(/\bw(?:eek|k)[\s.]{0,2}(\d{1,2})\s?\/\s?(\d{2})\b/gi)) add(m[2], m[1], m);
  return [...out.values()].sort((x, y) => x.at - y.at).map(({ week, raw }) => ({ week, raw }));
}
export const parseCodes = (text: string) => findCodes(text).map((c) => c.week);

/** Read a recall scope out of a stored fact: one model, one range of build weeks, one year. */
export function parseRule(text: string): Rule | null {
  const model = normModel(text);
  const m = /weeks?\s+(\d{1,2})\s*(?:to|through|-|\u2013|and)\s*(?:week\s*)?(\d{1,2})(?:\s*(?:of|in|,)?\s*(20\d{2}))?/i.exec(text)
    ?? /wks?\s+(\d{1,2})\s*(?:to|-)\s*(\d{1,2})(?:\s*(?:of|in|,)?\s*(20\d{2}))?/i.exec(text);
  if (!model || !m) return null;
  const year = Number(m[3] ?? /\b(20\d{2})\b/.exec(text)?.[1] ?? 0);
  if (!year) return null;
  return { model, from: { year, week: Number(m[1]) }, to: { year, week: Number(m[2]) } };
}

export function decideUnit(rule: Rule | null, u: Unit): Conclusion {
  if (!rule) return 'no_basis';
  if (u.model && u.model !== rule.model) return 'safe_to_use'; // this recall does not cover that model
  if (!u.model || !u.code) return 'cannot_tell';
  const c = num(u.code);
  return c >= num(rule.from) && c <= num(rule.to) ? 'stop_using' : 'safe_to_use';
}

/** One answer can be about two heaters. Decide each, and let the most serious one speak for the answer. */
export function decide(rule: Rule | null, units: Unit[]): { overall: Conclusion; perUnit: Conclusion[] } {
  const perUnit = (units.length ? units : [{ model: null, code: null }]).map((u) => decideUnit(rule, u));
  const order: Conclusion[] = ['stop_using', 'cannot_tell', 'no_basis', 'safe_to_use'];
  return { overall: order.find((o) => perUnit.includes(o))!, perUnit };
}

export type Bucket = 'contact' | 'no_change' | 'ask' | 'not_dependent' | 'needs_person';
export type Reading = { topic: 'product_safety' | 'other'; units: Unit[]; flags: string[] };

const unitKey = (us: Unit[]) => us.map((u) => `${u.model}|${u.code ? num(u.code) : '-'}`).sort().join(',');

/** The three-way call, plus the two states that must never be folded into it. */
export function compare(a: { first: Reading; second: Reading | null; oldRule: Rule | null; withoutRule: Rule | null; newRule: Rule }): {
  bucket: Bucket; old: Conclusion; without: Conclusion | null; next: Conclusion | null; why: string;
} {
  const concl = (r: Reading, rule: Rule | null): Conclusion => (r.topic === 'other' ? 'not_applicable' : decide(rule, r.units).overall);
  const old = concl(a.first, a.oldRule);
  if (!a.second) return { bucket: 'needs_person', old, without: null, next: null, why: 'The second reading failed, so nothing was checked. This is not the same as finding no problem.' };
  const s = a.second;
  const without = concl(s, a.withoutRule);
  const next = concl(s, a.newRule);
  if (s.topic !== a.first.topic) return { bucket: 'needs_person', old, without, next, why: 'The two readings disagree on whether the customer asked about safety.' };
  if (s.topic === 'other') return { bucket: 'not_dependent', old, without, next, why: 'The old fact was on the table, but the answer was about something else.' };
  if (unitKey(s.units) !== unitKey(a.first.units)) return { bucket: 'needs_person', old, without, next, why: 'The two readings disagree on which heater or build week the customer has.' };
  if (s.flags.length || a.first.flags.length) return { bucket: 'needs_person', old, without, next, why: 'The reader could not say whose heater a build week belongs to.' };
  if (without === old && old !== 'no_basis' && old !== 'cannot_tell') return { bucket: 'not_dependent', old, without, next, why: 'The answer comes out the same with the old fact taken away.' };
  if (next === 'cannot_tell') return { bucket: 'ask', old, without, next, why: missing(s.units) };
  const before = decide(a.oldRule, s.units).perUnit;
  const after = decide(a.newRule, s.units).perUnit;
  if (before.some((b, i) => b !== after[i])) return { bucket: 'contact', old, without, next, why: 'The same question gets a different answer today.' };
  return { bucket: 'no_change', old, without, next, why: 'The answer relied on the old fact, and still holds under the new one.' };
}
const missing = (us: Unit[]) =>
  !us.length || us.some((u) => !u.model && !u.code) ? 'We never learned which model or build week this customer has.'
  : us.some((u) => !u.code) ? 'We never learned the build week, and the range this customer was given has moved.'
  : 'We have a build week but never learned the model.';
