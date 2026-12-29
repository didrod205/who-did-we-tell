import type { Case } from './world.ts';
type Row = { session: string; text: string; reply: string; shownOld: boolean; bucket: string | null };
export type Score = { name: string; reached: number; missed: string[]; unneeded: string[]; toPerson: string[]; cannotTell: number };
/** People who should hear from us: the answer changed, or we cannot know without asking them. */
export function score(cases: Case[], rows: Row[], reread: Map<string, string | null> = new Map()): { cases: number; shouldHear: number; methods: Score[]; exact: { right: number; wrong: { session: string; truth: string; got: string; group: string }[] }; reread?: unknown } {
  const by = new Map(rows.map((r) => [r.session, r]));
  const need = (c: Case) => c.truth === 'contact' || c.truth === 'ask';
  const method = (name: string, f: (r: Row) => boolean, person: (r: Row) => boolean = () => false): Score => {
    const hit = cases.filter((c) => f(by.get(c.session)!)); const hand = cases.filter((c) => person(by.get(c.session)!));
    return { name, reached: hit.filter(need).length, missed: cases.filter((c) => need(c) && !hit.includes(c) && !hand.includes(c)).map((c) => c.session), unneeded: hit.filter((c) => !need(c)).map((c) => c.session), toPerson: hand.map((c) => c.session), cannotTell: 0 };
  };
  const all = (r: Row) => `${r.text}\n${r.reply}`;
  const ours = method('Who Did We Tell?', (r) => r.bucket === 'contact' || r.bucket === 'ask', (r) => r.bucket === 'needs_person');
  ours.cannotTell = rows.filter((r) => r.bucket === 'ask').length;
  const got = (r: Row) => r.bucket ?? 'not_dependent';
  const wrong = cases.filter((c) => got(by.get(c.session)!) !== c.truth).map((c) => ({ session: c.session, truth: c.truth, got: got(by.get(c.session)!), group: c.group }));
  return {
    cases: cases.length, shouldHear: cases.filter(need).length,
    methods: [
      method('Word search, wide: "heater" or "recall" or the model number', (r) => /heater|recall|QT[\s-]?417/i.test(all(r))),
      method('Word search, narrow: model number and "recall"', (r) => /QT[\s-]?417/i.test(all(r)) && /recall/i.test(all(r))),
      method('Everyone whose answer was shown the old fact', (r) => r.shownOld),
      ...(reread.size ? [method('The same model reads every chat again with both notices', (r) => reread.get(r.session) === 'contact' || reread.get(r.session) === 'ask', (r) => reread.get(r.session) === null)] : []),
      ours,
    ],
    ...(reread.size ? { reread: { right: cases.filter((c) => { const g = reread.get(c.session); return g === c.truth || (g === 'leave' && !need(c)); }).length, wrong: cases.filter((c) => { const g = reread.get(c.session); return !(g === c.truth || (g === 'leave' && !need(c))); }).map((c) => ({ session: c.session, truth: c.truth, got: reread.get(c.session), group: c.group })) } } : {}),
    exact: { right: cases.length - wrong.length, wrong },
  };
}
export async function rowsFor(e: import('./engine.ts').Engine, changeId: string): Promise<Row[]> {
  const line = (await e.candidates(changeId)).rows.map((r) => r.id);
  const rows = await e.db.q('select a.id, a.session, a.thread, v.bucket, (select string_agg(b.reply, chr(10)) from answer b where b.session=a.session) as reply from answer a left join verdict v on v.answer=a.id and v.change=$1 where a.is_last', [changeId]);
  return rows.map((r) => ({ session: r.session, text: r.thread, reply: r.reply, shownOld: line.includes(r.id), bucket: r.bucket }));
}
