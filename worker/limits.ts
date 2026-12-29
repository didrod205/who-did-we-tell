// How many live questions the desk takes. Meko's Free plan has 1,000 saved turns for the life of the account, so this is counted here and nowhere else.
export interface Store { get(k: string): Promise<number | undefined>; put(k: string, v: number): Promise<unknown>; delete(k: string[]): Promise<unknown>; list(o: { prefix: string }): Promise<Map<string, number>> }
export type Limits = { perVisitor: number; from: string; to: string; judgingDay: number; judgingPot: number; otherDay: number; otherPot: number; neuronsDay: number; secondLooks: number; readsDay: number };
/** Nine days in UTC cover 18 to 24 January in every time zone. 9 x 55 = 495, inside the 500 turns set aside. */
export const LIMITS: Limits = { perVisitor: 3, from: '2027-01-17', to: '2027-01-25', judgingDay: 55, judgingPot: 500, otherDay: 6, otherPot: 30, neuronsDay: 5000, secondLooks: 120, readsDay: 40 };
export type Turn = { ok: true; left: number } | { ok: false; why: 'you' | 'today' | 'total' };

export class Counter {
  s: Store; l: Limits; now: () => Date;
  constructor(s: Store, l: Limits = LIMITS, now = () => new Date()) { this.s = s; this.l = l; this.now = now; }
  private day() { return this.now().toISOString().slice(0, 10); }
  private judging() { const d = this.day(); return d >= this.l.from && d <= this.l.to; }
  private async n(k: string) { return await this.s.get(k) ?? 0; }
  /** `free` is for the owner's own checks: no limit per visitor, but the same day and total limits. */
  async take(visitor: string, free = false): Promise<Turn> {
    const day = this.day(), j = this.judging(); const kv = `ip:${day}:${visitor}`, kd = `day:${day}`, kt = j ? 'pot:judging' : 'pot:other';
    const [mine, today, pot, neurons] = [await this.n(kv), await this.n(kd), await this.n(kt), await this.n(`ai:${day}`)];
    if (!free && mine >= this.l.perVisitor) return { ok: false, why: 'you' };
    if (pot >= (j ? this.l.judgingPot : this.l.otherPot)) return { ok: false, why: 'total' };
    if (today >= (j ? this.l.judgingDay : this.l.otherDay) || neurons >= this.l.neuronsDay) return { ok: false, why: 'today' };
    await this.s.put(kv, mine + 1); await this.s.put(kd, today + 1); await this.s.put(kt, pot + 1);
    if (today === 0) await this.forget(day);
    return { ok: true, left: Math.max(0, this.l.perVisitor - mine - 1) };
  }
  /** Nothing was saved in Meko, so nothing was used. */
  async giveBack(visitor: string) { const day = this.day(); for (const k of [`ip:${day}:${visitor}`, `day:${day}`, this.judging() ? 'pot:judging' : 'pot:other']) await this.s.put(k, Math.max(0, await this.n(k) - 1)); }
  async spend(neurons: number) { const k = `ai:${this.day()}`; await this.s.put(k, await this.n(k) + neurons); }
  async secondLook() { const n = await this.n('looks'); if (n >= this.l.secondLooks) return false; await this.s.put('looks', n + 1); return true; }
  async mayRead(visitor: string) { const k = `ip:${this.day()}:read:${visitor}`; const n = await this.n(k); if (n >= this.l.readsDay) return false; await this.s.put(k, n + 1); return true; }
  async counts() { const d = this.day(); return { day: d, judging: this.judging(), today: await this.n(`day:${d}`), other: await this.n('pot:other'), judgingPot: await this.n('pot:judging'), neurons: Math.round(await this.n(`ai:${d}`)), secondLooks: await this.n('looks') }; }
  /** Counts per visitor are dropped the next day. */
  private async forget(day: string) { const old = [...(await this.s.list({ prefix: 'ip:' })).keys()].filter((k) => !k.startsWith(`ip:${day}`)); for (let i = 0; i < old.length; i += 100) await this.s.delete(old.slice(i, i + 100)); }
}
