// The browser's half of recheck() in src/engine.ts. The rule, the comparison and the message come from the same source files.
// The model does not run here: its two readings of each customer are the ones in the saved run.
import { compare, decide, parseRule } from './engine/rule.js';
import { RULE_2015, widened } from './engine/notices.js';
import { draftCorrection } from './engine/reader.js';
import { doubtful } from './engine/live.js';

const longDay = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', year: 'numeric', month: 'long', day: 'numeric' });

/** @param to the last serial code for the expanded models. 9501 is the real notice. @returns null if this answer was never shown the old fact */
export function recheck(person, verdict, texts, oldIds, to) {
  if (!verdict) return null;
  const newRule = widened(to);
  const shown = person.sources.filter((s) => s.shown);
  const applied = shown.find((s) => s.applied);
  const oldRule = applied ? parseRule(texts[applied.id]) : null;
  const withoutRule = shown.filter((s) => !oldIds.has(s.id)).map((s) => parseRule(texts[s.id])).find(Boolean) ?? null;
  const v = compare({ first: person.reading, second: verdict.second_reading, oldRule, withoutRule, newRule });
  const units = verdict.second_reading?.units ?? [];
  const range = oldRule ?? RULE_2015;
  const draft = v.bucket === 'contact' || v.bucket === 'ask'
    ? draftCorrection({ name: person.name.split(' ')[0], bucket: v.bucket, units, told: decide(range, units).perUnit, next: decide(newRule, units).perUnit, oldRule: range, newRule, day: longDay(person.day) }).text : null;
  return { ...v, draft };
}
/** The visitor's own answer, by the same rule. */
export function recheckYou(you, person, to) {
  if (!person.v) return null;
  const texts = Object.fromEntries(you.notes.map((n) => [n.id, n.text]));
  const old = new Set(you.notes.filter((n) => parseRule(n.text)).map((n) => n.id));
  const r = recheck({ ...person, name: 'there' }, person.v, texts, old, to);
  if (r.bucket !== 'not_dependent' || !(doubtful(you.reading, you.said) || doubtful(you.second, you.said))) return r;
  return { ...r, bucket: 'needs_person', why: 'The words sound like a safety question, but the model read them as something else.', draft: null };
}
/** Five results in the code, four on screen: both ways of leaving someone alone share one group. */
export const group = (r) => !r ? 'never' : { contact: 'contact', ask: 'ask', no_change: 'leave', not_dependent: 'leave', needs_person: 'person' }[r.bucket];
