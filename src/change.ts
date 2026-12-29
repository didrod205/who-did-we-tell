// A visitor moves the last recalled week. What does that do to everyone who was told the old range, the visitor included?
// Same rule and same messages as the full app (src/rule.ts, src/reader.ts). No model decides here.
import { compare, decide, parseRule, ruleText, sameRule, weekLabel, type Bucket, type Conclusion, type Reading, type Rule } from './rule.ts';
import { draftCorrection } from './reader.ts';
import { doubtful } from './live.ts';

export type Told = {
  id: string; you: boolean; customer: string; channel: string; agent: string; day: string; said: string; reading: Reading; second_reading: Reading | null; conclusion: Conclusion; reply: string; conversation: string; message_id: string;
  sources: { id: string; text: string; kind: string; applied: boolean; old: boolean }[]; reached_by: { id: string; via: string; generation: number };
};
export type Checked = { id: string; you: boolean; name: string; channel: string; day: string; bucket: Bucket; old: Conclusion; next: Conclusion | null; why: string; via: string; generation: number; draft: string | null };

export const widened = (old: Rule, to: number): Rule => ({ ...old, to: { year: old.to.year, week: to } });
export const factText = (r: Rule) => `Heater recall, updated: ${r.model} heaters built in ${ruleText(r)} are recalled. Stop using them and unplug them. Other build weeks are not affected.`;
const longDay = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', year: 'numeric', month: 'long', day: 'numeric' });

export function checkAgain(a: Told, oldFact: Rule, newRule: Rule): Checked {
  const applied = a.sources.find((s) => s.applied); const oldRule = applied ? parseRule(applied.text) : null;
  const withoutRule = a.sources.filter((s) => !s.old).map((s) => parseRule(s.text)).find(Boolean) ?? null;
  let v = compare({ first: a.reading, second: a.second_reading, oldRule, withoutRule, newRule });
  if (v.bucket === 'not_dependent' && a.you && (doubtful(a.reading, a.said) || doubtful(a.second_reading, a.said))) v = { ...v, bucket: 'needs_person', why: 'The words sound like a safety question, but the model read them as something else.' };
  const units = a.second_reading?.units ?? [], range = oldRule ?? oldFact;
  const draft = v.bucket === 'contact' || v.bucket === 'ask'
    ? draftCorrection({ name: a.you ? 'there' : a.customer.split(' ')[0], bucket: v.bucket, units, told: decide(range, units).perUnit, next: decide(newRule, units).perUnit, oldRule: range, newRule, day: longDay(a.day) }).text : null;
  return { id: a.id, you: a.you, name: a.you ? 'You' : a.customer, channel: a.channel, day: a.day, bucket: v.bucket, old: v.old, next: v.next, why: v.why, via: a.reached_by.via, generation: a.reached_by.generation, draft };
}
export const count = (rows: Checked[]) => { const n: Record<Bucket, number> = { contact: 0, ask: 0, no_change: 0, not_dependent: 0, needs_person: 0 }; for (const r of rows) n[r.bucket]++; return n; };
/** A note that still states the old range is not used for this visitor, whatever its id. */
export const statesOld = (text: string, old: Rule) => sameRule(parseRule(text), old);

const LINE: [Bucket, string][] = [['contact', 'Contact them, the answer is different now'], ['ask', 'Ask them one question, we cannot tell'], ['no_change', 'Leave them, the answer still holds'], ['not_dependent', 'Leave them, the answer never depended on it'], ['needs_person', 'A person needs to read it']];
/** The notice that is filed. The visitor has a line in it like everybody else. */
export function notice(a: { old: string; now: string; newId: string; day: string; rows: Checked[]; approved: boolean }) {
  const n = count(a.rows), you = a.rows.find((r) => r.you), part = (b: Bucket) => a.rows.filter((r) => r.bucket === b).sort((x, y) => Number(y.you) - Number(x.you));
  const said = (c: Conclusion) => c === 'safe_to_use' ? ' We said "keep using it".' : c === 'stop_using' ? ' We said "stop using it".' : '';
  const line = (r: Checked) => `- ${r.you ? '**You**' : r.name}, ${r.channel}, ${r.day} (${r.id}).${said(r.old)} ${r.why}${r.you && r.draft ? ` Message: ${a.approved ? 'approved by you' : 'waiting for you'}.` : ''}`;
  return [`# Recall notice for a shared fact`, `All customers, products and the store are made up. No message was sent.`, `## What changed`, `- Before: ${a.old}\n- After: ${a.now}\n- Set and confirmed by: a visitor, ${a.day}\n- New memory in Meko: ${a.newId}`,
    `## Who had been told`, `${a.rows.length} answers had the old fact in front of them.${you ? ' One of them is yours.' : ''}`, `| Result | People |\n|---|---:|\n${LINE.map(([b, t]) => `| ${t} | ${n[b]} |`).join('\n')}`,
    ...LINE.filter(([b]) => n[b]).flatMap(([b, t]) => [`### ${t.split(',')[0]}`, part(b).map(line).join('\n')]), ...(you?.draft && a.approved ? [`## The message you approved`, `> ${you.draft}`] : [])].join('\n\n') + '\n';
}
export { weekLabel };
