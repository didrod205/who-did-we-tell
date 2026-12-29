import { readFileSync, writeFileSync } from 'node:fs';
import { Engine, LESSON_LOOKUP } from './engine.ts';
import { Meko, sha } from './meko.ts';
import { openDb } from './db.ts';
import { ChatModel } from './llm.ts';
import { DAYS, LEADS, makeCases } from './world.ts';
import { change, nextCustomers, oldFactReturns, serveCustomers } from './run.ts';
import { REAL_AND_MADE_UP } from './notices.ts';
import { serve } from './server.ts';

const [cmd, ...rest] = process.argv.slice(2);
const opt = (k: string, d = '') => { const i = rest.indexOf(`--${k}`); return i < 0 ? d : rest[i + 1]; };
const log = (s: string) => console.error(`${new Date().toISOString().slice(11, 19)} ${s}`);
async function engine(name: string, db?: string) {
  const meko = new Meko(); await meko.openDatapack(name);
  const pg = await openDb(process.env.DATABASE_URL ?? db ?? opt('db', '.data/pg'));
  return new Engine(meko, pg, new ChatModel());
}
const HELP = `who-did-we-tell
  make-set --seed 1 --out file                 write the customers and their right answers, before any run
  record --set file --out data/saved_run.json  run the demo once and save every screen
  seed [--first 20]                            fill a new datapack with the made-up store and its customers
  serve [--port 7800] [--replay file]          JSON API, live or from a saved run
Set MEKO_URL, MEKO_TOKEN, MODEL_URL, MODEL_NAME. Optional: MODEL_KEY, DATABASE_URL.`;

async function runAll(set: any, name: string, stages?: (stage: string, e: Engine, x: any) => Promise<void>) {
  const e = await engine(name, 'memory');
  const w = await serveCustomers(e, set.cases, { log });
  await stages?.('told', e, w);
  const id = await change(e, w.fact);
  await stages?.('proposed', e, w);
  await e.confirmChange(id, 'Shift lead');
  // Stop on purpose part way, forget the results in Postgres, and carry on from what Meko kept.
  let stopped = ''; try { await e.recheck(id, { stopAfter: 10 }); } catch (x: any) { stopped = x.message; }
  await e.db.q('delete from verdict');
  const rc = await e.recheck(id, { onStep: (n, of) => { if (n % 10 === 0) log(`checked ${n} of ${of}`); } });
  await stages?.('checked', e, w);
  return { e, w, id, rc, stopped };
}
if (cmd === 'make-set') {
  const cases = makeCases(Number(opt('seed', '1')));
  writeFileSync(opt('out'), JSON.stringify({ seed: Number(opt('seed', '1')), sha256_of_cases: sha(JSON.stringify(cases)), leads: Object.fromEntries(Object.entries(LEADS).map(([k, v]) => [k, `${v}-1`])), cases }, null, 1));
  const n: Record<string, number> = {}; for (const c of cases) n[c.truth] = (n[c.truth] ?? 0) + 1;
  console.log(cases.length, n, sha(JSON.stringify(cases)));
} else if (cmd === 'record') {
  const set = JSON.parse(readFileSync(opt('set'), 'utf8')); const stages: any = {};
  if (sha(JSON.stringify(set.cases)) !== set.sha256_of_cases) throw new Error('The set was edited after it was fixed.');
  const snap = async (s: string, e: Engine) => { stages[s] = await e.state(); };
  const { e, id, w, rc, stopped } = await runAll(set, opt('datapack', `demo-${Date.now()}`), snap);
  const probe = { said: 'Is my SHX7ER in the dishwasher recall? The label says FD 9406.', customer: { id: 'c900', name: 'Next Customer', reach: 'next@example.com' }, day: DAYS.back };
  const waiting = await e.db.q('select answer from verdict where draft is not null order by answer');
  for (const v of waiting) await e.reviewDraft(id, v.answer, 'Shift lead', 'approved');
  const replaced = await e.replaceFact(id, 'Shift lead');
  const after: any[] = []; for (const agent of ['store_chat', 'phone_notes', 'returns_desk', 'parts_repair']) after.push({ agent, ...(await e.answer({ ...probe, session: `after-${agent}`, agent })) });
  await snap('replaced', e);
  // How many of the results are what was written down before the run.
  const got = new Map((await e.db.q('select v.bucket, a.session from verdict v join answer a on a.id=v.answer where v.change=$1', [id])).map((r) => [r.session, r.bucket as string]));
  const wrong = set.cases.filter((c: any) => (got.get(c.session) ?? 'not_dependent') !== c.truth).map((c: any) => ({ session: c.session, group: c.group, expected: c.truth, got: got.get(c.session) ?? 'never_shown' }));
  const against_key = { customers: set.cases.length, right: set.cases.length - wrong.length, wrong, to_a_person: [...got.values()].filter((b) => b === 'needs_person').length, set_sha256: set.sha256_of_cases };
  // Then the old table comes back twice, the desks learn what to ask first, and six more customers write in.
  const [first] = await e.db.q('select conversation from change where id=$1', [id]); const mk = e.meko as Meko; let next: any = null;
  const learning: any = { flagged_by_meko: null, flagged_and_in_ask: [], lesson_listed_in_learnings: null, replayed_after_sharing: 0 };
  try {
    const tries = await oldFactReturns(e); await snap('returned', e);
    const asked = new Set((await e.db.q("select a.said from verdict v join answer a on a.id=v.answer where v.change=$1 and v.bucket='ask'", [id])).map((r) => r.said)); let flagged: { log: string; query: string }[] = [];
    const round = await nextCustomers(e, id, { log,
      proposed: async (lesson) => { const all = await mk.flaggedSearches(first.conversation); flagged = (all ?? []).filter((f) => asked.has(f.query)); learning.flagged_by_meko = all?.length ?? null; learning.flagged_and_in_ask = flagged.map((f) => f.query); learning.lesson_listed_in_learnings = (await mk.learnings())?.some((m) => m.id === lesson) ?? null; },
      shared: async (lesson) => {
        // Cloud needs a moment before a shared memory can be found.
        for (let i = 0; i < 12; i++) { const r = await mk.search({ conversation: first.conversation, agent: 'store_chat', query: LESSON_LOOKUP }); if (r.hits.some((h) => h.id === lesson)) break; await new Promise((f) => setTimeout(f, 5000)); }
        for (const f of flagged.slice(0, 3)) { await mk.replaySearch(first.conversation, { log: f.log }); learning.replayed_after_sharing++; } } });
    next = { ...round, old_fact_tries: tries }; await snap('next', e);
  } catch (x: any) { log(`The last part did not finish: ${x.message}`); learning.error = x.message; }
  const stories: any = {}; for (const a of (stages.next ?? stages.replaced).answers) stories[a.id] = await e.story(a.id);
  const [ch] = await e.db.q('select * from change where id=$1', [id]);
  const report = await e.meko.getArtifact(ch.conversation, ch.report);
  const audit = await e.meko.getConversation(ch.conversation, 'recall_clerk');
  const traces: any = {}; for (const a of (stages.next ?? stages.replaced).answers) traces[a.id] = await e.meko.trace(a.conversation);
  const meko = mk;
  // Only what Meko suggests, never its scores.
  const cloud = { learnings_listed: (await meko.learnings())?.length ?? null, search_todos: (await meko.searchTodos(ch.conversation))?.map(({ id, state }) => ({ id, state })) ?? null, token_records_on_traces: e.tracked.sent, token_records_failed: e.tracked.failed.length };
  writeFileSync(opt('out', 'data/saved_run.json'), JSON.stringify({ saved_run: true, label: 'Saved run', recorded_at: new Date().toISOString(), made_up: `${REAL_AND_MADE_UP} Approvals in this run were pressed by a script, not a person.`, meko: (e.meko as Meko).label, database: e.db.label, model: e.llm.name, usage: e.llm.usage, meko_extras: cloud, change: id, leads: set.leads ?? null, seeds: w, restart: { stopped, ...rc }, replaced, after, against_key, next, learning, stages, stories, traces, report, audit }));
  console.log(JSON.stringify({ rc, stopped, cloud, meko_calls: mk.used, learning, against_key, next: next && { ...next, people: next.people.map((p: any) => [p.session, p.asked_first, p.conclusion, p.expected]) }, tracked: e.tracked, replaced, after: after.map((a) => [a.agent, a.conclusion]), usage: e.llm.usage }, null, 1)); await e.db.close();
} else if (cmd === 'seed') {
  const set = JSON.parse(readFileSync(opt('set', 'data/demo_set.json'), 'utf8')); const e = await engine(opt('datapack', 'who-did-we-tell'));
  if ((await e.db.q('select 1 from answer limit 1')).length) throw new Error('This database already has customers in it. Use a new --db folder and a new --datapack.');
  console.log(JSON.stringify(await serveCustomers(e, set.cases.slice(0, Number(opt('first', '999'))), { log }))); await e.db.close();
} else if (cmd === 'serve') {
  const port = Number(opt('port', '7800'));
  if (opt('replay')) serve({ port, saved: JSON.parse(readFileSync(opt('replay'), 'utf8')) });
  else serve({ port, engine: await engine(opt('datapack', 'who-did-we-tell')) });
} else console.log(HELP);
