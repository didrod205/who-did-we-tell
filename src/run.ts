// The whole story from first notice to filed report, used by the demo and the end-to-end test.
import { Engine, OldFact } from './engine.ts';
import { COPY, DAYS, DOCS, NEW_FACT, NEW_NOTICE, NEXT, NOTES, OLD_FACT, OLD_NOTICE, type Case } from './world.ts';

async function pool<T>(xs: T[], n: number, f: (x: T) => Promise<unknown>) {
  const it = xs[Symbol.iterator](); await Promise.all(Array.from({ length: n }, async () => { for (const x of it) await f(x); }));
}
export async function serveCustomers(e: Engine, cases: Case[], o: { parallel?: number; log?: (s: string) => void } = {}) {
  const log = o.log ?? (() => {});
  const setup = await e.meko.conversation('parts_repair', 'documents', 'Documents');
  for (const [f, text] of Object.entries(DOCS)) await e.addDocument({ conversation: setup, agent: 'parts_repair', filename: f, text, day: DAYS.notice });
  for (const n of NOTES) await e.meko.addMemory({ conversation: setup, agent: 'parts_repair', text: n, meta: { kind: 'note' } });
  const fact = await e.remember({ agent: 'parts_repair', text: OLD_FACT, kind: 'fact', day: DAYS.notice, session: 'fact-1', title: 'Dishwasher recall', why: `Read ${OLD_NOTICE} and write down what the desks need.` });
  await e.promote(fact, 'Shift lead', DAYS.notice);
  const phase = async (from: string, to: string) => pool(cases.filter((c) => c.messages[0].day >= from && c.messages[0].day < to), o.parallel ?? 4, async (c) => { for (const m of c.messages) await e.answer(m); });
  await phase(DAYS.notice, DAYS.sheet); log('first weeks answered');
  const sheet = await e.weeklySheet(fact, DAYS.sheet, 'sheet-1'); log('quick sheet written');
  await phase(DAYS.sheet, DAYS.copy);
  // Someone at the counter retypes the table by hand. Nothing links it to the notice.
  const desk = await e.meko.conversation('returns_desk', 'counter-note', 'Counter note');
  const copy = await e.meko.addMemory({ conversation: desk, agent: 'returns_desk', text: COPY, meta: { kind: 'note' } });
  await phase(DAYS.copy, DAYS.change); log('all customers answered');
  return { fact, sheet: sheet.id, sheetBy: sheet.by, copy };
}
export async function change(e: Engine, fact: string, id = 'recall-expanded', to = { notice: NEW_NOTICE, fact: NEW_FACT, day: DAYS.change }) {
  const c = await e.meko.conversation('parts_repair', 'documents', 'Documents');
  await e.addDocument({ conversation: c, agent: 'parts_repair', filename: to.notice.name, text: to.notice.text, day: to.day });
  await e.proposeChange({ id, oldMemory: fact, text: to.fact, notice: to.notice.name, day: to.day });
  return id;
}
/** After the recall has grown, two desks bring the old table back on its own: one types it up, one uploads the first notice again. */
export async function oldFactReturns(e: Engine) {
  const tries: { by: string; how: string; saved: boolean; refusal: unknown }[] = []; const day = DAYS.back;
  const docs = await e.meko.conversation('parts_repair', 'documents', 'Documents');
  const attempt = async (by: string, how: string, f: () => Promise<unknown>) => { try { await f(); tries.push({ by, how, saved: true, refusal: null }); } catch (x) { if (!(x instanceof OldFact)) throw x; tries.push({ by, how, saved: false, refusal: x.refusal }); } };
  await attempt('returns_desk', 'wrote it down as a note', () => e.remember({ agent: 'returns_desk', text: COPY.replace('Note to self from the counter', 'From my old notes'), kind: 'note', day, session: 'counter-note-2', title: 'Counter note', why: 'Write down the recall for the counter.' }));
  await attempt('parts_repair', 'uploaded the first notice again', () => e.addDocument({ conversation: docs, agent: 'parts_repair', filename: 'cpsc-recall-copy.md', text: DOCS[OLD_NOTICE], day }));
  return tries;
}
/** The people nobody could place lead to one habit. A person shares it, and six more customers write in. */
export async function nextCustomers(e: Engine, changeId: string, o: { share?: boolean; proposed?: (lesson: string) => Promise<void>; shared?: (lesson: string) => Promise<void>; log?: (s: string) => void } = {}) {
  const lesson = await e.proposeLesson(changeId); if (lesson) await o.proposed?.(lesson.id);
  if (lesson && o.share !== false) { await e.promote(lesson.id, 'Shift lead', DAYS.back); await o.shared?.(lesson.id); } o.log?.('lesson shared');
  const people: object[] = []; let right = 0;
  await pool(NEXT, 3, async (n) => {
    const m = { session: n.session, customer: { id: `d-${n.session}`, name: n.name, reach: `${n.name.toLowerCase().replace(' ', '.')}@example.com` }, agent: n.agent, day: n.day };
    const a = await e.answer({ ...m, said: n.said }); const turns = [{ said: n.said, reply: a.reply }]; let end = a.conclusion;
    if (a.askedFirst && n.back) { const b = await e.answer({ ...m, said: n.back }); turns.push({ said: n.back, reply: b.reply }); end = b.conclusion; }
    if (end === n.right) right++;
    people.push({ session: n.session, name: n.name, agent: n.agent, day: n.day, leaves_out: n.leavesOut, asked_first: a.askedFirst, wrote_back: turns.length > 1, conclusion: end, expected: n.right, turns });
  });
  people.sort((a: any, b: any) => (a.session < b.session ? -1 : 1));
  return { lesson: lesson && { ...lesson, shared: o.share !== false }, customers: NEXT.length, left_something_out: NEXT.filter((n) => n.leavesOut).length, asked_first: people.filter((p: any) => p.asked_first).length, asked_first_for_nothing: people.filter((p: any) => p.asked_first && !p.leaves_out).length, wrote_back: people.filter((p: any) => p.wrote_back).length, right, people };
}
