// Prepares docs/ for GitHub Pages: the decision code with its types stripped, a smaller copy of the saved run, and line numbers for the code links.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
export const engineFile = (name) => `// Built from src/${name}.ts by scripts/build-web.mjs. Only the types are gone.\n` + stripTypeScriptTypes(read(`src/${name}.ts`)).replace(/(from '\.\/\w+)\.ts'/g, "$1.js'");

export function webData() {
  const s = JSON.parse(read('data/saved_run.json'));
  const end = s.stages.replaced;
  const texts = {};
  const slim = (a) => ({ id: a.id, name: a.name, channel: a.channel, agent: a.agent, day: a.day, thread: a.thread, reading: a.reading, conclusion: a.conclusion, reply: a.reply, conversation: a.conversation, message: a.message_id,
    sources: a.sources.map((x) => { texts[x.source] = x.text; return { id: x.source, s: x.label, kind: x.kind, shown: x.shown, applied: x.applied }; }) });
  const people = s.stages.checked.answers.filter((a) => a.is_last);
  const stories = {};
  for (const p of people) stories[p.id] = s.stories[p.id].steps.map(({ title, text }) => ({ title, text }));
  const traces = {};
  for (const p of people) traces[p.id] = (s.traces[p.id] ?? []).map(({ tool, agent, ok, memories, knowledge }) => ({ tool, agent, ok, memories, knowledge }));
  return { label: s.label, recorded_at: s.recorded_at, meko: s.meko, database: s.database, model: s.model, leads: s.leads, change: end.changes[0], restart: s.restart, replaced: s.replaced, token_records: s.meko_extras.token_records_on_traces,
    people: people.map(slim), verdicts: end.verdicts, memories: end.memories, stories, traces, texts, after: end.answers.filter((a) => a.id.startsWith('after')).map(slim), report: s.report };
}
const LINKS = {
  answer: ['src/engine.ts', 'const messageId = await this.meko.addTurn({ conversation, agent: agent.id'], search: ['src/engine.ts', 'const found = await this.meko.search('],
  remember: ['src/engine.ts', 'async remember('], promote: ['src/engine.ts', 'async promote(id'], document: ['src/engine.ts', 'await this.meko.retireDocument('],
  trace: ['src/meko.ts', 'async trace('], artifact: ['src/engine.ts', "filename: `recall-notice-"], resume: ['src/engine.ts', 'const restored = await this.restore('],
  tokens: ['src/meko.ts', 'async trackTokens('], learnings: ['src/meko.ts', 'async learnings('], lineage: ['src/db.ts', 'export const LINEAGE'],
  compare: ['src/rule.ts', 'export function compare('], copies: ['src/engine.ts', 'async findCopies('], retire: ['src/engine.ts', 'async replaceFact('], approve: ['src/engine.ts', 'async reviewDraft('],
};
export function codeLinks() {
  return Object.fromEntries(Object.entries(LINKS).map(([k, [file, text]]) => {
    const n = read(file).split('\n').findIndex((l) => l.includes(text));
    if (n < 0) throw new Error(`${file} no longer holds: ${text}`);
    return [k, `${file}#L${n + 1}`];
  }));
}
if (process.argv[1] === new URL(import.meta.url).pathname) {
  mkdirSync(new URL('docs/engine/', root), { recursive: true });
  for (const f of ['rule', 'reader']) writeFileSync(new URL(`docs/engine/${f}.js`, root), engineFile(f));
  const data = JSON.stringify({ ...webData(), code: codeLinks() });
  writeFileSync(new URL('docs/data.json', root), data);
  console.log(`docs/data.json ${Math.round(data.length / 1024)} KB`);
}
