// Postgres holds what Meko's search cannot answer: which answer rested on which memory.
// Embedded Postgres (PGlite) by default. Set DATABASE_URL to the datapack's own YSQL database, an AMP database or any Postgres.
import { mkdirSync } from 'node:fs';
export interface Db { q<T = any>(sql: string, params?: unknown[]): Promise<T[]>; close(): Promise<void>; label: string }

export const SCHEMA = `
create table if not exists customer(id text primary key, name text not null, reach text not null);
create table if not exists memory_node(
  id text primary key, kind text not null, text text not null, agent text not null, conversation text not null,
  promoted boolean not null default false, status text not null default 'active', day text not null,
  approved_by text, superseded_by text, artifact text, retired_how text);
create table if not exists memory_edge(parent text not null, child text not null, how text not null, primary key(parent, child));
create table if not exists answer(
  id text primary key, conversation text not null, session text not null, turn int not null, is_last boolean not null default true,
  customer text not null references customer(id), channel text not null, agent text not null, day text not null,
  said text not null, thread text not null, reading jsonb not null, conclusion text not null, per_unit jsonb not null,
  reply text not null, message_id text not null, reader text not null);
create table if not exists answer_source(
  answer text not null references answer(id), source text not null, kind text not null, rank int not null, label text not null,
  shown boolean not null, applied boolean not null, text text not null, primary key(answer, source));
create index if not exists answer_source_by_source on answer_source(source);
create table if not exists change(
  id text primary key, old_memory text not null, new_memory text, new_text text not null, notice text not null, day text not null,
  status text not null, conversation text not null, approved_by text, report text);
create table if not exists verdict(
  change text not null references change(id), answer text not null references answer(id), bucket text not null,
  old_conclusion text not null, without_conclusion text, new_conclusion text, why text not null, second_reading jsonb,
  via text not null, generation int not null, draft text, draft_by text, draft_status text, message_id text, primary key(change, answer));
create table if not exists refusal(id text primary key, what text not null, text text not null, agent text not null, day text not null, blocked_by text not null, why text not null, use_instead text not null, conversation text not null);
create table if not exists approval(id serial primary key, what text not null, ref text not null, who text not null, decision text not null, day text not null, note text);
`;
// Follow a memory to everything written from it, then to every answer that was shown any of those.
export const LINEAGE = `
with recursive line(id, generation, via) as (
  select id, 1, 'the fact itself' from memory_node where id = any($1)
  union
  select e.child, l.generation + 1, e.how from memory_edge e join line l on e.parent = l.id
)
select id, min(generation)::int as generation, min(via) as via from line group by id`;

export async function openDb(target = process.env.DATABASE_URL ?? 'memory'): Promise<Db> {
  if (/^postgres(ql)?:/.test(target)) {
    const { default: pg } = await import('pg');
    const pool = new pg.Pool({ connectionString: target, max: 4 });
    await pool.query(SCHEMA);
    const yes = /-YB-/.test((await pool.query('select version() as v')).rows[0].v);
    return { q: async (s, p) => (await pool.query(s, p as any[])).rows as any, close: () => pool.end(), label: yes ? 'YugabyteDB (DATABASE_URL)' : 'Postgres (DATABASE_URL)' };
  }
  const { PGlite } = await import('@electric-sql/pglite');
  if (target !== 'memory') mkdirSync(target, { recursive: true });
  const db = target === 'memory' ? new PGlite() : new PGlite(target);
  await db.exec(SCHEMA);
  return { q: async (s, p) => (await db.query(s, p as any[])).rows as any, close: () => db.close(), label: 'Embedded Postgres (PGlite)' };
}
