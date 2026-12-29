// The live desk on Cloudflare Workers. The key to Meko stays here as a secret and never reaches the browser.
import { DurableObject } from 'cloudflare:workers';
import { Meko } from '../src/meko.ts';
import { Counter } from './limits.ts';
import { handle, WorkersAi } from './desk.ts';

export class Meter extends DurableObject {
  c = new Counter((this as any).ctx.storage);
  take(v: string, free?: boolean) { return this.c.take(v, free); }
  giveBack(v: string) { return this.c.giveBack(v); }
  spend(n: number) { return this.c.spend(n); }
  secondLook() { return this.c.secondLook(); }
  mayRead(v: string) { return this.c.mayRead(v); }
  counts() { return this.c.counts(); }
}
export default {
  async fetch(req: Request, env: any, ctx: any) {
    const meter = env.METER.get(env.METER.idFromName('desk'));
    const meko = new Meko('https://mcp.mekodata.ai/mcp', env.MEKO_TOKEN); meko.datapack = env.DATAPACK;
    // Neurons per million tokens, in and out, from Cloudflare's price list (29 December 2026).
    const llm = new WorkersAi('@cf/meta/llama-3.3-70b-instruct-fp8-fast', [26668, 204805], (m, i) => env.AI.run(m, i), (n) => meter.spend(n));
    return handle(req, { meko, llm, meter, secret: env.DESK_SECRET, origins: env.ORIGINS.split(','), seeds: JSON.parse(env.SEEDS), later: (p) => ctx.waitUntil(p) });
  },
};
