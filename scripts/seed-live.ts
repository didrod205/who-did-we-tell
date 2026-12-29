// One time: fill a datapack for the live desk with the store as it was before the recall grew. Uses no conversation turns.
// MEKO_URL and MEKO_TOKEN as usual. Prints the settings the Worker needs. `node scripts/seed-live.ts prompt <file>` later saves one search as a test prompt.
import { readFileSync, writeFileSync } from 'node:fs';
import { Meko } from '../src/meko.ts'; import { DOCS, NOTES, OLD_FACT } from '../src/world.ts'; import { NEXT_ASKS } from '../worker/desk.ts';
const NAME = 'who-did-we-tell-dishwashers'; const m = new Meko(); const datapack = await m.openDatapack(NAME); const c = await m.conversation('recall_clerk', 'seed', 'Set up the live desk');
if (process.argv[2] === 'prompt') {
  const f = process.argv[3], s = JSON.parse(readFileSync(f, 'utf8')); const log = await m.loggedSearch(c, NEXT_ASKS); console.log('log', !!log);
  if (log) { const r = await m.replaySearch(c, { log }); console.log(r); if (r.prompt) writeFileSync(f, JSON.stringify({ ...s, prompt: r.prompt }, null, 1)); } process.exit(0);
}
const have = await m.listMemories(c, 'recall_clerk'); const seeds: Record<string, string> = {};
for (const text of [OLD_FACT, ...NOTES]) seeds[have.find((x) => x.text === text)?.id ?? await m.addMemory({ conversation: c, agent: 'recall_clerk', text, meta: { kind: text === OLD_FACT ? 'fact' : 'note' } })] = text === OLD_FACT ? 'fact' : 'memory';
const fact = Object.keys(seeds).find((k) => seeds[k] === 'fact')!; if (!have.some((x) => x.id === fact)) await m.promote(c, 'recall_clerk', [fact]);
for (const [filename, text] of Object.entries(DOCS)) await m.uploadDocument({ conversation: c, filename, text });
// Documents are matched to their file by their own words, because a search returns them in any order.
const docs: Record<string, string> = {}; const found = [];
for (const [filename, text] of Object.entries(DOCS)) { const r = await m.search({ conversation: c, agent: 'store_chat', query: text.split('\n')[0].slice(2), limit: 20 }); for (const h of r.hits) if (h.kind === 'document') { seeds[h.id] = 'document'; const [name] = Object.entries(DOCS).find(([, t]) => h.text.includes(t.split('\n')[0].slice(2, 40)))!; docs[h.id] = name; } found.push(...r.hits.filter((h) => h.kind === 'document').map((h) => [h.id, docs[h.id], h.text.length])); void filename; }
await m.search({ conversation: c, agent: 'returns_desk', query: NEXT_ASKS, limit: 6 }); // the search that a visitor's lesson is later tried on
writeFileSync(process.argv[2], JSON.stringify({ datapack, seeds, docs }, null, 1)); console.log(datapack, Object.keys(seeds).length, m.used, found); process.exit(0);
