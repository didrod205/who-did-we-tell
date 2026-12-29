// The live desk on Cloudflare Workers. The key to Meko stays here as a secret and never reaches the browser.
import { DurableObject } from 'cloudflare:workers';
import { Meko } from '../src/meko.ts';
import { Counter } from './limits.ts';
import { Client } from 'pg';
import { handle, sweep, WorkersAi, type Desk } from './desk.ts';
import { asVisitor, type DeskDb } from '../src/desk-db.ts';
import { PinnedSocket } from './pgsocket.ts';

export class Meter extends DurableObject {
  c = new Counter((this as any).ctx.storage);
  take(v: string, free?: boolean) { return this.c.take(v, free); }
  giveBack(v: string, free?: boolean) { return this.c.giveBack(v, free); }
  spend(n: number) { return this.c.spend(n); }
  secondLook() { return this.c.secondLook(); }
  mayRead(v: string) { return this.c.mayRead(v); }
  counts() { return this.c.counts(); }
  ready(v: string) { return this.c.ready(v); }
  ownTake(v: string, n: number) { return this.c.ownTake(v, n); }
  spendOwn(n: number) { return this.c.spendOwn(n); }
}
/** One connection for each piece of work. The login can only read and write the desk's five tables. */
const deskDb = (url: string, ca: string): DeskDb => ({ label: 'YugabyteDB AMP, serverless Postgres', async as(mark, work) {
  const u = new URL(url); const make = () => new Client({ host: u.hostname, port: Number(u.port), user: u.username, password: decodeURIComponent(u.password), database: u.pathname.slice(1), stream: () => new PinnedSocket(ca) as any, connectionTimeoutMillis: 5_000, query_timeout: 15_000 });
  // Connections from Workers once timed out for about 40 seconds. Only the connection is tried again, never the work.
  let c = make(); for (let n = 1; ; n++) { c.on('error', () => {}); try { await c.connect(); break; } catch (e) { c.end().catch(() => {}); if (n === 3) throw e; c = make(); } }
  try { return await asVisitor(c, mark, work); } finally { await c.end().catch(() => {}); }
} });
function desk(env: any, ctx: any): Desk {
  const meter = env.METER.get(env.METER.idFromName('desk'));
  const meko = new Meko('https://mcp.mekodata.ai/mcp', env.MEKO_TOKEN); meko.datapack = env.DATAPACK;
  // Neurons per million tokens, in and out, from Cloudflare's price list (29 December 2026).
  const model = (spend: (n: number) => Promise<unknown>) => new WorkersAi('@cf/meta/llama-3.3-70b-instruct-fp8-fast', [26668, 204805], (m, i) => env.AI.run(m, i), spend); const llm = model((n) => meter.spend(n)), own = model((n) => meter.spendOwn(n));
  return { meko, llm, own, meter, secret: env.DESK_SECRET, origins: env.ORIGINS.split(','), seeds: JSON.parse(env.SEEDS), prompt: env.TEST_PROMPT || undefined, db: env.DATABASE_URL ? deskDb(env.DATABASE_URL, env.DATABASE_CA) : undefined, later: (p) => ctx.waitUntil(p) };
}
export default {
  fetch: (req: Request, env: any, ctx: any) => handle(req, desk(env, ctx)),
  async scheduled(_: any, env: any, ctx: any) { console.log('sweep', JSON.stringify(await sweep(desk(env, ctx)))); },
};
