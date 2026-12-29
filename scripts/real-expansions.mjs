// Finds US recalls that were widened later. Data: CPSC Recall Retrieval API (US government work).
//   node scripts/real-expansions.mjs [folder for the downloaded years]
// Step 1 downloads every recall since 2010. Step 2 picks candidates by their words. Step 3 keeps the ones a reader accepted in data/cpsc/read_by_hand.txt
// and stops if a quoted number is not in the notice. Step 4 counts again in another way.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
const dir = process.argv[2] ?? '.cache/cpsc'; mkdirSync(dir, { recursive: true });
const here = new URL('../', import.meta.url); const API = 'https://www.saferproducts.gov/RestWebServices/Recall?format=json';
const FROM = 2010, TO = 2026; const all = new Map();
for (let y = FROM - 4; y <= TO; y++) {
  const file = `${dir}/${y}.json`;
  if (!existsSync(file)) writeFileSync(file, await (await fetch(`${API}&RecallDateStart=${y}-01-01&RecallDateEnd=${y}-12-31`)).text());
  for (const r of JSON.parse(readFileSync(file, 'utf8'))) all.set(String(r.RecallNumber).trim().replace('-', ''), r);
}
const one = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const units = (r) => one(r.Products.map((p) => p.NumberOfUnits ?? '').join(' ')); const day = (r) => r.RecallDate.slice(0, 10);
const text = (r) => one([r.Title, r.Description, units(r), ...['Injuries', 'Hazards', 'Remedies', 'Retailers'].flatMap((k) => r[k].map((x) => x.Name))].join(' '));
const WORDS = /\b(expand|expands|expanded|expanding|expansion|extends? (?:the |its )?recall|extended recall|re-?announc\w*|re-?issu\w*|re-?recall\w*|recall (?:again|to include)|additional (?:\w+ ){0,3}(?:recalled|units|models)|second recall|previous(?:ly)? (?:\w+ ){0,2}recall\w*|(?:prior|earlier|original|first|initial) (?:\w+ ){0,1}recall\w*|recalled (?:previously|earlier|in (?:\w+ )?(?:19|20)\d\d)|(?:was|were|been) (?:previously |first |originally )?recalled in|added to (?:the )?recall|recall number|adds? \w+ (?:\w+ )?to recall)\b/i;
const since = [...all].filter(([, r]) => day(r) >= `${FROM}-01-01`); const candidates = since.filter(([, r]) => WORDS.test(text(r)));
const recalls = readFileSync(new URL('data/cpsc/read_by_hand.txt', here), 'utf8').split('\n').filter((l) => l && !l.startsWith('#')).map((l) => {
  const [n, prior, kinds, added, basis, quote, before, after] = l.split('|'); const r = all.get(n), p = all.get(prior);
  if (!r || !p) throw new Error(`${n} or ${prior} is not in the data`); if (day(p) >= day(r)) throw new Error(`${n} is not later than ${prior}`);
  const [, from, words] = /^@(\d+) (.*)$/.exec(quote) ?? [null, n, quote];
  if (!text(all.get(from)).toLowerCase().includes(words.toLowerCase())) throw new Error(`${n}: the notice does not say "${words}"`);
  if (!/expan|extend|added to the recall/i.test(text(r))) throw new Error(`${n} does not call itself wider`);
  return { number: n, date: day(r), title: one(r.Title), url: r.URL, kinds: kinds.split(','), before, after, units_text: units(r), units_added: added === '-' ? null : Number(added), units_basis: basis, units_quote: words, ...(from === n ? {} : { units_quote_from: from }),
    earlier: { number: prior, date: day(p), title: one(p.Title), url: p.URL, units_text: units(p) } };
}).sort((a, b) => (a.date < b.date ? -1 : 1));
if (new Set(recalls.map((r) => r.number)).size !== recalls.length) throw new Error('A notice is listed twice');
const missing = recalls.filter((r) => !candidates.some(([n]) => n === r.number)); if (missing.length) throw new Error('Accepted, but not a candidate');
const kept = new Set(recalls.map((r) => r.number));
const passed = { announced_again: [], related_but_not_called_wider: [], other_use_of_the_word: [] };
for (const [n, r] of candidates) if (!kept.has(n)) (/re-?announc/i.test(r.Title) ? passed.announced_again : /previous(?:ly)? (?:\w+ ){0,2}recall|(?:prior|original|first|earlier) recall|(?:was|were|been) (?:\w+ )?recalled in|\(\d[\d,]* .{0,40}recalled/i.test(text(r)) ? passed.related_but_not_called_wider : passed.other_use_of_the_word).push(n);
const sum = (b) => recalls.filter((r) => b.includes(r.units_basis)).reduce((s, r) => s + r.units_added, 0); const count = (f) => recalls.filter(f).length;

// Second count. Titles only, with no list made by hand.
const titled = since.filter(([, r]) => /\b(expands?|expanded|expansion|extends) (?:\w+ ){0,6}?(?:recall|recalls)\b|\brecall(?:s)? (?:\S+ ){0,8}?(?:expansion|expanded)\b|recall to include/i.test(r.Title)).map(([n]) => n);
// And the numbers read out of each notice by pattern instead of by a reader.
const num = (s) => { const m = /([\d,.]*\d)( million)?/i.exec(s); return Math.round(Number(m[1].replace(/,/g, '')) * (m[2] ? 1e6 : 1)); };
const again = recalls.filter((r) => r.units_basis === 'stated').map((r) => { const own = /(?:adding|additional|about)\s+([\d,.]+\d(?: million)?)\s+(?:additional |2021 |SULTAN|units|Cpzzkq|recalled steps)(?! ?(?:were )?previously| ?were)/i.exec(r.units_quote); return [r.number, own ? num(own[1]) : num(r.units_text), r.units_added]; });
const off = again.filter(([, a, b]) => a !== b);
const out = { source: 'US Consumer Product Safety Commission, Recall Retrieval API. US government work.', api: API, downloaded: '2026-12-29', covers: { from: `${FROM}-01-01`, to: since.map(([, r]) => day(r)).sort().at(-1), recalls: since.length }, how: 'Notices since 2010 were picked by words such as expand, extend and previously recalled. Claude read the title, the unit line and the matching sentences of each, not always the whole notice, and kept it only if it says itself that an earlier recall got wider. A script checks that every quoted number is in the notice. Units are added up only where the notice says they are additional. Notices worded differently are missed. The labels under read_and_left_out were given by word patterns.', read_by: 'Claude (AI agent). No person at CPSC or the companies has checked this list.',
  headline: { widened: recalls.length, units_stated_as_added: sum(['stated']), notices_that_state_it: count((r) => r.units_basis === 'stated') },
  counts: { candidates_by_words: candidates.length, widened: recalls.length, by_kind: { range: count((r) => r.kinds.includes('range')), models: count((r) => r.kinds.includes('models')), remedy: count((r) => r.kinds.includes('remedy')) }, by_basis: Object.fromEntries(['stated', 'apart', 'smaller', 'not_stated'].map((b) => [b, { notices: count((r) => r.units_basis === b), units: b === 'not_stated' ? null : sum([b]) }])) },
  second_count: { by_title_only: titled.length, in_title_not_in_list: titled.filter((n) => !kept.has(n)), in_list_not_in_title: [...kept].filter((n) => !titled.includes(n)), units_read_by_pattern: again.reduce((s, x) => s + x[1], 0), units_that_differ: off },
  remedy_only: [{ number: '24028', date: day(all.get('24028')), title: one(all.get('24028').Title), url: all.get('24028').URL, before: 'Free repair', after: 'Free repair, a replacement range or a refund', note: 'Same products, wider choice. Not in the count above.', earlier: { number: '23107', date: day(all.get('23107')), url: all.get('23107').URL } }],
  left_out_although_the_title_says_so: { 14106: 'The units were already in the earlier recall. The danger is a different one.', 24028: 'Only the remedy grew. Listed under remedy_only.', 27150: 'The VIN range is the same as in the earlier notice.' },
  recalls, read_and_left_out: passed };
writeFileSync(new URL('data/real_expansions.json', here), JSON.stringify(out, null, 1));
console.log(JSON.stringify({ ...out.headline, ...out.counts, second_count: out.second_count, left_out: Object.fromEntries(Object.entries(passed).map(([k, v]) => [k, v.length])) }, null, 1));
