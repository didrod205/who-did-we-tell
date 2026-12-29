// The live desk's own tables, on YugabyteDB AMP (serverless Postgres). The store's saved answers are shared. Everything a visitor adds is theirs alone.
// Postgres keeps visitors apart, not our code: row level security shows a visitor the shared rows and the rows with their own mark, and nothing else.
export interface Rows { q<T = any>(sql: string, params?: unknown[]): Promise<T[]> }
/** `as` runs the work in one transaction that can only see this visitor's rows. */
export interface DeskDb { as<T>(mark: string, work: (db: Rows) => Promise<T>): Promise<T>; label: string }

const OWNED = ['memory_node', 'memory_edge', 'answer', 'answer_source', 'visit'];
export const DESK_SCHEMA = `
create table if not exists memory_node(id text primary key, owner text not null default '', kind text not null, text text not null, agent text not null, day text not null, same_as text);
create table if not exists memory_edge(parent text not null, child text not null, owner text not null default '', how text not null, primary key(parent, child));
create table if not exists answer(
  id text primary key, owner text not null default '', customer text not null, channel text not null, agent text not null, day text not null, said text not null, thread text not null,
  reading jsonb not null, second_reading jsonb, conclusion text not null, reply text not null, conversation text not null, message_id text not null, written timestamptz not null default now());
create table if not exists answer_source(
  answer text not null references answer(id) on delete cascade, source text not null, owner text not null default '', kind text not null, rank int not null,
  shown boolean not null, applied boolean not null, text text not null, primary key(answer, source));
create index if not exists answer_source_by_source on answer_source(source);
create table if not exists visit(
  owner text primary key, conversation text not null, opened timestamptz not null default now(), to_code text, old_memory text, new_memory text, withdrawn_memory text,
  asked_again boolean not null default false, notice_hash text, approved boolean not null default false);
${OWNED.map((t) => `alter table ${t} enable row level security;
drop policy if exists read_own on ${t}; create policy read_own on ${t} for select using (owner = '' or owner = current_setting('desk.visitor', true));
drop policy if exists write_own on ${t}; create policy write_own on ${t} for insert with check (owner <> '' and owner = current_setting('desk.visitor', true));
drop policy if exists change_own on ${t}; create policy change_own on ${t} for update using (owner <> '' and owner = current_setting('desk.visitor', true));
drop policy if exists drop_own on ${t}; create policy drop_own on ${t} for delete using (owner <> '' and owner = current_setting('desk.visitor', true));`).join('\n')}
create or replace function old_visits(n int) returns table(owner text, conversation text, memories text[]) language sql security definer set search_path = public as
  $$ select owner, conversation, array_remove(array[new_memory, withdrawn_memory], null) from visit where opened < now() - interval '24 hours' order by opened limit n $$;
revoke execute on function old_visits(int) from public;
`;
/** The Worker's login: it may touch these five tables, under the rules above, and nothing else. */
export const deskRole = (name: string) => `
grant usage on schema public to ${name};
grant select, insert, update, delete on ${OWNED.join(', ')} to ${name};
grant execute on function old_visits(int) to ${name};`;

/** Every answer that was shown the old fact, a copy of it, or something written from it. One statement. */
export const TOLD = `
with recursive line(id, generation, via) as (
  select id, 1, case when kind = 'document' then 'the notice document' else 'the fact itself' end
    from memory_node where id = $1 or same_as = $1
  union
  select e.child, l.generation + 1, e.how from memory_edge e join line l on e.parent = l.id
), old as (
  select id, min(generation)::int as generation, min(via) as via from line group by id
)
select a.*, a.owner <> '' as you,
  (select json_agg(json_build_object('id', x.source, 'text', x.text, 'kind', x.kind, 'applied', x.applied, 'old', exists(select 1 from old where old.id = x.source)) order by x.rank)
     from answer_source x where x.answer = a.id and x.shown) as sources,
  (select json_build_object('id', o.id, 'via', o.via, 'generation', o.generation)
     from answer_source x join old o on o.id = x.source where x.answer = a.id and x.shown order by x.applied desc, o.generation, x.rank limit 1) as reached_by
from answer a
where exists (select 1 from answer_source x join old o on o.id = x.source where x.answer = a.id and x.shown)
order by a.id`;
/** What this visitor no longer gets to see: the same walk, memories only. */
export const LEFT = `
with recursive line(id) as (
  select id from memory_node where id = $1 or same_as = $1
  union
  select e.child from memory_edge e join line l on e.parent = l.id
)
select id from line`;

type Client = { query(sql: string, params?: any[]): Promise<{ rows: any[] }> };
/** One transaction with the visitor's mark set for its length. Works with any client that has query(). */
export async function asVisitor<T>(c: Client, mark: string, work: (db: Rows) => Promise<T>): Promise<T> {
  await c.query('begin');
  try {
    await c.query("select set_config('desk.visitor', $1, true)", [mark]);
    const out = await work({ q: async (s, p) => (await c.query(s, p as any[])).rows }); await c.query('commit'); return out;
  } catch (e) { await c.query('rollback').catch(() => {}); throw e; }
}
