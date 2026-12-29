// The same flow against a real server. Runs only with DATABASE_URL, for example in .github/workflows/yugabytedb.yml. Use an empty database.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { Engine } from '../src/engine.ts'; import { LINEAGE, openDb, type Db } from '../src/db.ts'; import { change, oldFactReturns, serveCustomers } from '../src/run.ts'; import { FakeLlm, FakeMeko } from './fakes.ts';
const url = process.env.DATABASE_URL; const skip = url ? false : 'DATABASE_URL is not set';
const at = new URL('../data/demo_set.json', import.meta.url);
const S = JSON.parse(readFileSync(new URL('../data/saved_run.json', import.meta.url), 'utf8'));
const TABLES = ['customer', 'memory_node', 'memory_edge', 'answer', 'answer_source', 'change', 'verdict', 'approval', 'refusal'];
/** All 74 customers of the demo, the change, a stop on purpose after 10 checks, lost results, and the rest. The Meko server and the model are stand-ins here. */
async function whole(db: Db) {
  const e = new Engine(new FakeMeko(), db, new FakeLlm()); const { cases } = JSON.parse(readFileSync(at, 'utf8'));
  const w = await serveCustomers(e, cases, { parallel: 1 }); const id = await change(e, w.fact); await e.confirmChange(id, 'Shift lead');
  await assert.rejects(e.recheck(id, { stopAfter: 10 }), /Stopped on purpose after 10/); await db.q('delete from verdict');
  const again = await e.recheck(id); const verdicts = await db.q('select answer, bucket, via, generation, why, draft from verdict order by answer');
  const line = (await db.q(LINEAGE, [[w.fact]])).map((r) => `${r.generation} ${r.via}`).sort();
  const r = await e.replaceFact(id, 'Shift lead'); const tries = await oldFactReturns(e);
  return { again, verdicts, line, retired: r.retired.length, refused: tries.filter((t) => !t.saved).length, states: (await e.state()).answers.length };
}
test('every table, the recursive query, stop and resume: the server gives what embedded Postgres gives', { skip }, async () => {
  const pg = await openDb(url!); const [v] = await pg.q('select version() as v'); console.log('Server:', v.v, '| label:', pg.label);
  assert.deepEqual((await pg.q("select table_name from information_schema.tables where table_schema='public'")).map((r) => r.table_name).filter((t) => TABLES.includes(t)).sort(), [...TABLES].sort());
  const small = await openDb('memory'); const [a, b] = [await whole(pg), await whole(small)];
  assert.equal(pg.label, 'YugabyteDB (DATABASE_URL)'); assert.deepEqual(a, b); assert.equal(a.again.restored, 10); assert.equal(a.refused, 2); assert.ok(a.line.length >= 3);
  console.log(`Same on both: ${a.verdicts.length} answers checked again, ${a.again.restored} read back after the stop, lineage ${JSON.stringify(a.line)}`);
  const plan = await pg.q(`explain ${LINEAGE.replace('$1', "array['x']::text[]")}`); console.log(plan.map((r: any) => r['QUERY PLAN'].replace(/\(cost=[^)]*\)/, '').trimEnd()).join('\n'));
  await pg.close(); await small.close();
});
test('the live desk\'s tables, its one query and the rules that keep visitors apart, on the same server', { skip }, async () => {
  const { default: pg } = await import('pg'); const { asVisitor, deskRole, TOLD } = await import('../src/desk-db.ts'); const { seedDesk } = await import('../scripts/seed-desk-db.ts');
  const first = new pg.Client({ connectionString: url }); await first.connect(); await first.query('create database desk'); await first.end();
  const u = new URL(url!); u.pathname = '/desk'; const c = new pg.Client({ connectionString: u.href }); await c.connect();
  try {
    await seedDesk((s, p) => c.query(s, p as any[]), (s) => c.query(s), { f1: 'fact' }); await c.query('create role desk_worker'); await c.query(deskRole('desk_worker')); await c.query('set role desk_worker');
    const add = "insert into memory_node(id, owner, kind, text, agent, day) values ($1, $2, 'fact', 'x', 'x', 'x')"; await asVisitor(c, 'one', (db) => db.q(add, ['m1', 'one']));
    assert.equal((await asVisitor(c, 'one', (db) => db.q(TOLD, ['f1']))).length, S.stages.checked.verdicts.length); assert.equal((await asVisitor(c, 'one', (db) => db.q("select 1 from memory_node where id = 'm1'"))).length, 1); assert.equal((await asVisitor(c, 'two', (db) => db.q("select 1 from memory_node where id = 'm1'"))).length, 0);
    await assert.rejects(asVisitor(c, 'two', (db) => db.q(add, ['m2', 'one'])), /row-level security/);
  } finally { await c.end(); }
});
