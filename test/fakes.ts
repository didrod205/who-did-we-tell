import type { ContextLayer, Hit, Turn } from '../src/meko.ts';
import { sha } from '../src/meko.ts';
import type { Llm } from '../src/llm.ts';
import { findCodes } from '../src/rule.ts';
/** In-memory stand-in with Meko's rules that matter here: only the writer can delete, promotion moves a memory, a repeated seed is stored once. */
export class FakeMeko implements ContextLayer {
  label = 'fake'; mem = new Map<string, { text: string; agent: string; promoted: boolean }>(); turns = new Map<string, Turn[]>(); art = new Map<string, string>(); n = 0; canRetireShared = true;
  async openDatapack() { return 'd'; }
  async conversation(_: string, session: string) { if (!this.turns.has(session)) this.turns.set(session, []); return session; }
  async addTurn(a: any) { const t = this.turns.get(a.conversation)!; const id = `m:${a.seed}`; if (!t.some((x) => x.id === id)) t.push({ id, input: a.input, output: a.output, reasoning: a.reasoning ?? null, plan: a.plan ?? [], meta: JSON.parse(JSON.stringify(a.meta ?? null)), at: '' }); return id; }
  async getConversation(c: string) { return this.turns.get(c) ?? []; }
  async trace() { return []; }
  async addMemory(a: any) { const id = `mem${++this.n}`; this.mem.set(id, { text: a.text, agent: a.agent, promoted: false }); return id; }
  async promote(_: string, __: string, ids: string[]) { for (const i of ids) this.mem.get(i)!.promoted = true; }
  async retire(a: any) { const m = this.mem.get(a.id); if (!m || (!a.promoted && m.agent !== a.agent)) throw new Error('not_found'); if (a.promoted && !this.canRetireShared) return 'manual' as const; this.mem.delete(a.id); return 'done' as const; }
  async listMemories() { return [...this.mem].map(([id, m]) => ({ id, text: m.text, agent: m.agent })); }
  async search() { return { hits: [...this.mem].map(([id, m]): Hit => ({ id, kind: m.promoted ? 'collective' : 'memory', text: m.text, agent: m.agent })), failed: [] as string[], pastConversations: 0 }; }
  async searchWithin(_a: { conversation: string }) { return (await this.listMemories()) as { id: string; text: string; agent: string | null }[]; }
  async retireDocument(_: string, id: string) { this.mem.delete(id); }
  async uploadDocument() { return 'k'; }
  async putArtifact(a: any) { const h = sha(a.text); this.art.set(h, a.text); return h; }
  async getArtifact(_: string, h: string) { return this.art.get(h)!; }
}
/** A reader that reads perfectly, unless told to fail on some text. */
export class FakeLlm implements Llm {
  name = 'fake'; usage = { calls: 0, cached: 0, inputTokens: 0, outputTokens: 0 }; failOn: RegExp | null = null; second: ((t: string) => object) | null = null;
  async ask(a: any) {
    this.usage.calls++;
    if (!a.schema) return 'A colleague will follow up.';
    const audit = a.system.startsWith('You audit'); const t = a.user.replace(/^Customer:\n/, '');
    if (audit && this.failOn?.test(t)) throw new Error('model down');
    if (audit && this.second) return JSON.stringify(this.second(t));
    const msg = t.replace(/^Message:\n/, '').split('\n\nSerial codes')[0]; const n = findCodes(msg).length;
    return JSON.stringify({ wants: '', asks_if_dishwasher_is_safe: /safe|recall list|in the recall|recalled|dangerous|overnight|keep (?:using|running)|stop using|worry|all right to|am I good|bad cord|problem with|run (?:it|my|the)\b.*(?:tonight|sleep)|affected|do I need to do anything|catch(?:ing)? fire/i.test(msg), ...Object.fromEntries(Array.from({ length: n }, (_, i) => [`whose_${i + 1}`, 'customer'])) });
  }
}
