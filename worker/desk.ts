// What the live desk does with one request. No Cloudflare code here, so the tests run it as it is.
import { createHmac, timingSafeEqual } from 'node:crypto';
import type { ContextLayer, Hit } from '../src/meko.ts';
import type { Ask, Llm } from '../src/llm.ts';
import type { Reading } from '../src/rule.ts';
import { read } from '../src/reader.ts';
import { answerLive, cleanText, MAX_CHARS, oneHeater, type Note } from '../src/live.ts';
import type { Turn } from './limits.ts';

export interface Meter { take(visitor: string, free?: boolean): Promise<Turn>; giveBack(visitor: string): Promise<void>; secondLook(): Promise<boolean>; mayRead(visitor: string): Promise<boolean>; counts(): Promise<object> }
export type Desk = {
  meko: ContextLayer; llm: Llm; meter: Meter; secret: string; origins: string[];
  /** The only memories and documents an answer may use: id to kind. Anything else, such as notes Meko made from other visitors, is left out. */
  seeds: Record<string, string>;
  now?: () => Date; id?: () => string; later?: (p: Promise<unknown>) => void;
};
const AGENT = 'store_chat';
const LOOKUP = 'Heater recall: which build weeks are recalled, stop using, unplug';
const mac = (secret: string, s: string) => createHmac('sha256', secret).update(s).digest('hex').slice(0, 40);
const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const reply = (status: number, body: object, origin: string) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', 'access-control-allow-origin': origin, vary: 'origin' } });

export async function handle(req: Request, d: Desk): Promise<Response> {
  const origin = req.headers.get('origin') ?? ''; const path = new URL(req.url).pathname.replace(/^\/desk/, '');
  if (!d.origins.includes(origin)) return new Response('This desk only answers its own page.', { status: 403 });
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: { 'access-control-allow-origin': origin, 'access-control-allow-methods': 'POST', 'access-control-allow-headers': 'content-type,x-desk-pass', 'access-control-max-age': '86400', vary: 'origin' } });
  if (req.method !== 'POST') return reply(405, { error: 'POST only' }, origin);
  let body: any; const raw = await req.text(); if (raw.length > 2000) return reply(413, { error: 'Too long' }, origin);
  try { body = JSON.parse(raw); } catch { return reply(400, { error: 'Not JSON' }, origin); }
  const owner = same(req.headers.get('x-desk-pass') ?? '', mac(d.secret, 'owner'));
  // The address is never stored. A keyed hash of it, new every day, is.
  const visitor = mac(d.secret, `${req.headers.get('cf-connecting-ip') ?? 'none'}|${(d.now?.() ?? new Date()).toISOString().slice(0, 10)}`).slice(0, 16);
  if (path === '/ask') return ask(body, d, visitor, owner, origin);
  if (path === '/find') return find(body, d, visitor, origin);
  if (path === '/counts' && owner) return reply(200, await d.meter.counts(), origin);
  return reply(404, { error: 'No such call' }, origin);
}

async function ask(b: any, d: Desk, visitor: string, owner: boolean, origin: string) {
  const said = cleanText(b?.said); const model = String(b?.label?.model ?? ''), week = Number(b?.label?.week);
  if (!said || said.length > MAX_CHARS) return reply(400, { error: `Write 1 to ${MAX_CHARS} characters.` }, origin);
  if (!/^QT-\d{3}$/.test(model) || !Number.isInteger(week) || week < 1 || week > 53) return reply(400, { error: 'That label does not look right.' }, origin);
  const turn = await d.meter.take(visitor, owner); if (!turn.ok) return reply(429, { resting: true, why: turn.why }, origin);
  let saving = false;
  try {
    const session = `live-${d.id?.() ?? crypto.randomUUID()}`; const day = (d.now?.() ?? new Date()).toISOString().slice(0, 10);
    const conversation = await d.meko.conversation(AGENT, session, 'Live desk: a visitor', { live: true, day });
    const spent: { name: string; input: number; output: number }[] = [];
    const reading = (pass: 1 | 2) => read(d.llm, said, pass, (input, output) => { spent.push({ name: pass === 1 ? 'read the customer' : 'second reading', input, output }); }).then((r) => oneHeater(r, said));
    // Both readings are taken now, so the check after the recall grows needs no second live call.
    const [found, first, second] = await Promise.all([d.meko.search({ conversation, agent: AGENT, query: said, limit: 20 }), reading(1), reading(2).catch((): Reading | null => null)]);
    const pick = (hits: Hit[]): Note[] => hits.filter((h) => d.seeds[h.id]).map((h) => ({ id: h.id, kind: d.seeds[h.id], text: h.text }));
    let notes = pick(found.hits); let dropped = found.hits.length - notes.length + (found.setAside ?? 0); let failed = found.failed; let twice = false;
    let a = answerLive(said, first, notes);
    if (a.conclusion === 'no_basis' && await d.meter.secondLook()) {
      const more = await d.meko.search({ conversation, agent: AGENT, query: LOOKUP, limit: 20 }); twice = true; failed = more.failed;
      notes = [...notes, ...pick(more.hits).filter((n) => !notes.some((x) => x.id === n.id))]; a = answerLive(said, first, notes);
    }
    // A search that failed is not "no recall found". Say the desk is resting instead.
    if (a.conclusion === 'no_basis' && failed.length) throw new Error(`Search failed: ${failed.join(', ')}`);
    const received = notes.map((n, i) => ({ s: `S${i + 1}`, id: n.id, kind: n.kind, shown: true, applied: n.id === a.applied }));
    const receipt = { live: true, story_day: day, label: { model, week }, reading: first, second_reading: second, conclusion: a.conclusion, per_unit: a.per_unit, rule: a.rule, received, set_aside: dropped, looked_twice: twice };
    saving = true;
    const message = await d.meko.addTurn({ conversation, agent: AGENT, input: said, output: a.reply, reasoning: `${a.applied ? `Used ${a.applied}. ` : 'Used no memory. '}Conclusion by rule: ${a.conclusion}.`, plan: ['context_search', 'read the customer twice', 'apply the recall rule', 'reply'], meta: { receipt }, seed: session });
    const tokens = (async () => { for (const s of spent) await d.meko.trackTokens?.({ conversation, agent: AGENT, model: d.llm.name, ...s }); })().catch(() => {});
    d.later ? d.later(tokens) : await tokens;
    return reply(200, { live: true, day, said, reply: a.reply, reading: first, second_reading: second, conclusion: a.conclusion, notes: received.map((r) => ({ ...r, text: notes.find((n) => n.id === r.id)!.text })), set_aside: dropped, conversation, message, key: mac(d.secret, conversation), model: d.llm.name, left: turn.left }, origin);
  } catch (e) {
    if (!saving) await d.meter.giveBack(visitor);
    console.log('live desk:', String((e as Error).message).slice(0, 200));
    return reply(503, { resting: true, why: 'error' }, origin);
  }
}

/** Finding "you": the receipt is read back from Meko, not from the browser. Only the key given with the answer opens it. */
async function find(b: any, d: Desk, visitor: string, origin: string) {
  const conversation = String(b?.conversation ?? ''), key = String(b?.key ?? '');
  if (!/^[a-f0-9-]{16,64}$/.test(conversation) || !same(key, mac(d.secret, conversation))) return reply(403, { error: 'Not your conversation' }, origin);
  if (!await d.meter.mayRead(visitor)) return reply(429, { resting: true, why: 'you' }, origin);
  try {
    // A turn can take a few seconds to become readable.
    for (let i = 0; i < 4; i++) {
      const t = (await d.meko.getConversation(conversation, AGENT)).find((x) => x.meta?.receipt?.live);
      if (t) { const log = await d.meko.trace(conversation).catch(() => []); return reply(200, { message: t.id, said: t.input, reply: t.output, receipt: t.meta.receipt, trace: log.map(({ tool, ok, memories, knowledge, steps }) => ({ tool, ok, memories, knowledge, steps })) }, origin); }
      await new Promise((r) => setTimeout(r, 1200));
    }
    return reply(404, { error: 'Not readable yet' }, origin);
  } catch { return reply(503, { resting: true, why: 'error' }, origin); }
}

export type AiRun = (model: string, input: object) => Promise<any>;
/** Workers AI behind the same small interface as every other model. `spend` hears what each call cost, in neurons. */
export class WorkersAi implements Llm {
  name: string; usage = { calls: 0, cached: 0, inputTokens: 0, outputTokens: 0 }; private run: AiRun; private spend: (neurons: number) => Promise<unknown>; private price: [number, number];
  constructor(name: string, price: [number, number], run: AiRun, spend: (neurons: number) => Promise<unknown>) { this.name = name; this.price = price; this.run = run; this.spend = spend; }
  async ask(a: Ask) {
    const r = await this.run(this.name, { messages: [{ role: 'system', content: a.system }, { role: 'user', content: a.user }], temperature: 0, max_tokens: a.maxTokens ?? 200, ...(a.schema ? { response_format: { type: 'json_schema', json_schema: a.schema } } : {}) });
    const i = r.usage?.prompt_tokens ?? 600, o = r.usage?.completion_tokens ?? 120;
    this.usage.calls++; this.usage.inputTokens += i; this.usage.outputTokens += o; a.onUsage?.(i, o);
    await this.spend((i * this.price[0] + o * this.price[1]) / 1e6);
    return typeof r.response === 'string' ? r.response : JSON.stringify(r.response);
  }
}
