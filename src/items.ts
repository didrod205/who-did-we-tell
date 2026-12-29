// The reader for any product: which unit does this customer have? Code finds model numbers, dates, serials and marks as people write them.
// The model says whether the question is about safety and whose each one is. The rule in src/rule.ts decides the rest.
import type { Item, Scope } from './rule.ts';
import type { Ask, Llm } from './llm.ts';

/** How the code on the product is written. It comes from the notice. `digits` is a plain number. */
export type CodeKind = 'yyww' | 'date' | 'month' | 'lamp' | 'vin7' | 'serial' | 'digits' | null;
export function kindOf(code: string): CodeKind {
  if (/^Model number only/i.test(code)) return null; if (/YYWW/.test(code)) return 'yyww'; if (/year, month, day/i.test(code)) return 'date'; if (/1E on the lamp/i.test(code)) return 'lamp';
  if (/year and month/i.test(code)) return 'month'; if (/VIN/.test(code)) return 'vin7'; if (/after the letter A/i.test(code)) return 'serial'; return 'digits';
}
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']; const MON = '(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\.?';
const two = (s: string | number) => String(s).padStart(2, '0'); const mm = (s: string) => two(MONTHS.indexOf(s.toLowerCase().slice(0, 3)) + 1);
type Found = { value: string; raw: string; at: number };
const FORMS: Record<Exclude<CodeKind, null>, [RegExp, (m: RegExpMatchArray) => string | null][]> = {
  yyww: [[/\bweek (\d{1,2}) (?:of|in) (?:20)(\d{2})\b/gi, (m) => m[2] + two(m[1])], [/\b(\d{2})[- ]?W(\d{2})\b/gi, (m) => m[1] + m[2]], [/(?<![\d.#-])(\d{2})(\d{2})(?![\d-]|\.\d)/g, (m) => (Number(m[2]) >= 1 && Number(m[2]) <= 53 ? m[1] + m[2] : null)]],
  date: [[new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)? ${MON},? (\\d{4})\\b`, 'gi'), (m) => m[3] + mm(m[2]) + two(m[1])], [new RegExp(`\\b${MON} (\\d{1,2})(?:st|nd|rd|th)?,? (\\d{4})\\b`, 'gi'), (m) => m[3] + mm(m[1]) + two(m[2])],
    [/\b(\d{4})-(\d{2})-(\d{2})\b/g, (m) => m[1] + m[2] + m[3]], [/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/g, (m) => m[3] + two(m[1]) + two(m[2])]],
  month: [[new RegExp(`\\b${MON} (\\d{4})\\b`, 'gi'), (m) => m[2] + mm(m[1])], [/\b(\d{4})-(\d{2})\b(?!-)/g, (m) => m[1] + m[2]], [/(?<!\/)\b(\d{1,2})\/(\d{4})\b/g, (m) => m[2] + two(m[1])]],
  lamp: [[new RegExp(`\\b${MON} (\\d{4})\\b`, 'gi'), (m) => m[2] + mm(m[1])], [/\b(\d)([A-L])\b/g, (m) => `201${m[1]}${two(m[2].charCodeAt(0) - 64)}`]],
  vin7: [[/\b[A-HJ-NPR-Z0-9]{10}(\d{7})\b/g, (m) => m[1]], [/\b(\d{7})\b/g, (m) => m[1]]],
  serial: [[/\bA(\d{4})\d*\b/g, (m) => m[1]]],
  digits: [[/\bcode(?: is| of|:)? (\d{3,4})\b/gi, (m) => m[1]]],
};
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export function findItemCodes(text: string, kind: CodeKind): Found[] {
  const out: Found[] = []; if (!kind) return out;
  for (const [re, value] of FORMS[kind]) for (const m of text.matchAll(re)) { const v = value(m); if (v && !out.some((x) => m.index! < x.at + x.raw.length && x.at < m.index! + m[0].length)) out.push({ value: v, raw: m[0], at: m.index! }); }
  return out.sort((a, b) => a.at - b.at).filter((x, i, all) => all.findIndex((y) => y.value === x.value) === i);
}
/** Models from the notice first, the long ones before the short ones. Then anything built like one of them, so a model that is not in the notice is seen as another model and not as unknown. */
export function findModels(text: string, known: string[]): Found[] {
  const out: Found[] = []; const free = (at: number, n: number) => !out.some((x) => at < x.at + x.raw.length && x.at < at + n);
  const add = (re: RegExp, value: (m: RegExpMatchArray) => string) => { for (const m of text.matchAll(re)) if (free(m.index!, m[0].length)) out.push({ value: value(m), raw: m[0], at: m.index! }); };
  for (const k of [...known].sort((a, b) => b.length - a.length)) for (const form of new Set([k, k.replace(/^[A-Z][a-z]+ (?=\S* ?\S*\d)/, '')])) add(new RegExp(`(?<![\\w.-])${esc(form).replace(/ /g, '\\s?').replace(/\\-|-/g, '[- ]?')}(?![\\w-]|\\.\\d)`, 'gi'), () => k);
  for (const k of known) { const head = /^[A-Z]*\d?[A-Z]+/.exec(k.replace(/^[A-Z][a-z]+ .*/, ''))?.[0]; if (head && head.length >= 2) add(new RegExp(`(?<![\\w-])${head}-?\\d{2,}[A-Z]?\\b`, 'g'), (m) => m[0]); }
  return out.sort((a, b) => a.at - b.at).filter((x, i, all) => all.findIndex((y) => y.value === x.value) === i);
}
export function findMarks(text: string): Record<string, string> {
  const s = /\bsupplier(?: number| no\.?)? (\d{5})\b/i.exec(text)?.[1]; const dot = /\b(?:no|without a|not have a) green dot\b/i.test(text) ? 'no' : /\bgreen dot\b/i.test(text) ? 'yes' : null;
  return { ...(s ? { 'supplier number': s } : {}), ...(dot ? { 'green dot': dot } : {}) };
}
export type ItemReading = { topic: 'product_safety' | 'other'; item: Item; flags: string[] };
const TASK = [`You sort messages sent to a store about a product. Do not answer the customer. Fill in the form.
wants: what the customer wants, in under 12 words.
asks_if_safe: true if they want to know whether the product is safe, dangerous, faulty, recalled, affected, or all right to use or keep. false for anything else: buying, price, parts, cleaning, how it works.`,
`You audit old store chats about a product. Read what the customer wrote and fill in the form.
First write in "wants", in under 12 words, what the customer is trying to find out.
Then set asks_if_safe. Ask yourself: if the store had to say "stop using it" or "you can keep using it", would that answer this customer's question? If yes, true. If they need a product, a price, a part or an instruction, false.`];
const WHOSE = `
whose: for each number listed under the message, say whose product it is on. "customer" if it is on the product the customer owns, looks after or is asking about. "someone_else" if the customer only mentions another person's product, such as a friend's, to compare.`;
export async function readItem(llm: Llm, text: string, about: { scopes: Scope[]; code: string }, pass: 1 | 2, onUsage?: Ask['onUsage']): Promise<ItemReading> {
  const known = [...new Set(about.scopes.flatMap((s) => s.models ?? []))]; const models = findModels(text, known);
  const codes = findItemCodes(models.reduce((t, m) => t.slice(0, m.at) + '_'.repeat(m.raw.length) + t.slice(m.at + m.raw.length), text), kindOf(about.code)); const all = [...models, ...codes];
  const props: any = { wants: { type: 'string', maxLength: 120 }, asks_if_safe: { type: 'boolean' } }; for (const i of all.keys()) props[`whose_${i + 1}`] = { type: 'string', enum: ['customer', 'someone_else'] };
  const form = JSON.parse(await llm.ask({ system: TASK[pass - 1] + (all.length ? WHOSE : ''), user: `Message:\n${text}${all.length ? `\n\nNumbers in the message:\n${all.map((x, i) => `whose_${i + 1}: ${x.raw}`).join('\n')}` : ''}`,
    schema: { type: 'object', additionalProperties: false, required: Object.keys(props), properties: props }, maxTokens: 160, onUsage }));
  const mine = (xs: Found[], from: number) => xs.filter((_, i) => form[`whose_${from + i + 1}`] !== 'someone_else'); const m = mine(models, 0), c = mine(codes, models.length); const flags: string[] = [];
  if (m.length > 1) flags.push(`Two models: ${m.map((x) => x.value).join(', ')}`); if (c.length > 1) flags.push(`Two codes: ${c.map((x) => x.raw).join(', ')}`);
  return { topic: form.asks_if_safe === true ? 'product_safety' : 'other', item: { model: m[0]?.value ?? null, code: c[0]?.value ?? null, marks: findMarks(text) }, flags };
}
/** A scope in plain words, for a reply or for a model that has to read it. */
export function scopeText(s: Scope, code: string) {
  const span = (p: NonNullable<Scope['spans']>[number]) => `${p.from === null ? `up to ${p.to}` : p.from === p.to ? p.from : `${p.from} to ${p.to}`}${p.when ? ` (only ${Object.entries(p.when).map(([k, v]) => `${k}: ${v}`).join(', ')})` : ''}`;
  return `${s.models ? `Models ${s.models.join(', ')}. ` : ''}${s.spans ? `${code}: ${s.spans.map(span).join('; ')}.` : 'All units of these models.'}`;
}
