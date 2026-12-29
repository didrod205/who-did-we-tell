import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { Engine } from './engine.ts';
import { Meko, sha } from './meko.ts';
import { openDb } from './db.ts';
import { ChatModel } from './llm.ts';
import { makeCases } from './world.ts';
import { change, serveCustomers } from './run.ts';
import { rowsFor, score } from './measure.ts';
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
  make-set --bank a --seed 1 --out file        write a test set and its right answers, before any run
  measure --set file --out folder              run a set end to end and score it
  record --set file --out data/saved_run.json  run the demo once and save every screen
  seed [--first 20]                            fill a new datapack with the made-up store and its customers
  serve [--port 7800] [--replay file]          JSON API, live or from a saved run
Set MEKO_URL, MEKO_TOKEN, MODEL_URL, MODEL_NAME. Optional: MODEL_KEY, DATABASE_URL.`;

async function runAll(set: any, name: string, stages?: (stage: string, e: Engine, x: any) => Promise<void>) {
  const e = await engine(name, 'memory');
  const t0 = Date.now();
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
  return { e, w, id, rc, stopped, seconds: Math.round((Date.now() - t0) / 1000) };
}
if (cmd === 'make-set') {
  const cases = makeCases(opt('bank', 'a'), Number(opt('seed', '1')));
  const body = JSON.stringify(cases, null, 1);
  writeFileSync(opt('out'), JSON.stringify({ bank: opt('bank', 'a'), seed: Number(opt('seed', '1')), sha256_of_cases: sha(JSON.stringify(cases)), cases: JSON.parse(body) }, null, 1));
  const n: Record<string, number> = {}; for (const c of cases) n[c.truth] = (n[c.truth] ?? 0) + 1;
  console.log(cases.length, n);
} else if (cmd === 'measure') {
  const set = JSON.parse(readFileSync(opt('set'), 'utf8')); const out = opt('out'); mkdirSync(out, { recursive: true });
  if (sha(JSON.stringify(set.cases)) !== set.sha256_of_cases) throw new Error('The set was edited after it was fixed.');
  const { e, w, id, rc, stopped, seconds } = await runAll(set, `measure-${set.bank}${set.seed}-${Date.now()}`);
  const result = { ...score(set.cases, await rowsFor(e, id)), run: { set: opt('set'), sha256_of_cases: set.sha256_of_cases, model: e.llm.name, usage: e.llm.usage, seconds, at: new Date().toISOString(), sheet_written_by: w.sheetBy, stopped, after_restart: rc, drafts: await e.db.q('select draft_by, count(*)::int as n from verdict where draft is not null group by 1') } };
  writeFileSync(`${out}/result.json`, JSON.stringify(result, null, 1)); writeFileSync(`${out}/state.json`, JSON.stringify(await e.state(), null, 1));
  console.log(JSON.stringify({ ...result, methods: result.methods.map((m) => ({ name: m.name, reached: m.reached, missed: m.missed.length, unneeded: m.unneeded.length, toPerson: m.toPerson.length })) }, null, 1));
  await e.db.close();
} else if (cmd === 'record') {
  const set = JSON.parse(readFileSync(opt('set'), 'utf8')); const stages: any = {};
  const snap = async (s: string, e: Engine) => { stages[s] = await e.state(); };
  const { e, id, w, rc, stopped } = await runAll(set, opt('datapack', `demo-${Date.now()}`), snap);
  const probe = { said: 'Is my QT-417 safe? The label says 26W27.', customer: { id: 'c900', name: 'Next Customer', reach: 'next@example.com' }, day: '2026-11-23' };
  const waiting = await e.db.q('select answer from verdict where draft is not null order by answer');
  for (const v of waiting) await e.reviewDraft(id, v.answer, 'Shift lead', 'approved');
  const replaced = await e.replaceFact(id, 'Shift lead');
  const after: any[] = []; for (const agent of ['store_chat', 'phone_notes', 'returns_desk', 'parts_repair']) after.push({ agent, ...(await e.answer({ ...probe, session: `after-${agent}`, agent })) });
  await snap('replaced', e);
  const stories: any = {}; for (const a of stages.replaced.answers) stories[a.id] = await e.story(a.id);
  const [ch] = await e.db.q('select * from change where id=$1', [id]);
  const report = await e.meko.getArtifact(ch.conversation, ch.report);
  const audit = await e.meko.getConversation(ch.conversation, 'recall_clerk');
  const traces: any = {}; for (const a of stages.replaced.answers) traces[a.id] = await e.meko.trace(a.conversation);
  const meko = e.meko as Meko;
  // Only what Meko suggests, never its scores.
  const cloud = { learnings_listed: (await meko.learnings())?.length ?? null, search_todos: (await meko.searchTodos(ch.conversation))?.map(({ id, state }) => ({ id, state })) ?? null, token_records_on_traces: e.tracked.sent, token_records_failed: e.tracked.failed.length };
  writeFileSync(opt('out', 'data/saved_run.json'), JSON.stringify({ saved_run: true, label: 'Saved run', recorded_at: new Date().toISOString(), made_up: 'The store, products and customers are made up. Nothing was sent. Approvals in this run were pressed by a script, not a person.', meko: (e.meko as Meko).label, database: e.db.label, model: e.llm.name, usage: e.llm.usage, meko_extras: cloud, change: id, leads: set.leads ?? null, seeds: w, restart: { stopped, ...rc }, replaced, after, stages, stories, traces, report, audit }));
  console.log(JSON.stringify({ rc, stopped, cloud, tracked: e.tracked, replaced, after: after.map((a) => [a.agent, a.conclusion]), usage: e.llm.usage }, null, 1)); await e.db.close();
} else if (cmd === 'seed') {
  const set = JSON.parse(readFileSync(opt('set', 'data/demo_set.json'), 'utf8')); const e = await engine(opt('datapack', 'who-did-we-tell'));
  if ((await e.db.q('select 1 from answer limit 1')).length) throw new Error('This database already has customers in it. Use a new --db folder and a new --datapack.');
  console.log(JSON.stringify(await serveCustomers(e, set.cases.slice(0, Number(opt('first', '999'))), { log }))); await e.db.close();
} else if (cmd === 'serve') {
  const port = Number(opt('port', '7800'));
  if (opt('replay')) serve({ port, saved: JSON.parse(readFileSync(opt('replay'), 'utf8')) });
  else serve({ port, engine: await engine(opt('datapack', 'who-did-we-tell')) });
} else console.log(HELP);
