// One time: fill a datapack for the live desk with the store as it was before the recall grew. Uses no conversation turns.
// MEKO_URL and MEKO_TOKEN as usual. Prints the settings the Worker needs.
import { Meko } from '../src/meko.ts';
import { DOCS, NOTES, OLD_FACT } from '../src/world.ts';
const m = new Meko(); const datapack = await m.openDatapack('who-did-we-tell-live'); const c = await m.conversation('recall_clerk', 'seed', 'Set up the live desk');
const have = await m.listMemories(c, 'recall_clerk'); const seeds: Record<string, string> = {};
for (const text of [OLD_FACT, ...NOTES]) seeds[have.find((x) => x.text === text)?.id ?? await m.addMemory({ conversation: c, agent: 'recall_clerk', text, meta: { kind: text === OLD_FACT ? 'fact' : 'note' } })] = text === OLD_FACT ? 'fact' : 'memory';
const fact = Object.keys(seeds).find((k) => seeds[k] === 'fact')!; if (!have.some((x) => x.id === fact)) await m.promote(c, 'recall_clerk', [fact]);
for (const [filename, text] of Object.entries(DOCS)) await m.uploadDocument({ conversation: c, filename, text });
const found = await m.search({ conversation: c, agent: 'store_chat', query: 'Heater recall: which build weeks are recalled, returns policy, customer care rules', limit: 20 });
for (const h of found.hits) if (h.kind === 'document') seeds[h.id] = 'document';
console.log(JSON.stringify({ datapack, seeds, used: m.used, found: found.hits.map((h) => [h.id, h.kind, h.text.slice(0, 50)]) }, null, 1));
