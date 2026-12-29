// The whole story from first notice to filed report, used by the demo, the measurement and the end-to-end test.
import { Engine } from './engine.ts';
import { COPY, DAYS, DAYS2, DOCS, NEW_FACT, NEW_FACT_2, NEW_NOTICE, NEW_NOTICE_2, NOTES, OLD_FACT, type Case } from './world.ts';
import { OldFact } from './engine.ts';

async function pool<T>(xs: T[], n: number, f: (x: T) => Promise<unknown>) {
  const it = xs[Symbol.iterator](); await Promise.all(Array.from({ length: n }, async () => { for (const x of it) await f(x); }));
}
export async function serveCustomers(e: Engine, cases: Case[], o: { parallel?: number; log?: (s: string) => void } = {}) {
  const log = o.log ?? (() => {});
  const setup = await e.meko.conversation('parts_repair', 'documents', 'Documents');
  for (const [f, text] of Object.entries(DOCS)) await e.addDocument({ conversation: setup, agent: 'parts_repair', filename: f, text, day: DAYS.notice });
  for (const n of NOTES) await e.meko.addMemory({ conversation: setup, agent: 'parts_repair', text: n, meta: { kind: 'note' } });
  const fact = await e.remember({ agent: 'parts_repair', text: OLD_FACT, kind: 'fact', day: DAYS.notice, session: 'fact-1', title: 'Heater recall', why: 'Read recall-notice-2026-11-02.md and write down what the desks need.' });
  await e.promote(fact, 'Shift lead', DAYS.notice);
  const phase = async (from: string, to: string) => pool(cases.filter((c) => c.messages[0].day >= from && c.messages[0].day < to), o.parallel ?? 4, async (c) => { for (const m of c.messages) await e.answer(m); });
  await phase('2026-11-01', DAYS.sheet); log('first week answered');
  const sheet = await e.weeklySheet(fact, DAYS.sheet, 'sheet-1'); log('quick sheet written');
  await phase(DAYS.sheet, DAYS.copy);
  // Someone at the counter retypes the range by hand. Nothing links it to the notice.
  const desk = await e.meko.conversation('returns_desk', 'counter-note', 'Counter note');
  const copy = await e.meko.addMemory({ conversation: desk, agent: 'returns_desk', text: COPY, meta: { kind: 'note' } });
  await phase(DAYS.copy, '2026-12-01'); log('all customers answered');
  return { fact, sheet: sheet.id, sheetBy: sheet.by, copy };
}
export async function change(e: Engine, fact: string, id = 'recall-extended', to = { notice: NEW_NOTICE, fact: NEW_FACT, day: DAYS.change }) {
  const c = await e.meko.conversation('parts_repair', 'documents', 'Documents');
  await e.addDocument({ conversation: c, agent: 'parts_repair', filename: to.notice.name, text: to.notice.text, day: to.day });
  await e.proposeChange({ id, oldMemory: fact, text: to.fact, notice: to.notice.name, day: to.day });
  return id;
}
/** After the range has moved, two desks bring the old one back: one types it up, one uploads the old notice. */
export async function oldFactReturns(e: Engine) {
  const tries: { by: string; how: string; saved: boolean; refusal: unknown }[] = []; const day = '2026-11-24';
  const note = await e.meko.conversation('returns_desk', 'counter-note-2', 'Counter note'); const docs = await e.meko.conversation('parts_repair', 'documents', 'Documents');
  const attempt = async (by: string, how: string, f: () => Promise<unknown>) => { try { await f(); tries.push({ by, how, saved: true, refusal: null }); } catch (x) { if (!(x instanceof OldFact)) throw x; tries.push({ by, how, saved: false, refusal: x.refusal }); } };
  await attempt('returns_desk', 'wrote it down as a note', () => e.remember({ agent: 'returns_desk', text: COPY.replace('Note to self from the counter: ', 'From my old notes: '), kind: 'note', day, session: 'counter-note-2', title: 'Counter note', why: 'Write down the recall range for the counter.' }));
  await attempt('parts_repair', 'uploaded the old notice', () => e.addDocument({ conversation: docs, agent: 'parts_repair', filename: 'recall-notice-copy.md', text: DOCS['recall-notice-2026-11-02.md'], day }));
  void note; return tries;
}
/** The second set writes in, the range moves again, everyone is checked again. With `learn` off the lesson stays a proposal and nothing else differs. */
export async function secondRound(e: Engine, cases: Case[], firstChange: string, fact: string, o: { learn: boolean; parallel?: number; log?: (s: string) => void; proposed?: (lesson: string) => Promise<void>; shared?: (lesson: string) => Promise<void> }) {
  const lesson = await e.proposeLesson(firstChange);
  if (lesson) await o.proposed?.(lesson.id);
  if (o.learn && lesson) { await e.promote(lesson.id, 'Shift lead', DAYS.change); await o.shared?.(lesson.id); }
  const rows: { session: string; asked_first: boolean; wrote_back: boolean; expected: string }[] = [];
  await pool(cases, o.parallel ?? 4, async (c) => {
    const a = await e.answer(c.messages[0]); const back = a.askedFirst && !!c.ifAsked;
    if (back) await e.answer({ ...c.messages[0], said: c.ifAsked!.said });
    rows.push({ session: c.session, asked_first: a.askedFirst, wrote_back: back, expected: back ? c.ifAsked!.truth : c.truth });
  });
  o.log?.('second set answered');
  const id = await change(e, fact, 'recall-extended-again', { notice: NEW_NOTICE_2, fact: NEW_FACT_2, day: DAYS2.change });
  await e.confirmChange(id, 'Shift lead'); await e.recheck(id);
  const v = await e.db.q('select v.answer, v.bucket, a.session from verdict v join answer a on a.id=v.answer where v.change=$1', [id]);
  const got = new Map(v.map((x) => [x.session, x.bucket])); rows.sort((a, b) => (a.session < b.session ? -1 : 1));
  const n: Record<string, number> = {}; for (const r of rows) { const b = got.get(r.session) ?? 'never_shown'; n[b] = (n[b] ?? 0) + 1; }
  const groups = new Map(cases.map((c) => [c.session, c])); const left = cases.filter((c) => c.truth === 'ask').length;
  return { change: id, lesson: lesson && { ...lesson, shared: o.learn }, customers: cases.length, left_something_out: left, asked_first: rows.filter((r) => r.asked_first).length, asked_first_for_nothing: rows.filter((r) => r.asked_first && groups.get(r.session)!.truth !== 'ask').length, wrote_back: rows.filter((r) => r.wrote_back).length,
    results: n, right: rows.filter((r) => { const b = got.get(r.session) ?? 'not_dependent'; return b === r.expected; }).length, wrong: rows.filter((r) => (got.get(r.session) ?? 'not_dependent') !== r.expected).map((r) => ({ session: r.session, expected: r.expected, got: got.get(r.session) ?? 'never_shown' })), rows };
}
