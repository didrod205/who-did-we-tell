// Prepares docs/ for GitHub Pages: the decision code with its types stripped, a smaller copy of the saved run, and line numbers for the code links.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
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
    people: people.map(slim), verdicts: end.verdicts, memories: end.memories, stories, traces, texts, after: end.answers.filter((a) => a.id.startsWith('after')).map(slim), report: s.report,
    withdrawn: end.memories.find((m) => m.kind === 'withdrawn'), refusals: s.stages.returned.refusals, second: secondRound(s), learning: s.learning, told_sql: read('src/desk-db.ts').match(/export const TOLD = `\n([\s\S]*?)`;/)[1], lesson_test: JSON.parse(read('data/lesson_test.json')) };
}
/** The second change: who was asked first, what came back, and where each of the 40 ended up. */
function secondRound(s) {
  const { rows, old_fact_tries, ...r } = s.second; const st = s.stages.second;
  const verdict = new Map(st.verdicts.filter((v) => v.change === r.change).map((v) => [v.answer, v]));
  const people = rows.map((x) => { const turns = st.answers.filter((a) => a.session === x.session); const v = verdict.get(turns.find((a) => a.is_last).id); return { ...x, name: turns[0].name, channel: turns[0].channel, day: turns[0].day, bucket: v?.bucket ?? 'never_shown', why: v?.why ?? null, draft: v?.draft ?? null, turns: turns.map((a) => ({ id: a.id, said: a.said, reply: a.reply })) }; });
  return { ...r, lesson_text: st.memories.find((m) => m.kind === 'lesson').text, new_fact: st.changes.find((c) => c.id === r.change).new_text, people };
}
/** The real recalls, for the screen: the count, the list, and the 14 cases written out as rules. */
export function recallData() {
  const { recalls, headline, counts, covers, source, downloaded, read_by, remedy_only } = JSON.parse(read('data/real_expansions.json'));
  return { source, downloaded, read_by, covers, headline, counts, remedy_only, recalls, cases: JSON.parse(read('data/cpsc/rules.json')).cases, measured: JSON.parse(read('data/real_measure.json')) };
}
const LINKS = {
  answer: ['src/engine.ts', 'const messageId = await this.meko.addTurn({ conversation, agent: agent.id'], search: ['src/engine.ts', 'const found = await this.meko.search('],
  remember: ['src/engine.ts', 'async remember('], promote: ['src/engine.ts', 'async promote(id'], document: ['src/engine.ts', 'await this.meko.retireDocument('],
  trace: ['src/meko.ts', 'async trace('], artifact: ['src/engine.ts', "filename: `recall-notice-"], resume: ['src/engine.ts', 'const restored = await this.restore('],
  tokens: ['src/meko.ts', 'async trackTokens('], learnings: ['src/meko.ts', 'async learnings('], lineage: ['src/db.ts', 'export const LINEAGE'],
  compare: ['src/rule.ts', 'export function compare('], copies: ['src/engine.ts', 'async findCopies('], retire: ['src/engine.ts', 'async replaceFact('], approve: ['src/engine.ts', 'async reviewDraft('], withdrawn: ['src/engine.ts', 'async refuseOldFact('], lesson: ['src/engine.ts', 'async proposeLesson('], live: ['worker/desk.ts', 'async function ask('], find: ['worker/desk.ts', 'async function find('],
  change: ['worker/desk.ts', 'async function change('], again: ['worker/desk.ts', 'async function again('], teach: ['worker/desk.ts', 'async function teach('], file: ['worker/desk.ts', 'async function approve('], told: ['src/desk-db.ts', 'export const TOLD'], apart: ['src/desk-db.ts', 'const OWNED'], items: ['src/items.ts', 'export async function readItem('],
};
export function codeLinks() {
  return Object.fromEntries(Object.entries(LINKS).map(([k, [file, text]]) => {
    const n = read(file).split('\n').findIndex((l) => l.includes(text));
    if (n < 0) throw new Error(`${file} no longer holds: ${text}`);
    return [k, `${file}#L${n + 1}`];
  }));
}
export const ENGINE = ['rule', 'reader', 'live', 'change'];
/** Every file the page loads carries the same version, made from what is in them. A browser that kept an old file asks for the new one. */
const SCRIPTS = ['app.js', 'how.js', 'ui.js', 'live.js', 'recheck.js', ...ENGINE.map((f) => `engine/${f}.js`)];
export function pageVersion() {
  const h = createHash('sha256'); for (const f of ['app.css', 'data.json', 'recalls.json', ...SCRIPTS]) h.update(read(`docs/${f}`));
  return h.digest('hex').slice(0, 10);
}
export function indexPage(html, v) {
  const map = JSON.stringify({ imports: Object.fromEntries(SCRIPTS.map((f) => [`./${f}`, `./${f}?v=${v}`])) });
  return html.replace(/<script type="importmap">[\s\S]*?<\/script>/, `<script type="importmap">${map}</script>`)
    .replace(/href="app\.css[^"]*"/, `href="app.css?v=${v}"`).replace(/src="app\.js[^"]*"/, `src="app.js?v=${v}"`);
}
if (process.argv[1] === new URL(import.meta.url).pathname) {
  mkdirSync(new URL('docs/engine/', root), { recursive: true });
  for (const f of ENGINE) writeFileSync(new URL(`docs/engine/${f}.js`, root), engineFile(f));
  const data = JSON.stringify({ ...webData(), code: codeLinks() });
  writeFileSync(new URL('docs/data.json', root), data);
  writeFileSync(new URL('docs/recalls.json', root), JSON.stringify(recallData()));
  writeFileSync(new URL('docs/index.html', root), indexPage(read('docs/index.html'), pageVersion()));
  console.log(`docs/data.json ${Math.round(data.length / 1024)} KB`);
}
