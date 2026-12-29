import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { NeedsApproval, type Engine } from './engine.ts';
import { REAL_AND_MADE_UP } from './notices.ts';
const TYPES: Record<string, string> = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', woff2: 'font/woff2' };
/** GET works the same live and from a saved run. Only a live server changes anything. */
export function serve(o: { port: number; engine?: Engine; saved?: any; host?: string }) {
  const mode = o.saved ? { mode: 'saved', label: 'Saved run', recorded_at: o.saved.recorded_at, model: o.saved.model, meko: o.saved.meko, database: o.saved.database, made_up: o.saved.made_up } : { mode: 'live', label: 'Live', model: o.engine!.llm.name, database: o.engine!.db.label, made_up: REAL_AND_MADE_UP };
  const server = createServer(async (req, res) => {
    const send = (code: number, body: unknown, type = 'application/json') => { res.writeHead(code, { 'content-type': `${type}; charset=utf-8`, 'cache-control': 'no-store' }); res.end(type === 'application/json' ? JSON.stringify(body) : String(body)); };
    try {
      const url = new URL(req.url!, 'http://x'); const p = url.pathname.split('/').filter(Boolean).slice(1).map(decodeURIComponent);
      if (!url.pathname.startsWith('/api/')) {
        // The screen in docs/ shows the saved run, so it is only served with one.
        const file = url.pathname === '/' ? 'index.html' : url.pathname.slice(1); const type = TYPES[file.split('.').pop()!];
        const body = o.saved && type && /^[\w/-]+\.\w+$/.test(file) ? await readFile(new URL(`../docs/${file}`, import.meta.url)).catch(() => null) : null;
        if (!body) return send(404, { error: 'Not found' });
        res.writeHead(200, { 'content-type': `${type}; charset=utf-8`, 'cache-control': 'no-store' }); return res.end(body);
      }
      const e = o.engine, s = o.saved;
      if (req.method === 'GET') {
        if (p[0] === 'mode') return send(200, mode);
        if (p[0] === 'state') { const stage = url.searchParams.get('stage') ?? 'replaced'; if (s && !s.stages[stage]) return send(404, { error: 'No such stage', stages: Object.keys(s.stages) }); return send(200, { ...mode, stage: s ? stage : 'now', ...(s ? s.stages[stage] : await e!.state()) }); }
        if (p[0] === 'answers' && p[2] === 'story') { const st = s ? s.stories[p[1]] : await e!.story(p[1]); return st ? send(200, { ...mode, ...st }) : send(404, { error: 'No such answer' }); }
        if (p[0] === 'answers' && p[2] === 'trace') { const [a] = s ? [1] : await e!.db.q('select conversation from answer where id=$1', [p[1]]); const t = s ? s.traces[p[1]] : a && await e!.meko.trace(a.conversation); return t ? send(200, t) : send(404, { error: 'No such answer' }); }
        if (p[0] === 'changes' && p[2] === 'report') return send(200, s ? s.report : await e!.report(p[1]), 'text/markdown');
        if (p[0] === 'run' && s) return send(200, { ...mode, restart: s.restart, replaced: s.replaced, after: s.after, usage: s.usage, leads: s.leads ?? null, meko_extras: s.meko_extras ?? null, against_key: s.against_key ?? null, next: s.next ?? null, learning: s.learning ?? null });
        return send(404, { error: 'Not found' });
      }
      if (req.method !== 'POST') return send(405, { error: 'Use GET or POST' });
      if (s) return send(409, { error: 'This is a saved run, so nothing can be changed. Start the app with a Meko token to run it live.' });
      let raw = ''; for await (const c of req) { raw += c; if (raw.length > 20_000) return send(413, { error: 'Too long' }); }
      const b = raw ? JSON.parse(raw) : {};
      if (p[0] === 'ask') return send(200, await e!.answer(b));
      if (p[0] === 'changes' && !p[1]) return send(200, await e!.proposeChange(b));
      if (p[0] === 'changes' && p[2] === 'confirm') return send(200, (await e!.confirmChange(p[1], b.who), { ok: true }));
      if (p[0] === 'changes' && p[2] === 'recheck') return send(200, await e!.recheck(p[1]));
      if (p[0] === 'changes' && p[2] === 'replace') return send(200, await e!.replaceFact(p[1], b.who));
      if (p[0] === 'changes' && p[2] === 'drafts') return send(200, (await e!.reviewDraft(p[1], p[3], b.who, b.decision, b.text), { ok: true }));
      return send(404, { error: 'Not found' });
    } catch (x: any) { send(x instanceof NeedsApproval ? 403 : 400, { error: x.message }); }
  });
  server.listen(o.port, o.host ?? '127.0.0.1', () => console.error(`${mode.label}: http://127.0.0.1:${o.port}${o.saved ? '/' : '/api/mode'}`));
  return server;
}
