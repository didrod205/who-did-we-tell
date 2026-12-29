// The 14 real recall changes with made-up customers: our way against a large model that reads every old chat again. Both use the same model.
// MODEL_ROUTE is a private address that runs a model on Workers AI, MODEL_ROUTE_KEY opens it. Replies are kept on disk, so a second run costs nothing.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'; import { createHash } from 'node:crypto';
import { followUp } from '../src/rule.ts'; import { readItem, scopeText } from '../src/items.ts'; import type { Ask, Llm } from '../src/llm.ts';
const MODEL = '@cf/meta/llama-3.3-70b-instruct-fp8-fast', PRICE = [26668, 204805], MOST_NEURONS = Number(process.env.MOST_NEURONS ?? 7000);
let neurons = 0;
class Route implements Llm {
  name = MODEL; usage = { calls: 0, cached: 0, inputTokens: 0, outputTokens: 0 }; all = { calls: 0, input: 0, output: 0 };
  async ask(a: Ask) {
    const input = { messages: [{ role: 'system', content: a.system }, { role: 'user', content: a.user }], temperature: 0, max_tokens: a.maxTokens ?? 200, response_format: { type: 'json_schema', json_schema: a.schema } };
    const dir = new URL('../.cache/model_real/', import.meta.url); mkdirSync(dir, { recursive: true }); const f = new URL(`${createHash('sha256').update(JSON.stringify([MODEL, input])).digest('hex').slice(0, 32)}.json`, dir);
    let r: any; if (existsSync(f)) { r = JSON.parse(readFileSync(f, 'utf8')); this.usage.cached++; }
    else { if (neurons >= MOST_NEURONS) throw new Error('Stopped at the neuron limit set for this run'); const res = await fetch(process.env.MODEL_ROUTE!, { method: 'POST', headers: { 'x-k': process.env.MODEL_ROUTE_KEY! }, body: JSON.stringify({ m: MODEL, i: input }) }); if (!res.ok) throw new Error(`Model: HTTP ${res.status} ${(await res.text()).slice(0, 200)}`);
      r = await res.json(); if (!r.usage?.prompt_tokens) throw new Error('No token count came back'); writeFileSync(f, JSON.stringify(r)); neurons += (r.usage.prompt_tokens * PRICE[0] + r.usage.completion_tokens * PRICE[1]) / 1e6; this.usage.calls++; }
    this.all.calls++; this.all.input += r.usage.prompt_tokens; this.all.output += r.usage.completion_tokens; return typeof r.response === 'string' ? r.response : JSON.stringify(r.response);
  }
}
const json = (p: string) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8')); const cases = new Map<string, any>(json('../data/cpsc/rules.json').cases.map((c: any) => [c.id, c])); const chats: any[] = json('../data/real_set.json').chats.filter((c: any) => !process.env.ONLY || c.id.startsWith(process.env.ONLY));
type Out = 'contact' | 'ask' | 'leave' | 'person'; const key = (i: any) => JSON.stringify([i.model, i.code, i.marks]);
async function ours(llm: Llm, c: any, k: any): Promise<{ out: Out; why: string }> {
  const about = { scopes: [k.before, k.after], code: k.code }; const [a, b] = [await readItem(llm, c.said, about, 1), await readItem(llm, c.said, about, 2)];
  if (a.topic !== b.topic) return { out: 'person', why: 'The two readings disagree on whether this was about safety.' }; if (a.topic === 'other') return { out: 'leave', why: 'Not about safety.' };
  if (key(a.item) !== key(b.item)) return { out: 'person', why: 'The two readings disagree on which unit it is.' }; if (a.flags.length || b.flags.length) return { out: 'person', why: [...a.flags, ...b.flags][0] };
  const f = followUp(k.before, k.after, b.item); return { out: f === 'no_change' ? 'leave' : f, why: `Rule on ${key(b.item)}` };
}
async function rereading(llm: Llm, c: any, k: any): Promise<{ out: Out | null; why: string }> {
  const remedy = (s: any) => s.remedy === 'as in the notice' ? '' : ` Remedy: ${s.remedy}.`;
  const system = `You work for a store. A recall was extended or its remedy changed. Read one old customer chat and decide what the store should do now.
How the code on the product works: ${k.code}.
Old notice covers: ${scopeText(k.before, 'Code')}${remedy(k.before)}
New notice covers: ${scopeText(k.after, 'Code')}${remedy(k.after)}
Choose one:
"contact": the customer asked whether their product is safe or recalled, and the right answer is different under the new notice, or their product is covered and what the store offers has changed.
"ask": the customer asked whether their product is safe or recalled, but the chat does not give what is needed to tell under the new notice.
"leave": the right answer is the same as before, or the chat is about something else.
Fill in: product (the customer's own model and code, or "not given"), reason (under 25 words), then decision.`;
  const raw = await llm.ask({ system, user: `Customer: ${c.said}\nStore: ${c.reply}`, maxTokens: 200, schema: { type: 'object', additionalProperties: false, required: ['product', 'reason', 'decision'], properties: { product: { type: 'string', maxLength: 80 }, reason: { type: 'string', maxLength: 200 }, decision: { type: 'string', enum: ['contact', 'ask', 'leave'] } } } });
  try { const j = JSON.parse(raw); return { out: j.decision, why: j.reason }; } catch { return { out: null, why: 'The reply was not readable.' }; }
}
async function run(name: string, way: (l: Llm, c: any, k: any) => Promise<{ out: Out | null; why: string }>) {
  const llm = new Route(); const rows: any[] = new Array(chats.length); let next = 0;
  await Promise.all([1, 2, 3, 4].map(async () => { while (next < chats.length) { const n = next++, c = chats[n]; const r = await way(llm, c, cases.get(c.case)); rows[n] = { id: c.id, case: c.case, expected: c.expected, got: r.out, why: r.why }; } }));
  const n = (f: (r: any) => boolean) => rows.filter(f).length; const need = (r: any) => r.expected !== 'leave';
  return { name, model: MODEL, chats: rows.length, needed_contact_or_question: n(need), right: n((r) => r.got === r.expected),
    missed: n((r) => need(r) && r.got === 'leave'), contacted_for_nothing: n((r) => !need(r) && (r.got === 'contact' || r.got === 'ask')), wrong_kind: n((r) => need(r) && r.got !== r.expected && (r.got === 'contact' || r.got === 'ask')), to_a_person: n((r) => r.got === 'person'), unreadable: n((r) => r.got === null),
    calls: llm.all.calls, tokens: llm.all.input + llm.all.output, input_tokens: llm.all.input, output_tokens: llm.all.output, new_calls: llm.usage.calls, rows };
}
const result = { about: 'Rules from real notices, made-up customers.', set: createHash('sha256').update(readFileSync(new URL('../data/real_set.json', import.meta.url))).digest('hex'), ours: await run('Read twice, then the rule', ours), reread: await run('The same large model reads every chat again', rereading), neurons_this_run: 0 }; result.neurons_this_run = Math.round(neurons);
if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify(result, null, 1));
for (const w of [result.ours, result.reread]) { const { rows, ...x } = w; console.log(JSON.stringify(x)); for (const r of rows.filter((r: any) => r.got !== r.expected)) console.log('  ', r.id, r.expected, '->', r.got, '|', r.why); } console.log('neurons', result.neurons_this_run);
