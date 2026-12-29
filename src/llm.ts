// Any OpenAI-compatible endpoint. Replies are kept on disk by prompt, so a run can be repeated without calling the model again.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
/** `asked` counts every question put to the model, saved replies included, with the tokens the reply cost when it was first made. */
export type Usage = { calls: number; cached: number; inputTokens: number; outputTokens: number; asked?: { calls: number; input: number; output: number } };
export interface Llm { name: string; usage: Usage; ask(a: Ask): Promise<string> }
/** onUsage hears about real calls only. A reply read back from disk cost nothing this time. */
export type Ask = { system: string; user: string; schema?: object; maxTokens?: number; onUsage?: (input: number, output: number) => void };

export class ChatModel implements Llm {
  usage: Usage = { calls: 0, cached: 0, inputTokens: 0, outputTokens: 0, asked: { calls: 0, input: 0, output: 0 } };
  private note(u: any) { const a = this.usage.asked!; a.calls++; a.input += u?.prompt_tokens ?? 0; a.output += u?.completion_tokens ?? 0; }
  name: string; private url: string; private key: string; private dir: string;
  constructor(o: { url?: string; name?: string; key?: string; cache?: string } = {}) {
    this.url = o.url ?? process.env.MODEL_URL ?? 'http://127.0.0.1:8080/v1';
    this.name = o.name ?? process.env.MODEL_NAME ?? 'local';
    this.key = o.key ?? process.env.MODEL_KEY ?? '';
    this.dir = o.cache ?? process.env.MODEL_CACHE ?? '.cache/model';
    mkdirSync(this.dir, { recursive: true });
  }
  async ask(a: Ask) {
    const body = {
      model: this.name, temperature: 0, max_tokens: a.maxTokens ?? 200,
      messages: [{ role: 'system', content: a.system }, { role: 'user', content: a.user }],
      ...(a.schema ? { response_format: { type: 'json_schema', json_schema: { name: 'out', strict: true, schema: a.schema } } } : {}),
      ...(process.env.MODEL_NO_THINK === '0' ? {} : { chat_template_kwargs: { enable_thinking: false } }),
    };
    const file = `${this.dir}/${createHash('sha256').update(JSON.stringify(body)).digest('hex').slice(0, 32)}.json`;
    if (existsSync(file)) { this.usage.cached++; const old = JSON.parse(readFileSync(file, 'utf8')); this.note(old.usage); return old.text as string; }
    const r = await fetch(`${this.url}/chat/completions`, { method: 'POST', headers: { 'content-type': 'application/json', ...(this.key ? { authorization: `Bearer ${this.key}` } : {}) }, body: JSON.stringify(body), signal: AbortSignal.timeout(180_000) });
    if (!r.ok) throw new Error(`Model: HTTP ${r.status}`);
    const j: any = await r.json();
    const text = String(j.choices[0].message.content ?? '').replace(/<think>[\s\S]*?<\/think>/g, '').trim();
    this.note(j.usage); this.usage.calls++; this.usage.inputTokens += j.usage?.prompt_tokens ?? 0; this.usage.outputTokens += j.usage?.completion_tokens ?? 0;
    a.onUsage?.(j.usage?.prompt_tokens ?? 0, j.usage?.completion_tokens ?? 0);
    writeFileSync(file, JSON.stringify({ model: this.name, body, text, usage: j.usage }, null, 1));
    return text;
  }
}
