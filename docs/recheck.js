// The browser's half of recheck() in src/engine.ts. The rule, the comparison and the message come from the same source files.
// The model does not run here: its two readings of each customer are the ones in the saved run.
import { compare, decide, parseRule } from './engine/rule.js';
import { draftCorrection } from './engine/reader.js';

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
/** Five results in the code, four on screen: both ways of leaving someone alone share one group. */
export const group = (r) => !r ? 'never' : { contact: 'contact', ask: 'ask', no_change: 'leave', not_dependent: 'leave', needs_person: 'person' }[r.bucket];
