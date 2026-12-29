// How many visitors the desk takes. Meko's Free plan has 1,000 saved turns for the life of the account, so this is counted here and nowhere else.
// One visitor can use two turns: the question, and the same question at another desk after the change. Both are set aside when the first is asked,
// so nobody who was let in is turned away halfway.
export interface Store { get(k: string): Promise<number | undefined>; put(k: string, v: number): Promise<unknown>; delete(k: string[]): Promise<unknown>; list(o: { prefix: string }): Promise<Map<string, number>> }
export type Limits = { perVisitor: number; perVisitorBefore: number; from: string; to: string; judgingDay: number; judgingPot: number; otherDay: number; otherPot: number; neuronsDay: number; secondLooks: number; readsDay: number; /** "Try it on your own chats" has a share of its own, so it can never close the live desk. */ ownNeuronsDay: number; ownChatsDay: number };
export const TURNS_EACH = 2;
/** Counted in visitors. Nine days in UTC cover 18 to 24 January in every time zone. In that week one address may open three visits a day, because judges can share an office.
 * On 29 December 459 turns were gone before the new saved run (176). 125 visitors in the judging week are 250 turns, 40 outside it are 80. */
export const LIMITS: Limits = { perVisitor: 3, perVisitorBefore: 12, from: '2027-01-17', to: '2027-01-25', judgingDay: 40, judgingPot: 125, otherDay: 24, otherPot: 40, neuronsDay: 5000, secondLooks: 100, readsDay: 120, ownNeuronsDay: 2500, ownChatsDay: 120 };
export type Turn = { ok: true; left: number } | { ok: false; why: 'you' | 'today' | 'total' };

export class Counter {
  s: Store; l: Limits; now: () => Date;
  constructor(s: Store, l: Limits = LIMITS, now = () => new Date()) { this.s = s; this.l = l; this.now = now; }
  private day() { return this.now().toISOString().slice(0, 10); }
  private judging() { const d = this.day(); return d >= this.l.from && d <= this.l.to; }
  private async n(k: string) { return await this.s.get(k) ?? 0; }
  /** `free` is for the owner's own checks: they do not use up the address's visits, but the same day and total limits. */
  async take(visitor: string, free = false): Promise<Turn> {
    const day = this.day(), j = this.judging(); const kv = `ip:${day}:ask:${visitor}`, kd = `visitors:${day}`, kt = j ? 'visitors:judging' : 'visitors:other';
    const [mine, today, pot, neurons] = [await this.n(kv), await this.n(kd), await this.n(kt), await this.n(`ai:${day}`)];
    const each = j ? this.l.perVisitor : this.l.perVisitorBefore; if (!free && mine >= each) return { ok: false, why: 'you' };
    if (pot >= (j ? this.l.judgingPot : this.l.otherPot)) return { ok: false, why: 'total' };
    if (today >= (j ? this.l.judgingDay : this.l.otherDay) || neurons >= this.l.neuronsDay) return { ok: false, why: 'today' };
    if (!free) await this.s.put(kv, mine + 1); await this.s.put(kd, today + 1); await this.s.put(kt, pot + 1);
    if (today === 0) await this.forget(day);
    return { ok: true, left: Math.max(0, each - mine - 1) };
  }
  /** Would the next question be taken? Nothing is counted. The page asks this before it promises a live answer. */
  async ready(visitor: string): Promise<{ open: boolean; why?: string; left?: number }> {
    const day = this.day(), j = this.judging(), each = j ? this.l.perVisitor : this.l.perVisitorBefore, mine = await this.n(`ip:${day}:ask:${visitor}`);
    if (mine >= each) return { open: false, why: 'you' };
    if (await this.n(j ? 'visitors:judging' : 'visitors:other') >= (j ? this.l.judgingPot : this.l.otherPot)) return { open: false, why: 'total' };
    if (await this.n(`visitors:${day}`) >= (j ? this.l.judgingDay : this.l.otherDay) || await this.n(`ai:${day}`) >= this.l.neuronsDay) return { open: false, why: 'today' };
    return { open: true, left: each - mine };
  }
  /** Nothing was saved in Meko, so nothing was used. */
  async giveBack(visitor: string, free = false) { const day = this.day(); for (const k of [...(free ? [] : [`ip:${day}:ask:${visitor}`]), `visitors:${day}`, this.judging() ? 'visitors:judging' : 'visitors:other']) await this.s.put(k, Math.max(0, await this.n(k) - 1)); }
  async spend(neurons: number) { const k = `ai:${this.day()}`; await this.s.put(k, await this.n(k) + neurons); }
  async secondLook() { const n = await this.n('looks'); if (n >= this.l.secondLooks) return false; await this.s.put('looks', n + 1); return true; }
  async mayRead(visitor: string) { const k = `ip:${this.day()}:read:${visitor}`; const n = await this.n(k); if (n >= this.l.readsDay) return false; await this.s.put(k, n + 1); return true; }
  /** May the model read `n` more pasted chats? Counted per chat for the address and in neurons for everyone. What is in them is not known here. */
  async ownTake(visitor: string, n: number): Promise<{ ok: true } | { ok: false; why: 'you' | 'today' }> {
    const day = this.day(), k = `ip:${day}:own:${visitor}`, mine = await this.n(k); if (mine + n > this.l.ownChatsDay) return { ok: false, why: 'you' };
    if (await this.n(`own:${day}`) >= this.l.ownNeuronsDay || await this.n(`ai:${day}`) >= this.l.neuronsDay) return { ok: false, why: 'today' };
    await this.s.put(k, mine + n); return { ok: true };
  }
  async spendOwn(neurons: number) { const k = `own:${this.day()}`; await this.s.put(k, await this.n(k) + neurons); await this.spend(neurons); }
  async counts() { const d = this.day(); return { day: d, judging: this.judging(), today: await this.n(`visitors:${d}`), other: await this.n('visitors:other'), judgingPot: await this.n('visitors:judging'), neurons: Math.round(await this.n(`ai:${d}`)), own: Math.round(await this.n(`own:${d}`)), secondLooks: await this.n('looks') }; }
  /** Counts per visitor are dropped the next day. */
  private async forget(day: string) { const old = [...(await this.s.list({ prefix: 'ip:' })).keys()].filter((k) => !k.startsWith(`ip:${day}`)); for (let i = 0; i < old.length; i += 100) await this.s.delete(old.slice(i, i + 100)); }
}
