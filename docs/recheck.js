// The browser's half of recheck() in src/engine.ts. The rule, the comparison and the message come from the same source files.
// The model does not run here: its two readings of each customer are the ones in the saved run.
import { compare, decide, parseRule } from './engine/rule.js';
import { draftCorrection, safetyReply } from './engine/reader.js';
import { doubtful } from './engine/live.js';

export const SAVED_WEEK = 31;
const longDay = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', year: 'numeric', month: 'long', day: 'numeric' });

/** @returns null if this answer was never shown the old fact */
export function recheck(person, verdict, texts, oldIds, week) {
  if (!verdict) return null;
  const newRule = { model: 'QT-417', from: { year: 2026, week: 10 }, to: { year: 2026, week } };
  const shown = person.sources.filter((s) => s.shown);
  const applied = shown.find((s) => s.applied);
  const oldRule = applied ? parseRule(texts[applied.id]) : null;
  const withoutRule = shown.filter((s) => !oldIds.has(s.id)).map((s) => parseRule(texts[s.id])).find(Boolean) ?? null;
  const v = compare({ first: person.reading, second: verdict.second_reading, oldRule, withoutRule, newRule });
  const units = verdict.second_reading?.units ?? [];
  const range = oldRule ?? { ...newRule, to: { year: 2026, week: 22 } };
  const draft = v.bucket === 'contact' || v.bucket === 'ask'
    ? draftCorrection({ name: person.name.split(' ')[0], bucket: v.bucket, units, told: decide(range, units).perUnit, next: decide(newRule, units).perUnit, oldRule: range, newRule, day: longDay(person.day) }).text : null;
  return { ...v, draft };
}
/** The visitor's own answer, by the same rule. `you.told` is the label they gave after we asked. */
export function recheckYou(you, person, week) {
  if (!person.v) return null;
  const newRule = { model: 'QT-417', from: { year: 2026, week: 10 }, to: { year: 2026, week } };
  if (you.told) {
    const units = [{ model: you.told.model, code: { year: 2026, week: you.told.week } }]; const d = decide(newRule, units); const stop = d.overall === 'stop_using';
    return { bucket: stop ? 'contact' : 'no_change', old: you.conclusion, without: 'no_basis', next: d.overall, why: `Now we know the label, and it is ${stop ? 'part of' : 'not part of'} the recall.`, draft: safetyReply(newRule, units, d.perUnit), answered: true };
  }
  const texts = Object.fromEntries(you.notes.map((n) => [n.id, n.text]));
  const r = recheck({ ...person, name: 'there' }, person.v, texts, new Set(you.notes.filter((n) => parseRule(n.text)).map((n) => n.id)), week);
  return r.bucket === 'not_dependent' && (doubtful(you.reading, you.said) || doubtful(you.second, you.said)) ? { ...r, bucket: 'needs_person', why: 'The words sound like a safety question, but the model read them as something else.', draft: null } : r;
}
/** Five results in the code, four on screen: both ways of leaving someone alone share one group. */
export const group = (r) => !r ? 'never' : { contact: 'contact', ask: 'ask', no_change: 'leave', not_dependent: 'leave', needs_person: 'person' }[r.bucket];
