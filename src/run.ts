// The whole story from first notice to filed report, used by the demo, the measurement and the end-to-end test.
import { Engine } from './engine.ts';
import { COPY, DAYS, DOCS, NEW_FACT, NEW_NOTICE, NOTES, OLD_FACT, type Case } from './world.ts';

async function pool<T>(xs: T[], n: number, f: (x: T) => Promise<unknown>) {
  const it = xs[Symbol.iterator](); await Promise.all(Array.from({ length: n }, async () => { for (const x of it) await f(x); }));
}
export async function serveCustomers(e: Engine, cases: Case[], o: { parallel?: number; log?: (s: string) => void } = {}) {
  const log = o.log ?? (() => {});
  const setup = await e.meko.conversation('parts_repair', 'documents', 'Documents');
  for (const [f, text] of Object.entries(DOCS)) await e.meko.uploadDocument({ conversation: setup, filename: f, text });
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
export async function change(e: Engine, fact: string, id = 'recall-extended') {
  const c = await e.meko.conversation('parts_repair', 'documents', 'Documents');
  await e.meko.uploadDocument({ conversation: c, filename: NEW_NOTICE.name, text: NEW_NOTICE.text });
  await e.proposeChange({ id, oldMemory: fact, text: NEW_FACT, notice: NEW_NOTICE.name, day: DAYS.change });
  return id;
}
