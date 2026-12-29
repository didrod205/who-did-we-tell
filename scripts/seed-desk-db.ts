// One time: make the live desk's tables and copy the saved run's answers into them. DATABASE_URL is an admin login. LIVE_SEEDS is the file scripts/seed-live.ts printed.
// DESK_ROLE and DESK_PASSWORD make the Worker's own login.
import { readFileSync } from 'node:fs';
import { DESK_SCHEMA, deskRole } from '../src/desk-db.ts';
import { DAYS, DOCS, NOTES, OLD_FACT, OLD_NOTICE } from '../src/world.ts';
type Q = (sql: string, p?: unknown[]) => Promise<any>;
export async function seedDesk(q: Q, exec: (sql: string) => Promise<any>, live: Record<string, string>, names: Record<string, string> = {}) {
  // A new store replaces the old one, tables and all.
  await exec('drop table if exists answer_source, answer, memory_edge, memory_node, visit cascade; drop function if exists old_visits(int);'); await exec(DESK_SCHEMA);
  const s = JSON.parse(readFileSync(new URL('../data/saved_run.json', import.meta.url), 'utf8')); const at = s.stages.checked; const old = s.change?.old_memory ?? at.changes[0].old_memory; const fact = Object.keys(live).find((k) => live[k] === 'fact')!;
  const gone = new Set<string>(s.replaced.retired); const verdict = new Map<string, any>(at.verdicts.map((v: any) => [v.answer, v]));
  const node = (id: string, kind: string, text: string, agent: string, day: string, same: string | null) => q('insert into memory_node(id, kind, text, agent, day, same_as) values ($1,$2,$3,$4,$5,$6) on conflict (id) do nothing', [id, kind, text, agent, day, same]);
  await node(fact, 'fact', OLD_FACT, 'recall_clerk', DAYS.notice, null);
  for (const [i, k] of Object.keys(live).filter((k) => live[k] === 'memory').entries()) await node(k, 'note', NOTES[i], 'recall_clerk', DAYS.notice, null);
  const docs = Object.entries(DOCS); for (const [i, k] of Object.keys(live).filter((k) => live[k] === 'document').entries()) { const [name, text] = docs.find(([n]) => n === names[k]) ?? docs[i]; await node(k, 'document', text, 'recall_clerk', DAYS.notice, name === OLD_NOTICE ? fact : null); }
  // The saved run used another datapack, so the same fact has another id there.
  for (const m of at.memories) await node(m.id, m.kind, m.text, m.agent, m.day, m.id === old ? fact : null);
  for (const l of at.links) await q('insert into memory_edge(parent, child, how) values ($1,$2,$3) on conflict do nothing', [l.parent, l.child, l.how]);
  for (const a of at.answers.filter((x: any) => x.is_last)) {
    await q('insert into answer(id, customer, channel, agent, day, said, thread, reading, second_reading, conclusion, reply, conversation, message_id) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) on conflict do nothing', [a.id, a.name, a.channel, a.agent, a.day, a.said, a.thread, JSON.stringify(a.reading), verdict.get(a.id)?.second_reading ? JSON.stringify(verdict.get(a.id).second_reading) : null, a.conclusion, a.reply, a.conversation, a.message_id]);
    for (const [i, x] of a.sources.entries()) {
      if (gone.has(x.source) && x.kind === 'document') await node(x.source, 'document', x.text, 'recall_clerk', DAYS.notice, fact);
      await q('insert into answer_source(answer, source, kind, rank, shown, applied, text) values ($1,$2,$3,$4,$5,$6,$7) on conflict do nothing', [a.id, x.source, x.kind, i, x.shown, x.applied, x.text]);
    }
  }
}
if (process.argv[1] === new URL(import.meta.url).pathname) {
  const { default: pg } = await import('pg'); const c = new pg.Client({ connectionString: process.env.DATABASE_URL, ...(process.env.DATABASE_CA ? { ssl: { ca: readFileSync(process.env.DATABASE_CA), servername: process.env.DATABASE_NAME_ON_CERT } } : {}) }); await c.connect();
  const L = JSON.parse(readFileSync(process.env.LIVE_SEEDS!, 'utf8')); await seedDesk((s, p) => c.query(s, p as any[]), (s) => c.query(s), L.seeds, L.docs);
  const role = process.env.DESK_ROLE; if (role) { if (!/^[a-z_]+$/.test(role) || !/^[A-Za-z0-9]{24,}$/.test(process.env.DESK_PASSWORD ?? '')) throw new Error('DESK_ROLE or DESK_PASSWORD is not usable');
    const has = (await c.query('select 1 from pg_roles where rolname = $1', [role])).rows.length; await c.query(`${has ? 'alter' : 'create'} role ${role} login password '${process.env.DESK_PASSWORD}'`); await c.query(deskRole(role)); }
  for (const t of ['memory_node', 'memory_edge', 'answer', 'answer_source', 'visit']) console.log(t, (await c.query(`select count(*)::int as n from ${t}`)).rows[0].n);
  await c.end();
}
