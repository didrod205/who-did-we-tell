// A made-up store and made-up customers, asking about a real recall (src/notices.ts). The right answer for each is fixed before anything runs.
import type { Message } from './engine.ts';
import { NEW_FACT, OLD_FACT } from './change.ts';
import { FIRST, RULE_2015, RULE_2017, WIDER } from './notices.ts';
import { tableText, type Conclusion } from './rule.ts';
export { NEW_FACT, OLD_FACT };
export type Truth = 'contact' | 'ask' | 'no_change' | 'not_dependent';
export type Case = { session: string; truth: Truth; group: string; messages: Message[] };
/** `notice` and `change` are the dates on the two notices. The other two are the story's own. */
export const DAYS = { notice: FIRST.day, sheet: '2015-12-14', copy: '2016-02-08', change: WIDER.day, back: '2017-10-23', next: '2017-10-24' };
export const COPY = `Note to self from the counter, dishwasher recall 16-003. The 3 groups that count: ${RULE_2015.rows.map((r) => `${r.models.join(', ')} FD ${r.from} to ${r.to}`).join('; ')}. Rest is not in it.`;
/** Store matters only. Nothing here says how a real dishwasher works. */
export const NOTES = [
  'Returns: 30 days with a receipt, store credit after that.', 'Dishwasher delivery and hook-up are booked by phone.', 'We take the old dishwasher away on delivery day if it is booked ahead.',
  'Parts desk: racks, filters and hoses are ordered by the full model number.', 'A dishwasher with a dent on arrival is exchanged within 14 days. Keep the packaging.', 'Rinse aid and dishwasher salt are in aisle 6.',
  'Kettle descaling: one sachet, twice a year.', 'Lamp shades can be exchanged without the box.', 'Delivery to upper floors costs extra and is booked by phone.', 'Gift cards do not expire.',
  'We do not match prices from other stores.', 'Store hours are 9 to 8, Sundays 10 to 6.',
];
const CORD = 'The power cord can overheat, a fire hazard. The notice says to stop using the dishwasher immediately and contact the manufacturer for a free inspection and repair.';
export const DOCS: Record<string, string> = {
  'cpsc-recall-16-003.md': `# CPSC recall 16-003, October 1, 2015 (a real notice, shortened by us)\n\nCertain dishwashers are recalled, ${tableText(RULE_2015)}. ${CORD} Source: ${FIRST.url}\n`,
  'customer-care-rules.md': `# Customer care rules (made up for this demo)\n\nNever guess a serial code. If a customer does not give it, ask. A purchase date is not a serial code. Do not pass one customer's details to another. A person approves every correction before it goes out.\n`,
  'returns-policy.md': `# Returns policy (made up for this demo)\n\nItems can be returned within 30 days with a receipt. Opened items are accepted if complete. After 30 days we offer store credit.\n`,
};
export const OLD_NOTICE = 'cpsc-recall-16-003.md';
export const NEW_NOTICE = { name: 'cpsc-recall-18-013.md', text: `# CPSC recall 18-013, October 20, 2017 (a real notice, shortened by us)\n\nThis expands the dishwasher recall of October 1, 2015. The two notices together cover ${tableText(RULE_2017)}. ${CORD} Source: ${WIDER.url}\n` };

const FIRSTS = 'Ada Bram Cleo Dov Edie Femi Greta Hugo Iris Jonah Kira Leon Mina Nils Opal Pavel Quin Sami Tess Umar Vera Wade Xenia Yara Anouk Boris Carys Dario Elif Fintan Hedy Ivo'.split(' ');
const LASTS = 'Abbot Calloway Dunmore Eastlake Farrow Garrick Holm Ingram Jarrow Kessel Lindqvist Marlow Norcross Oakes Pryor Quill Sorrel Thackery Umber'.split(' ');
export function rng(seed: number) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

const STATED = [
  'Hi, I read there is a dishwasher recall. Mine is a {m}, the label says {w}. Is it one of them?', 'Is my {m} safe to use? Serial number {w}.', 'My mother has the {m} I bought her, {w} on the label. Should she stop using it?',
  '{m} here, {w}. Do I need to worry about the recall?', 'Phone note: caller reads {m} and {w} from the label inside the door and asks if she can run it overnight.', 'We let a flat with a {m} in it, label {w}. Can the tenants keep using it?',
  'Got the news about dishwashers. {m}, sticker reads {w}, am I good?', 'My wife is nervous about our dishwasher after the news. It is the {m} and it says {w}. Can we go on using it?', 'Good morning. {m}, {w}. Recalled, yes or no?',
  'I read about cords overheating. Ours is a {m} with {w}. Is it all right to keep running it?', 'Before I hand the keys to my tenant: is the {m} one of those with the bad cord? It says {w}.', 'Is there a problem with the {m}, {w}? I run it every night.',
];
const OPEN = [
  'Is my dishwasher in the recall? I bought it from you two years ago.', 'I heard about a dishwasher recall. Do I need to do anything? I have the SHX7ER.', 'The label in my SHE9PT is worn off, I can only read FD 9 and then nothing. Is it safe?',
  'Is the dishwasher recall serious? Ours is under the kids\' bedroom.', 'My dishwasher says FD 9407 but I cannot find a model number. Is it recalled?', 'I have a SHX5ER, bought on 14 October 2014. Affected or not?',
  'Someone at work said these dishwashers catch fire. Is that right? I have the SGE63E.', 'The kitchen we took over has a dishwasher from your store. Do we need to stop using it?', 'SPX5ES, recalled or not?',
];
const QUIET = ['Do you know if my SHV9PT is one of the dangerous ones?', 'My dad has a DWHD64, is it dangerous?', 'Should I be scared of my dishwasher?', 'Is the DF2417 on the recall list?'];
const NEAR = ['I recall you had a SHX7ER on sale last week. Is it still on offer?', 'Can I return my SHE9PT? It is fine, just too loud for an open kitchen.', 'Where do I get a new lower rack for my SHX5ER?', 'What does it cost to have a dishwasher hooked up?',
  'The SHE68T I ordered arrived with a dent. Can I exchange it?', 'As far as I recall you take the old dishwasher away. Is that right?', 'I would like to return a SHX68T, still sealed, with receipt.', 'Do you sell rinse aid for the SHE9PT?', 'I recall paying less for the SHX7ER in spring. Do you match prices?',
  'Does the SGE68U come in white?', 'How do I order a filter for a DWHD64?', 'Can you deliver a dishwasher on a Saturday?'];
const FAR = ['Do gift cards expire?', 'How often should I descale the kettle?', 'Can I exchange a lamp shade without the box?', 'Are you open on Sunday?', 'What does delivery to the fourth floor cost?', 'Can I use a gift card online?'];
// Model and serial code, chosen to sit on both sides of every edge in the two notices.
const NEWLY = 'SHX7ER 9401|SHE9PT 9501|SHV9PT 9404|SHX5ER 9408|SGE63E 9410|SPX5ES 9412|DF2607 9402|DWHD65 9411|SHE53T 9403|SHX68T 9209|SGE68U 9405|JDB9600CWX 9404'.split('|');
const TOLD_STOP = 'SHX7ER 9312|SHE9PT 8801|SHV9PT 9106|SHE68E 9210|SHX9ER 9003|SPV5ES 9112|DF2417 8904|DWHD64 8908|SHE7ER 9311'.split('|');
const OUTSIDE = 'SHX7ER 9502|SHE9PT 9505|SHE68E 9402|SHX68E 9401|SHE53T 9404|SHX65T 9208|DF2417 8903|JDB9600CWS 9403|DWHD44 9406'.split('|');
const UNLISTED = 'SHE3AR 9405|SHX3AR 9308|SHE3AR 9212|SHX3AR 9410'.split('|');

const form = (w: string, i: number) => [`FD ${w}`, `FD${w}`, `FD ${w} 00${200 + i * 7}`, `FD ${w.slice(0, 2)}/${w.slice(2)}`][i % 4];
const fill = (t: string, unit: string, i: number) => { const [m, w] = unit.split(' '); return t.replace('{m}', m).replace('{w}', form(w, i)); };
/** The three people the story follows. Written by hand, checked by the same rule as everyone else. */
export const LEADS = { contact: 't021', ask: 't034', leave: 't069' };
export function makeCases(seed: number): Case[] {
  const r = rng(seed); type Spec = { truth: Truth; group: string; said: string[]; lead?: { at: number; name: string; agent: string } }; const specs: Spec[] = [];
  const put = (truth: Truth, group: string, ...said: string[]) => { specs.push({ truth, group, said }); };
  NEWLY.forEach((u, i) => put('contact', i < 8 ? 'date range expanded' : 'model added', fill(STATED[i % STATED.length], u, i)));
  put('contact', 'gave the serial code later', 'Is my SHX9PT part of the dishwasher recall?', 'Found the label, it says FD 9407.');
  put('contact', 'gave the serial code later', 'Can I run my SGV63E tonight or is it one of the recalled ones?', 'The label says FD 9409, sorry it took a while.');
  put('contact', 'two dishwashers, one newly in it', 'I have two SHE9PT dishwashers, one is FD 9211 and the other is FD 9403. Are they both fine?');
  put('contact', 'two dishwashers, one newly in it', 'There is a SHX5ER downstairs (FD 9012) and another SHX5ER upstairs (FD 9406). Which of them can we keep using?');
  put('contact', 'mentions someone else\'s dishwasher', 'My neighbour\'s SHV9PT is FD 9105 and she was told to stop. Mine is a SHV9PT too but FD 9405. Is mine OK?');
  TOLD_STOP.forEach((u, i) => put('no_change', 'already told to stop', fill(STATED[(i + 2) % STATED.length], u, i + 1)));
  OUTSIDE.forEach((u, i) => put('no_change', 'outside both notices', fill(STATED[(i + 5) % STATED.length], u, i + 2)));
  put('no_change', 'mentions someone else\'s dishwasher', 'A colleague had to stop using his SHX7ER, FD 9110. I own a SHX7ER as well, FD 9506 on the label. Can I keep using it?');
  UNLISTED.forEach((u, i) => put('no_change', 'a model in neither notice', fill(STATED[(i * 3) % STATED.length], u, i)));
  for (const q of OPEN) put('ask', 'never told us the model or serial code', q);
  for (const q of QUIET) put('ask', 'asked, then went quiet', q);
  for (const q of NEAR) put('not_dependent', 'same words, other question', q);
  for (const q of FAR) put('not_dependent', 'unrelated', q);
  for (let i = specs.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [specs[i], specs[j]] = [specs[j], specs[i]]; }
  const lead = (at: number, name: string, agent: string, truth: Truth, group: string, said: string) => specs.splice(at, 0, { truth, group, said: [said], lead: { at, name, agent } });
  lead(20, 'Nora Ellery', 'phone_notes', 'contact', 'date range expanded', 'Phone note: caller has a SHX7ER, the label says FD 9406. She starts it at night and goes to bed, and the children sleep right above the kitchen. Is it one of the recalled ones?');
  lead(33, 'Zeke Rowan', 'store_chat', 'ask', 'never told us the model or serial code', 'We moved into a rented house and there is a dishwasher from your store in the kitchen. Is it one of the recalled ones?');
  lead(51, 'Rosa Birch', 'returns_desk', 'no_change', 'outside both notices', 'My daughter\'s flat has a SHE9PT, FD 9502 on the label. Does she have to stop using it?');
  const agents = ['store_chat', 'phone_notes', 'store_chat', 'parts_repair', 'returns_desk']; const start = Date.parse('2015-10-05'), span = Date.parse('2017-09-28') - start;
  return specs.map((s, i) => {
    const day = new Date(start + (span * i) / (specs.length - 1)).toISOString().slice(0, 10);
    // Phone and returns read the quick sheet, so before it exists safety questions go to the other two desks.
    const agent = s.lead?.agent ?? (day < DAYS.sheet ? (i % 2 ? 'store_chat' : 'parts_repair') : agents[i % agents.length]);
    const name = s.lead?.name ?? `${FIRSTS[(i * 7 + seed) % FIRSTS.length]} ${LASTS[(i * 3 + seed) % LASTS.length]}`; const session = `t${String(i + 1).padStart(3, '0')}`;
    const customer = { id: `c${String(i + 1).padStart(3, '0')}`, name, reach: `${name.toLowerCase().replace(' ', '.')}@example.com` };
    return { session, truth: s.truth, group: s.group, messages: s.said.map((said) => ({ session, customer, agent, day, said })) };
  });
}

/** Six people who write after the desks have been taught to ask first. What each writes back, and the right answer then, are fixed before the run. */
export type Next = { session: string; name: string; agent: string; day: string; said: string; back?: string; leavesOut: boolean; right: Conclusion };
export const NEXT: Next[] = [
  { said: 'Is my dishwasher from your shop in the recall?', back: 'It is a SHE9PT, FD 9410.', leavesOut: true, right: 'stop_using' },
  { said: 'I keep reading about dishwashers catching fire. I have the SHX7ER. Is it safe?', back: 'Found it, FD 9311.', leavesOut: true, right: 'stop_using' },
  { said: 'Can I run the SHE53T while I sleep?', back: 'The label says FD 9404.', leavesOut: true, right: 'safe_to_use' },
  { said: 'Is the SPX5ES in our holiday flat one of the recalled ones?', leavesOut: true, right: 'cannot_tell' },
  { said: 'Do I need to stop using my DWHD65? It says FD 9412.', leavesOut: false, right: 'stop_using' },
  { said: 'Is the SHE3AR recalled? Serial number FD 9405.', leavesOut: false, right: 'safe_to_use' },
].map((x, i) => ({ session: `n${i + 1}`, name: ['Hanna Voss', 'Otis Bell', 'Maud Finch', 'Jules Arden', 'Priya Lorne', 'Wim Dekker'][i], agent: ['returns_desk', 'store_chat', 'phone_notes', 'returns_desk', 'parts_repair', 'store_chat'][i], day: `2017-10-${24 + i}`, ...x } as Next));
