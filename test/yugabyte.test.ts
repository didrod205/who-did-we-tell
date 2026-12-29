// The same flow against a real server. Runs only with DATABASE_URL, for example in .github/workflows/yugabytedb.yml. Use an empty database.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { existsSync, readFileSync } from 'node:fs';
import { Engine } from '../src/engine.ts'; import { LINEAGE, openDb, type Db } from '../src/db.ts'; import { change, oldFactReturns, serveCustomers } from '../src/run.ts'; import { FakeLlm, FakeMeko } from './fakes.ts';
const url = process.env.DATABASE_URL; const skip = url ? false : 'DATABASE_URL is not set';
const at = [new URL('../evidence/sets/set_c.json', import.meta.url), new URL('../../evidence/sets/set_c.json', import.meta.url)].find((u) => existsSync(u))!;
const TABLES = ['customer', 'memory_node', 'memory_edge', 'answer', 'answer_source', 'change', 'verdict', 'approval', 'refusal'];
/** All 73 customers of set C, the change, a stop on purpose after 10 checks, lost results, and the rest. The Meko server and the model are stand-ins here. */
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
