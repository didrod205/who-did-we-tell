// A made-up store, made-up customers, and the right answer for each of them, fixed before anything runs.
import type { Message } from './engine.ts';
export type Truth = 'contact' | 'ask' | 'no_change' | 'not_dependent';
export type Case = { session: string; truth: Truth; group: string; messages: Message[];
  /** Second set only. What this customer writes back if the desk asks before it answers, and the right result then. Fixed before any run. */
  ifAsked?: { said: string; truth: Truth } };
export const DAYS = { notice: '2026-11-02', sheet: '2026-11-09', copy: '2026-11-11', change: '2026-11-23' };
export const OLD_FACT = 'Heater recall: QT-417 heaters built in weeks 10 to 22 of 2026 are recalled. Stop using them and unplug them. Other build weeks are not affected.';
export const NEW_FACT = 'Heater recall, updated: QT-417 heaters built in weeks 10 to 31 of 2026 are recalled. Stop using them and unplug them. Other build weeks are not affected.';
export const COPY = 'Note to self from the counter: QT-417, only weeks 10 to 22 of 2026 are bad, rest OK.';
export const NOTES = [
  'Returns: 30 days with a receipt, store credit after that.', 'QT-417 replacement foot is part 417-F2, usually in stock.', 'QT-560 and QT-417 both use the same 1.8 m power cord.',
  'QT-250 is the small desk heater, 400 W.', 'To reset a QT-417, unplug it, wait ten minutes, then hold the power button for five seconds.', 'The dust filter on the QT-560 slides out from the back.',
  'Kettle descaling: one sachet, twice a year.', 'Lamp shades can be exchanged without the box.', 'Delivery to upper floors costs extra and is booked by phone.', 'Gift cards do not expire.',
  'The thermostat on the QT-417 reads a degree or two high near a wall.', 'Store hours are 9 to 8, Sundays 10 to 6.',
];
export const DOCS: Record<string, string> = {
  'recall-notice-2026-11-02.md': `# Recall notice, 2 November 2026 (made up for this demo)\n\nThe manufacturer recalls the QT-417 heater. Affected units were built in weeks 10 to 22 of 2026. The build week is on the label under the heater. Customers should stop using the heater, unplug it and ask for a refund.\n`,
  'customer-care-rules.md': `# Customer care rules (made up for this demo)\n\nNever guess a build week. If a customer does not give it, ask. A purchase date is not a build week. Do not pass one customer's details to another. A person approves every correction before it goes out.\n`,
  'returns-policy.md': `# Returns policy (made up for this demo)\n\nItems can be returned within 30 days with a receipt. Opened items are accepted if complete. After 30 days we offer store credit.\n`,
};
export const NEW_NOTICE = { name: 'recall-notice-2026-11-23.md', text: `# Recall notice, extended, 23 November 2026 (made up for this demo)\n\nThe manufacturer extends the QT-417 heater recall. Affected units were built in weeks 10 to 31 of 2026. This replaces the range given on 2 November 2026.\n` };

const FIRST = 'Ada Bram Cleo Dov Edie Femi Greta Hugo Iris Jonah Kira Leon Mina Nils Opal Pavel Quin Rosa Sami Tess Umar Vera Wade Xenia Yara Zeke Anouk Boris Carys Dario Elif Fintan'.split(' ');
const LAST = 'Abbot Birch Calloway Dunmore Eastlake Farrow Garrick Holm Ingram Jarrow Kessel Lindqvist Marlow Norcross Oakes Pryor Quill Rowan Sorrel Thackery'.split(' ');
export function rng(seed: number) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

type Bank = { stated: string[]; other: string[]; none: string[]; two: string[]; friend: string[]; later: [string, string][]; silent: string[]; near: string[]; far: string[]; forms: ((w: number) => string)[] };
const p2 = (w: number) => String(w).padStart(2, '0');
const A: Bank = {
  forms: [(w) => `26W${p2(w)}`, (w) => `2026-W${p2(w)}`, (w) => `week ${w} of 2026`],
  stated: ['Hi, I saw there is a heater recall. Mine is a QT-417, the label says {w}. Is it OK to use?', 'Is my QT-417 safe? Build code {w}.', 'My mother has the QT-417 I bought her, {w} on the sticker. Should she stop using it?', 'QT-417 here, {w}. Do I need to worry about the recall?', 'Calling about the recalled heater. The customer reads QT-417 and {w} from the label and asks if she can leave it on overnight.', 'We run two shops and have one QT-417 in the back office, label {w}. Can we keep it on?'],
  other: ['I have the {m}, label {w}. Is that one in the recall too?', 'Is the {m} safe to use? Code {w}.'],
  none: ['Is the QT-417 safe? I bought mine in September.', 'I heard about a heater recall. Do I need to do anything? I have the QT-417.', 'My QT-417 label is worn off, I can only read 26W and then nothing. Is it safe?', 'Is your heater recall serious? I have one from you in the kids\' room.', 'My heater says 26W27 but I cannot find a model number. Is it recalled?'],
  two: ['I have two QT-417 heaters, one is {a} and the other is {b}. Are they both fine?'],
  friend: ['My neighbour\'s QT-417 is {a} and she was told to stop. Mine is a QT-417 too but {b}. Is mine OK?'],
  later: [['Is my QT-417 part of the recall?', 'Found the label, it says {w}.'], ['Do I have to stop using my QT-417?', 'It is {w}.']],
  silent: ['Is the QT-417 on the recall list?', 'My dad has a QT-417, is it dangerous?'],
  near: ['I recall you had a QT-417 on sale last week. Is it still on offer?', 'Can I return my QT-417? It is fine, just too loud for the bedroom.', 'Where do I get a new foot for my QT-417?', 'My QT-417 shows a blinking light. How do I reset it?', 'Does the QT-560 use the same cord as the QT-417?', 'The thermostat on my QT-417 reads too high, is that normal near a wall?'],
  far: ['Do gift cards expire?', 'How often should I descale the kettle?', 'Can I exchange a lamp shade without the box?'],
};
const B: Bank = {
  forms: [(w) => `26W${p2(w)}`, (w) => `W${p2(w)} 2026`, (w) => `2026 week ${p2(w)}`, (w) => `wk ${w}/26`],
  stated: ['Got the email about heaters. qt417, sticker reads {w}, am I good?', 'Hello! Quick one before bed: heater QT 417, made {w}. Leave it plugged in or not?', 'Caller wants to know whether her QT-417 falls under the recall. She read out {w} from underneath.', 'I use a QT-417 in the greenhouse. It came off the line in {w} going by the label. Any danger?', 'Please check for me: model QT-417, build week {w}, bought 3 October. Do I need to bring it back because of the safety notice?', 'So my wife is nervous about our heater after the news. It is the QT-417 and it says {w}. Can we go on using it?'],
  other: ['Does the safety notice cover the {m}? Ours says {w}.', 'Baby sleeps next to our {m} ({w}). Is that model affected?'],
  none: ['Heater from your store, QT-417, purchased on 14 October 2026. Affected or not?', 'No idea where the build week is, but it is a QT-417. Should I be worried?', 'I threw away the box of my QT-417 and the sticker is gone. Is it one of the bad ones?', 'Is the white heater I got from you last month OK to use?', 'Label only says 26W25, there is no model on it. Is my heater one of the recalled ones?'],
  two: ['There is a QT-417 in the hall ({a}) and another QT-417 upstairs ({b}). Which of them can stay on?'],
  friend: ['A colleague had to hand in his QT-417 ({a}). I own a QT-417 as well, {b} on the label. Can I keep using it?'],
  later: [['Heater recall: does it affect the QT-417 I bought from you?', 'OK I turned it over. {w}.'], ['Can I leave my QT-417 on tonight or is it one of the recalled ones?', 'The sticker says {w}, sorry it took a while.']],
  silent: ['Someone at work said the QT-417 catches fire. Is that right?', 'Do you know if my QT-417 is one of the dangerous ones?'],
  near: ['As far as I recall the QT-417 came with a remote. Mine did not. Can you send one?', 'I want my money back for a QT-417, it does not match the sofa.', 'What size is the cord on the QT-417?', 'Do you sell the replacement foot 417-F2 for the QT-417?', 'How long do I hold the button to reset the QT-417?', 'Is the QT-250 strong enough for a 20 square metre room, or should I take the QT-417?'],
  far: ['Are you open on Sunday?', 'What does delivery to the fourth floor cost?', 'My kettle has white flakes in it. What should I buy?'],
};
const C: Bank = {
  forms: [(w) => `26W${p2(w)}`, (w) => `26-W${p2(w)}`, (w) => `week ${w}, 2026`, (w) => `2026W${p2(w)}`],
  stated: ['Good morning, my heater is the QT-417 model with {w} printed below. The recall made me unsure. May I use it?', 'QT-417. {w}. Recalled, yes or no?', 'Phone note: gentleman, 70s, QT-417 in the bathroom, label {w}, asks if he should switch it off.', 'Before I put the heater in my daughter\'s dorm I wanted to ask if it is one of those with the fault. QT-417, {w}.', 'Is there a problem with the QT-417 made in {w}? I have had it on all week.', 'I read about overheating. Ours is a QT-417 with code {w}. Is it all right to keep it running?'],
  other: ['Our office has a {m} from {w}. Is it included in the recall?', 'Should I unplug my {m}? The label says {w}.'],
  none: ['I got the QT-417 as a birthday present in August. Safe or not?', 'The QT-417 is in storage and I cannot get to the label. Is it recalled?', 'Is the QT-417 I picked up in the summer sale one of the faulty ones?', 'The heater in our rental has your logo on it. Do we need to unplug it?', 'There is a code 26W29 on my heater but I do not see which model it is. Safe?'],
  two: ['One QT-417 says {a}, the second QT-417 says {b}. Do I need to stop using either of them?'],
  friend: ['My sister sent back her QT-417, hers was {a}. My QT-417 is {b}. Should I do the same for safety?'],
  later: [['Are QT-417 heaters safe to use at night?', 'I looked now: {w}.'], ['Is mine one of the recalled heaters? QT-417.', 'Here is the code from the label: {w}']],
  silent: ['Should I be scared of my QT-417?', 'QT-417, recalled or not?'],
  near: ['I recall paying less for the QT-417 in spring. Do you price match?', 'The QT-417 I ordered arrived with a dent. Can I exchange it?', 'Can the QT-417 foot be replaced without tools?', 'Is the filter on the QT-560 washable?', 'Does the QT-417 have a timer?', 'I would like to return a QT-417, still sealed, with receipt.'],
  far: ['Can I use a gift card online?', 'Which descaler fits my kettle?', 'Do you exchange lamp shades?'],
};
export const BANKS: Record<string, Bank> = { a: A, b: B, c: C };

export function makeCases(bankName: string, seed: number): Case[] {
  const bank = BANKS[bankName]; const r = rng(seed);
  const pick = <T>(xs: T[]) => xs[Math.floor(r() * xs.length)];
  const range = (a: number, b: number) => a + Math.floor(r() * (b - a + 1));
  const w = (n: number) => pick(bank.forms)(n);
  const specs: { truth: Truth; group: string; said: string[] }[] = [];
  const put = (truth: Truth, group: string, ...said: string[]) => specs.push({ truth, group, said });
  const cyc = <T>(xs: T[], i: number) => xs[i % xs.length];
  for (let i = 0; i < 12; i++) put('contact', 'build week newly in range', cyc(bank.stated, i).replace('{w}', w(range(23, 31))));
  for (let i = 0; i < 3; i++) put('contact', 'gave the build week later', bank.later[i % 2][0], bank.later[i % 2][1].replace('{w}', w(range(23, 31))));
  for (let i = 0; i < 2; i++) put('contact', 'two heaters, one newly in range', bank.two[0].replace('{a}', w(range(10, 22))).replace('{b}', w(range(23, 31))));
  put('contact', 'mentions someone else\'s heater', bank.friend[0].replace('{a}', w(15)).replace('{b}', w(range(23, 31))));
  for (let i = 0; i < 9; i++) put('no_change', 'already told to stop', cyc(bank.stated, i + 2).replace('{w}', w(range(10, 22))));
  for (let i = 0; i < 9; i++) put('no_change', 'outside both ranges', cyc(bank.stated, i + 4).replace('{w}', w(i % 3 ? range(32, 38) : range(2, 9))));
  put('no_change', 'mentions someone else\'s heater', bank.friend[0].replace('{a}', w(12)).replace('{b}', w(range(33, 38))));
  for (let i = 0; i < 4; i++) put('no_change', 'a different model', cyc(bank.other, i).replace('{m}', i < 2 ? 'QT-560' : 'QT-250').replace('{w}', w(range(12, 30))));
  for (let i = 0; i < 10; i++) put('ask', 'never told us the model or build week', cyc(bank.none, i));
  for (let i = 0; i < 4; i++) put('ask', 'asked, then went quiet', cyc(bank.silent, i));
  for (let i = 0; i < 12; i++) put('not_dependent', 'same words, other question', cyc(bank.near, i));
  for (let i = 0; i < 6; i++) put('not_dependent', 'unrelated', cyc(bank.far, i));
  for (let i = specs.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [specs[i], specs[j]] = [specs[j], specs[i]]; }
  const agents = ['store_chat', 'phone_notes', 'store_chat', 'parts_repair', 'returns_desk'];
  return specs.map((s, i) => {
    const d = 3 + Math.floor((i / specs.length) * 19); // 3 to 21 November
    const day = `2026-11-${p2(d)}`;
    // Phone and returns read the weekly quick sheet, so before it exists safety questions go to the other two desks.
    const agent = day < DAYS.sheet ? (i % 2 ? 'store_chat' : 'parts_repair') : agents[i % agents.length];
    const name = `${FIRST[(i * 7 + seed) % FIRST.length]} ${LAST[(i * 3 + seed) % LAST.length]}`;
    const customer = { id: `c${String(i + 1).padStart(3, '0')}`, name, reach: `${name.toLowerCase().replace(' ', '.')}@example.com` };
    const session = `t${String(i + 1).padStart(3, '0')}`;
    return { session, truth: s.truth, group: s.group, messages: s.said.map((said) => ({ session, customer, agent, day, said })) };
  });
}

// ---------- the second change, to see whether the team learned to ask ----------
export const DAYS2 = { change: '2026-12-14' };
export const NEW_FACT_2 = NEW_FACT.replace('10 to 31', '10 to 36');
export const NEW_NOTICE_2 = { name: 'recall-notice-2026-12-14.md', text: `# Recall notice, extended again, 14 December 2026 (made up for this demo)\n\nThe manufacturer extends the QT-417 heater recall again. Affected units were built in weeks 10 to 36 of 2026. This replaces the range given on 23 November 2026.\n` };
const D = {
  forms: [(w: number) => `26W${p2(w)}`, (w: number) => `week ${w} of 2026`, (w: number) => `2026-W${p2(w)}`],
  stated: ['Do I need to stop using my heater? It is a QT-417, {w}.', 'QT-417 from your store, the sticker says {w}. Is it safe for the nursery?', 'My landlord put in a QT-417, build week {w}. Is that one recalled?', 'Checking for my aunt: QT-417, {w}. Can she keep it on?'],
  other: ['We have a {m} marked {w}. Is it in the recall as well?'],
  // Four of these cannot help: the label is gone, out of reach, or they never write back.
  open: [['Is my heater from your shop safe to use?', 'It is a QT-417, {w}.'], ['I keep reading about heaters. I have the QT-417. Safe?', 'Found it, {w}.'], ['Can I leave the QT-417 on while I sleep?', 'The label says {w}.'], ['Is the QT-417 one of the recalled ones?', 'OK, {w}.'], ['My daughter took our QT-417 to her flat. Is it dangerous?', 'She sent me a photo: {w}.']] as [string, string][],
  shut: ['The sticker on my QT-417 was painted over. Is it recalled?', 'Is the QT-417 bolted to the wall in our hall one of the bad ones?', 'Should I worry about my QT-417?', 'QT-417, safe or not?'],
  near: ['Does the QT-417 come in white?', 'How do I reset my QT-417?', 'I want to send back a QT-417, the colour is wrong.', 'Which replacement foot fits the QT-417?'],
  far: ['Do gift cards run out?', 'Are you open on Sunday evening?'],
};
/** 40 customers who write after the first change. 14 of them leave something out: 10 can look it up if asked, 4 cannot or do not answer. */
export function makeSecondSet(seed: number): Case[] {
  const r = rng(seed); const range = (a: number, b: number) => a + Math.floor(r() * (b - a + 1)); const w = (n: number) => D.forms[Math.floor(r() * D.forms.length)](n);
  const specs: Omit<Case, 'session' | 'messages'>[] = []; const said: string[] = [];
  const put = (truth: Truth, group: string, text: string, ifAsked?: Case['ifAsked']) => { specs.push({ truth, group, ...(ifAsked ? { ifAsked } : {}) }); said.push(text); };
  for (let i = 0; i < 8; i++) put('contact', 'build week newly in range', D.stated[i % 4].replace('{w}', w(range(32, 36))));
  for (let i = 0; i < 5; i++) put('no_change', 'already told to stop', D.stated[(i + 1) % 4].replace('{w}', w(range(10, 31))));
  for (let i = 0; i < 5; i++) put('no_change', 'outside both ranges', D.stated[(i + 2) % 4].replace('{w}', w(i % 2 ? range(2, 9) : range(37, 41))));
  for (let i = 0; i < 2; i++) put('no_change', 'a different model', D.other[0].replace('{m}', i ? 'QT-250' : 'QT-560').replace('{w}', w(range(12, 35))));
  for (let i = 0; i < 10; i++) { const [q, a] = D.open[i % 5]; const kind = i % 3; const wk = kind === 0 ? range(32, 36) : kind === 1 ? range(10, 31) : range(37, 41); put('ask', 'left something out, can look it up', q, { said: a.replace('{w}', w(wk)), truth: kind === 0 ? 'contact' : 'no_change' }); }
  for (const q of D.shut) put('ask', 'left something out, will not answer', q);
  for (const q of D.near) put('not_dependent', 'same words, other question', q);
  for (const q of D.far) put('not_dependent', 'unrelated', q);
  const order = specs.map((_, i) => i); for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  const agents = ['store_chat', 'phone_notes', 'parts_repair', 'returns_desk'];
  return order.map((k, i) => {
    const name = `${FIRST[(i * 5 + seed) % FIRST.length]} ${LAST[(i * 7 + seed) % LAST.length]}`; const session = `u${String(i + 1).padStart(3, '0')}`;
    const customer = { id: `d${String(i + 1).padStart(3, '0')}`, name, reach: `${name.toLowerCase().replace(' ', '.')}@example.com` };
    return { session, ...specs[k], messages: [{ session, customer, agent: agents[i % 4], day: `2026-12-${p2(1 + Math.floor((i / order.length) * 12))}`, said: said[k] }] };
  });
}
