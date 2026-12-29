// The only file that talks to Meko. Local or Cloud: set MEKO_URL and MEKO_TOKEN, nothing else changes.
import { createHash } from 'node:crypto';

export type Hit = { id: string; kind: 'memory' | 'collective' | 'document'; text: string; agent: string | null };
export interface ContextLayer {
  readonly label: string;
  openDatapack(name: string): Promise<string>;
  conversation(agent: string, session: string, title: string, meta?: object): Promise<string>;
  addTurn(a: { conversation: string; agent: string; input: string; output: string; reasoning?: string; plan?: string[]; meta?: object; seed: string }): Promise<string>;
  getConversation(conversation: string, agent: string): Promise<Turn[]>;
  trace(conversation: string): Promise<Call[]>;
  addMemory(a: { conversation: string; agent: string; text: string; meta?: object }): Promise<string>;
  promote(conversation: string, agent: string, ids: string[]): Promise<void>;
  /** Take a memory out of every search. 'manual' means this server only allows it from its own web page. */
  retire(a: { conversation: string; agent: string; id: string; promoted: boolean }): Promise<'done' | 'manual'>;
  retireDocument(conversation: string, id: string): Promise<void>;
  listMemories(conversation: string, agent: string): Promise<{ id: string; text: string; agent: string | null }[]>;
  search(a: { conversation: string; agent: string; query: string; limit?: number }): Promise<{ hits: Hit[]; failed: string[]; pastConversations: number; setAside?: number }>;
  /** Meko's own filter: only memories written in this conversation. */
  searchWithin(a: { conversation: string; agent: string; query: string }): Promise<{ id: string; text: string; agent: string | null }[]>;
  uploadDocument(a: { conversation: string; filename: string; text: string }): Promise<string>;
  putArtifact(a: { conversation: string; agent: string; filename: string; text: string; type?: string }): Promise<string>;
  getArtifact(conversation: string, hash: string): Promise<string>;
  /** Self-learning: run one saved search again. Only servers that have the tool. */
  replaySearch?(conversation: string, a: { log: string } | { prompt: string }): Promise<{ prompt: string | null; added: boolean | null }>;
  /** Put what a model call cost on the conversation's trace. Only servers that have the tool. */
  trackTokens?(a: { conversation: string; agent: string; name: string; model: string; input: number; output: number }): Promise<void>;
}
export type Turn = { id: string; input: string; output: string; reasoning: string | null; plan: string[]; meta: any; at: string };
export type Call = { tool: string; agent: string; ok: boolean; memories: number; knowledge: number; steps: string[]; at: string };

export const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const UA = 'who-did-we-tell/0.1';
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export class Meko implements ContextLayer {
  private n = 0;
  private session: string | null = null;
  private ready: Promise<void> | null = null;
  private setup = '';
  /** How often each Meko tool was called. The Free plan has a limit for the life of the account. */
  used: Record<string, number> = {};
  datapack = '';
  base: string;
  /** Meko Cloud serves its REST API from another host than its MCP server. */
  api: string;
  private token: string;
  constructor(url = process.env.MEKO_URL ?? 'http://127.0.0.1:7777/mcp', token = process.env.MEKO_TOKEN ?? '') {
    if (!token) throw new Error('MEKO_TOKEN is not set. Locally: `meko token`. On Cloud: Settings > API Keys.');
    this.base = url.replace(/\/mcp\/?$/, '');
    this.api = process.env.MEKO_API ?? (this.base.includes('//mcp.mekodata.ai') ? 'https://api.mekodata.ai' : this.base);
    this.token = token;
  }
  get label() { return /127\.0\.0\.1|localhost/.test(this.base) ? 'Meko open source, on this computer' : 'Meko Cloud'; }

  private async rpc(method: string, params: object, notify = false): Promise<any> {
    const res = await fetch(`${this.base}/mcp`, {
      method: 'POST',
      headers: { authorization: `Bearer ${this.token}`, 'user-agent': UA, 'content-type': 'application/json', accept: 'application/json, text/event-stream', ...(this.session ? { 'mcp-session-id': this.session } : {}) },
      body: JSON.stringify({ jsonrpc: '2.0', ...(notify ? {} : { id: ++this.n }), method, params }),
      signal: AbortSignal.timeout(60_000),
    });
    this.session = res.headers.get('mcp-session-id') ?? this.session;
    const raw = await res.text();
    if (!res.ok) throw new Error(`Meko ${method}: HTTP ${res.status}`);
    if (notify || !raw) return null;
    const body = JSON.parse(raw.trimStart().startsWith('{') ? raw : raw.split('\n').filter((l) => l.startsWith('data:')).at(-1)!.slice(5));
    if (body.error) throw new Error(`Meko ${method}: ${body.error.message}`);
    return body.result;
  }
  private init() {
    return (this.ready ??= (async () => {
      await this.rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'who-did-we-tell', version: '0.1.0' } });
      await this.rpc('notifications/initialized', {}, true);
    })());
  }
  private async tool(name: string, args: Record<string, unknown>): Promise<any> {
    await this.init();
    const clean = Object.fromEntries(Object.entries({ datapack_id: this.datapack || undefined, ...args }).filter(([, v]) => v !== undefined));
    this.used[name] = (this.used[name] ?? 0) + 1;
    const r = await this.rpc('tools/call', { name, arguments: clean });
    const text = r.content?.[0]?.text ?? '{}';
    let out: any;
    try { out = JSON.parse(text); } catch { out = { text }; }
    if (r.isError || out.error) throw new Error(`Meko ${name}: ${out.error ?? ''} ${out.detail ?? out.text ?? ''}`.trim());
    return out;
  }
  private async rest(method: string, path: string): Promise<any | null> {
    const r = await fetch(`${this.api}/api/v1${path}`, { method, headers: { authorization: `Bearer ${this.token}`, 'user-agent': UA }, signal: AbortSignal.timeout(30_000) });
    return r.ok ? (await r.json()).data : null;
  }

  async openDatapack(name: string) {
    this.setup = (await this.tool('conversation_create', { agent_id: 'setup', session_id: 'wdwt-setup' })).id;
    const found = (await this.tool('datapack_search', { name, conversation_id: this.setup })).datapacks?.[0];
    this.datapack = found?.id ?? found?.datapack_id ?? (await this.tool('datapack_create', { name, conversation_id: this.setup })).datapack_id;
    return this.datapack;
  }
  async conversation(agent: string, session: string, title: string, meta?: object) {
    return (await this.tool('conversation_create', { agent_id: agent, session_id: `${this.datapack}:${session}`, title, metadata: meta && JSON.stringify(meta) })).id;
  }
  async addTurn(a: Parameters<ContextLayer['addTurn']>[0]) {
    return (await this.tool('conversation_add_message', { conversation_id: a.conversation, agent_id: a.agent, input: a.input, output: a.output, reasoning: a.reasoning, plan: a.plan, metadata: a.meta && JSON.stringify(a.meta), seed: a.seed })).message_id;
  }
  async getConversation(conversation: string, agent: string) {
    const out: Turn[] = [];
    for (let offset = 0; ; offset += 100) {
      const r = await this.tool('conversation_get', { conversation_id: conversation, agent_id: agent, include_messages: true, limit: 100, offset });
      for (const m of r.messages ?? []) out.push({ id: m.message_id, input: m.input, output: m.output, reasoning: m.reasoning ?? null, plan: m.plan ?? [], meta: typeof m.metadata === 'string' ? JSON.parse(m.metadata) : m.metadata, at: m.created_at });
      if ((r.messages ?? []).length < 100) return out;
    }
  }
  /** Meko's own log of what each agent called. It is written by the server, not by our agents. */
  async trace(conversation: string) {
    const d = await this.rest('GET', `/datapacks/${this.datapack}/conversations/${conversation}`);
    // Cloud lists the search steps of each saved turn. The open source server lists the calls themselves.
    return (d?.conversation?.thread ?? []).flatMap((t: any) => t.processing_steps ? [{ tool: 'context_search', agent: t.agent_id ?? d.conversation.agent_id, ok: t.processing_steps.every((s: any) => s.status === 'ok'), memories: t.memory_hits?.length ?? 0, knowledge: t.kb_hits?.length ?? 0, steps: t.processing_steps.map((s: any) => s.name), at: t.started_at }] : (t.calls ?? []).map((c: any) => ({ tool: c.tool, agent: c.agent_id, ok: c.ok, memories: c.memory_n, knowledge: c.kb_n, steps: (c.steps ?? []).map((s: any) => s.step), at: c.at })));
  }
  async addMemory(a: Parameters<ContextLayer['addMemory']>[0]) {
    return (await this.tool('memory_add', { conversation_id: a.conversation, agent_id: a.agent, text: a.text, metadata: a.meta && JSON.stringify(a.meta) })).results[0].id;
  }
  async promote(conversation: string, agent: string, ids: string[]) {
    const r = await this.tool('memory_promote', { conversation_id: conversation, agent_id: agent, memory_ids: ids });
    if (r.not_found_ids?.length) throw new Error(`Meko could not promote ${r.not_found_ids.join(', ')}`);
  }
  async retire(a: Parameters<ContextLayer['retire']>[0]) {
    if (!a.promoted) { await this.tool('memory_delete_by_id', { memory_id: a.id, conversation_id: a.conversation, agent_id: a.agent }); return 'done' as const; }
    // The documented way on Cloud is the Delete button on Collective Memory. The open source server also serves it over REST.
    return (await this.rest('DELETE', `/promoted-memories/${a.id}?datapack_id=${this.datapack}`))?.deleted ? 'done' as const : 'manual' as const;
  }
  async retireDocument(conversation: string, id: string) { await this.tool('knowledgebase_delete_document', { document_id: id, conversation_id: conversation }); }
  async listMemories(conversation: string, agent: string) {
    const out = new Map<string, { id: string; text: string; agent: string | null }>();
    for (const promoted of [false, true]) {
      // Cloud answers one page at a time, 20 by default. Reading only the first page would miss copies.
      for (let page = 1, pages = 1; page <= pages; page++) {
        const r = await this.tool('memory_get_all', { conversation_id: conversation, agent_id: agent, promoted, ...(this.api === this.base ? {} : { page, page_size: 100 }) });
        for (const m of r.results ?? r.memories ?? r.promoted_memories ?? []) out.set(m.id, { id: m.id, text: m.memory ?? m.data ?? m.text, agent: m.agent_id ?? null });
        pages = r.total_pages ?? r.pagination?.total_pages ?? 1;
      }
    }
    return [...out.values()];
  }
  async search(a: { conversation: string; agent: string; query: string; limit?: number }) {
    const cloud = this.api !== this.base; const keep = a.limit ?? 6;
    // Cloud also saves notes of its own from what customers write. They can fill the first results, so ask for more and drop them below.
    const ask = this.tool('context_search', { conversation_id: a.conversation, agent_id: a.agent, query: a.query, limit: cloud ? 100 : keep });
    // On Cloud a promoted memory came back from knowledgebase_search but not from context_search, so ask both.
    const shared = cloud ? this.tool('knowledgebase_search', { conversation_id: a.conversation, agent_id: a.agent, query: a.query, limit: keep }).then((x) => x.results as any[], () => null) : Promise.resolve([]);
    const [r, more] = await Promise.all([ask, shared]);
    const b = r.results ?? {};
    const failed = Object.entries(r.sources ?? r.source_status ?? {}).filter(([, v]: any) => /error|fail/i.test(JSON.stringify(v))).map(([k]) => k);
    for (const k of ['memory', 'knowledge_base']) if (!Array.isArray(b[k])) failed.push(k);
    if (!more) failed.push('shared_memory');
    const kb: Hit[] = [...(Array.isArray(b.knowledge_base) ? b.knowledge_base : []), ...(more ?? []).filter((h) => !(b.knowledge_base ?? []).some?.((x: any) => x.id === h.id))].map((h: any) => ({
      id: h.metadata_filters?.memory_id ?? h.document_id ?? h.id, kind: h.metadata_filters?.memory_id ? 'collective' : 'document', text: h.chunk_text, agent: h.metadata_filters?.agent_id ?? null }));
    // One customer's words must not reach another customer's answer.
    const found = Array.isArray(b.memory) ? b.memory : []; const ours = found.filter((h: any) => h.attributed_to !== 'user');
    const mem: Hit[] = ours.slice(0, keep).map((h: any) => ({ id: h.id, kind: 'memory', text: h.memory, agent: h.agent_id ?? null }));
    const hits: Hit[] = [];
    // A long document comes back as several passages. Keep one entry per document.
    const add = (h?: Hit) => { const same = h && hits.find((x) => x.id === h.id); if (same) same.text += `\n${h.text}`; else if (h) hits.push(h); };
    for (let i = 0; i < Math.max(kb.length, mem.length); i++) { add(kb[i]); add(mem[i]); }
    return { hits, failed, pastConversations: b.conversation?.hits?.length ?? 0, setAside: found.length - ours.length };
  }
  /** Only memories saved in this one conversation: run_id limits the search, conversation_id does not. */
  async searchWithin(a: { conversation: string; agent: string; query: string }) {
    const r = await this.tool('memory_search', { conversation_id: a.conversation, agent_id: a.agent, query: a.query, run_id: a.conversation, limit: 20 });
    return (r.results ?? []).map((m: any) => ({ id: m.id as string, text: m.memory as string, agent: (m.agent_id ?? null) as string | null }));
  }
  async uploadDocument(a: { conversation: string; filename: string; text: string }) {
    const bytes = Buffer.from(a.text);
    const u = await this.tool('knowledgebase_upload_document', { conversation_id: a.conversation, filename: a.filename, size: bytes.length, content_hash: sha(a.text), content_head_base64: bytes.subarray(0, 3072).toString('base64') });
    if (u.already_uploaded) return u.key ?? 'already_uploaded';
    const form = new FormData();
    for (const [k, v] of Object.entries(u.fields)) form.append(k, v as string);
    form.append('file', new Blob([bytes], { type: 'text/markdown' }), a.filename);
    const put = await fetch(u.url, { method: 'POST', body: form });
    if (!put.ok) throw new Error(`Upload of ${a.filename}: HTTP ${put.status}`);
    for (let i = 0; i < 180; i++) {
      const s = await this.tool('knowledgebase_document_status', { conversation_id: a.conversation, document_key: u.key }).catch((x: Error) => { if (/NOT_FOUND/.test(x.message)) return { state: 'pending' }; throw x; }); // right after an upload the key is not known yet
      if (s.state === 'completed') return u.key;
      if (['failed', 'abandoned', 'oversized'].includes(s.state)) throw new Error(`Indexing ${a.filename}: ${s.state}`);
      await wait(1000);
    }
    throw new Error(`Indexing ${a.filename} did not finish in three minutes`);
  }
  async putArtifact(a: { conversation: string; agent: string; filename: string; text: string; type?: string }) {
    return (await this.tool('artifact_put', { conversation_id: a.conversation, agent_id: a.agent, filename: a.filename, content_type: a.type ?? 'text/markdown', content_base64: Buffer.from(a.text).toString('base64') })).content_hash;
  }
  private tools: Promise<Set<string>> | null = null;
  has(name: string) { return (this.tools ??= this.init().then(() => this.rpc('tools/list', {})).then((r) => new Set<string>(r.tools.map((t: any) => t.name)))).then((s) => s.has(name)); }
  async trackTokens(a: Parameters<NonNullable<ContextLayer['trackTokens']>>[0]) {
    if (!await this.has('track_token_usage')) return;
    await this.tool('track_token_usage', { conversation_id: a.conversation, name: a.name, model: a.model, input_tokens: a.input, output_tokens: a.output, total_tokens: a.input + a.output });
  }
  /** Private memories Meko suggests a person should look at for sharing. Cloud only. */
  async learnings(): Promise<{ id: string; text: string }[] | null> {
    const d = await this.rest('GET', `/memories?datapack_id=${this.datapack}&scope=learnings`);
    return d && (d.memories ?? d.learnings ?? d.results ?? []).map((m: any) => ({ id: m.id, text: m.memory ?? m.data ?? m.text }));
  }
  /** What Meko's self-learning says this datapack's searches were missing. Cloud only. */
  async searchTodos(conversation: string): Promise<{ id: string; state: string; title: string }[] | null> {
    if (!await this.has('selflearning_status')) return null;
    return ((await this.tool('selflearning_status', { conversation_id: conversation })).todos ?? []).map((t: any) => ({ id: t.id, state: t.state, title: t.title }));
  }
  /** The searches Meko's self-learning flagged as short of context. Cloud only. */
  async flaggedSearches(conversation: string): Promise<{ log: string; query: string }[] | null> {
    if (!await this.has('selflearning_shortfalls')) return null;
    const out: { log: string; query: string }[] = [];
    for (let page = 1; page <= 10; page++) {
      const r = await this.tool('selflearning_shortfalls', { todo_id: 'add_context', page, conversation_id: conversation });
      for (const s of r.searches ?? []) out.push({ log: s.log_id, query: s.query });
      if (!r.has_more) break;
    }
    return out;
  }
  /** Run one search again after something was added: `log` saves it as a test prompt first, `prompt` is one already saved. Meko counts it as a search. */
  async replaySearch(conversation: string, a: { log: string } | { prompt: string }): Promise<{ prompt: string | null; added: boolean | null }> {
    const r = await this.tool('selflearning_verify', { ...('log' in a ? { log_id: a.log } : { test_prompt_id: a.prompt }), conversation_id: conversation });
    return { prompt: r.test_prompt_id ?? r.test_prompt?.id ?? ('prompt' in a ? a.prompt : null), added: r.nothing_added_since_last_run === undefined ? null : !r.nothing_added_since_last_run };
  }
  /** Finds one search in Meko's own log by its words. Cloud only. */
  async loggedSearch(conversation: string, query: string): Promise<string | null> {
    if (!await this.has('selflearning_query_log')) return null;
    for (let page = 1; page <= 5; page++) { const r = await this.tool('selflearning_query_log', { band: 'all', page, conversation_id: conversation }); const hit = (r.rows ?? []).find((s: any) => s.query === query); if (hit) return hit.id; if (!r.has_more) break; }
    return null;
  }
  async getArtifact(conversation: string, hash: string) {
    return Buffer.from((await this.tool('artifact_get', { conversation_id: conversation, content_hash: hash })).content_base64, 'base64').toString();
  }
}
