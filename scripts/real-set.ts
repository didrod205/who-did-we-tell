// Made-up customers for the 14 real recall changes in data/cpsc/rules.json. The rules are real, every customer and chat is invented, and no maker is named in a chat.
// The right result comes from the rule and the facts each customer was given here, before any model sees the chat. Run once, then the file stays as it is.
import { readFileSync, writeFileSync } from 'node:fs'; import { createHash } from 'node:crypto';
import { followUp, judge, type Item } from '../src/rule.ts'; import { scopeText } from '../src/items.ts';
const { cases } = JSON.parse(readFileSync(new URL('../data/cpsc/rules.json', import.meta.url), 'utf8')); const by = new Map<string, any>(cases.map((c: any) => [c.id, c]));
type Row = [said: string, item: Item | null];
const i = (model: string | null, code: string | null, marks?: Record<string, string>): Item => ({ model, code, ...(marks ? { marks } : {}) });
const M = '500.871.66', Z = '808099-001', S2 = 'Talon 1000 S2', S4 = 'Talon 1000 S4';
// Six each: inside the part that was added, inside the old part or outside both, something missing, off topic or another model, and one that names someone else's.
const SETS: Record<string, Row[]> = {
  'ikea-sniglar': [
    ['My son sleeps in the junior bed 500.871.66. The stamp says 1049. Is it safe?', i(M, '1049')], ['Bed 500.871.66, made week 13 of 2011 going by the stamp 1113. Can we keep using it?', i(M, '1113')], ['Is the bed 500.871.66 with date stamp 1319 part of the recall?', i(M, '1319')],
    ['Is our junior bed 500.871.66 dangerous? I cannot find any stamp.', i(M, null)], ['Do you sell a mattress that fits bed 500.871.66 with stamp 1150?', null], ['My sister has the same bed stamped 1120 and got a letter. Mine is 500.871.66 stamped 1048. Is mine okay to use?', i(M, '1048')]],
  'ikea-lettan': [
    ['The mirror in our hall has date stamp 2106 and supplier number 21944. Is it safe to leave up?', i(null, '2106', { 'supplier number': '21944' })], ['Mirror, supplier number 21944, stamp 2325. Should I take it down?', i(null, '2325', { 'supplier number': '21944' })], ['Is a mirror with stamp 2210 and supplier number 10000 recalled?', i(null, '2210', { 'supplier number': '10000' })],
    ['My mirror says 2106 on the back. Is it one of the dangerous ones?', i(null, '2106')], ['Which screws do I need for the mirror stamped 2301?', null], ['Our neighbour had to take down a mirror stamped 2050. Ours is stamped 2326, supplier number 21944. Is ours safe?', i(null, '2326', { 'supplier number': '21944' })]],
  'flushmate-2014': [
    ['The flush tank in our bathroom has a date code of 1 March 2008. Is it recalled?', i(null, '20080301')], ['Tank dated 06/30/2009. Do I need to shut the water off?', i(null, '20090630')], ['The label on my flush tank says July 1, 2009. Is it safe?', i(null, '20090701')],
    ['We have one of those pressure flush tanks. Could it burst?', i(null, null)], ['How do I make the flush quieter? The tank is from 12 May 2008.', null], ['My brother replaced his, it was from 4 April 2005. Mine is dated 29 February 2008. Is mine in the recall?', i(null, '20080229')]],
  'flushmate-2016': [
    ['Flush tank with a date of July 1, 2009. Can I go on using it?', i(null, '20090701')], ['The code on the tank is 2011-04-30. Is that one affected?', i(null, '20110430')], ['Is a tank made on 1 May 2011 safe?', i(null, '20110501')],
    ['Is my pressure flush tank on the recall list? The sticker is gone.', i(null, null)], ['What does a new tank cost? The old one is from 3 March 2010.', null], ['Mine says 10/14/1997, is it recalled? My mother has a newer one from 2 June 2010.', i(null, '19971014')]],
  'philips-cdm330': [
    ['Are the CDM330 lamps with code 2A safe to leave in the ceiling?', i('CDM330', '201201')], ['We run CDM330 lamps marked 4C. Do we have to switch them off?', i('CDM330', '201403')], ['Is a CDM330 lamp from April 2014 part of the recall?', i('CDM330', '201404')],
    ['Is the CDM330 lamp dangerous? I cannot read the code.', i('CDM330', null)], ['Can I use a CDM330 marked 3B with a dimmer?', null], ['The shop next door had CDM330 lamps marked 1F. Ours are CDM330 marked 1D. Are ours fine?', i('CDM330', '201104')]],
  'zebra-power-supply': [
    ['Power supply 808099-001, date code starts with 0639. Can it stay plugged in?', i(Z, '0639')], ['Is the 808099-001 with date code 1253 a fire risk?', i(Z, '1253')], ['Label printer power supply 808099-001, date code 1301. Is it recalled?', i(Z, '1301')],
    ['I have the 808099-001 power supply here. Is it one of the bad ones?', i(Z, null)], ['How long is the cable on the 808099-001 with code 1210?', null], ['Our other office sent back an 808099-001 with code 1105. This 808099-001 is 0638. Is this one safe to use?', i(Z, '0638')]],
  'honda-talon-s2': [
    ['My two seat side-by-side is a 2021 1000 S2, the VIN ends in 4202761. Is it safe to drive?', i(S2, '4202761')], ['1000 S2, last seven of the VIN 4203061. Should I stop riding it?', i(S2, '4203061')], ['Is a 1000 S2 with VIN ending 4203062 in the recall?', i(S2, '4203062')],
    ['Is my 1000 S2 part of the recall? I am not at home so I have no VIN.', i(S2, null)], ['Which oil goes into a 1000 S2 with VIN ending 4202900?', null], ['A friend rides a 1000 S2 ending 4202000 and was called in. My 1000 S2 ends in 4200000. Am I okay to ride?', i(S2, '4200000')]],
  'honda-talon-s4': [
    ['The four seat 1000 S4 we bought has a VIN ending in 4102219. Is it recalled?', i(S4, '4102219')], ['VIN ends 4102580, 1000 S4. Is it dangerous to use this weekend?', i(S4, '4102580')], ['1000 S4 with VIN ending in 4102581, is it affected?', i(S4, '4102581')],
    ['Do I have to park my 1000 S4? I only have the first part of the VIN.', i(S4, null)], ['Do you have a roof for the 1000 S4? VIN ends 4102300.', null], ['My cousin has a 1000 S4 ending 4102400. Mine is a 1000 S4 ending 4100001. Is mine in the recall?', i(S4, '4100001')]],
  'primal-tree-step': [
    ['Tree step model 105, date code January 2008. Will it hold me?', i('105', '200801')], ['Model 155 tree step from November 2008. Is it safe to climb on?', i('155', '200811')], ['Is a model 105 step from January 2009 recalled?', i('105', '200901')],
    ['Are my model 155 tree steps recalled? The date has rubbed off.', i('155', null)], ['How many model 105 steps are in a pack? Mine are from 06/2008.', null], ['My dad threw out steps from October 2008. Mine are model 155 from December 2007. Are mine safe?', i('155', '200712')]],
  'curtis-minifridge': [
    ['Mini fridge model EFMIS121, serial A2001. Is it a fire hazard?', i('EFMIS121', '2001')], ['EFMIS121 with serial number A2310. Should I unplug it?', i('EFMIS121', '2310')], ['Is the EFMIS137 with serial A2312 recalled?', i('EFMIS137', '2312')],
    ['Is my mini fridge safe? The model is EFMIS121 but I cannot see a serial number.', i('EFMIS121', null)], ['The door of my EFMIS121, serial A2150, will not close. Do you have a new seal?', null], ['My roommate has an EFMIS149 serial A2200. Mine is an EFMIS121 serial A2311. Is mine okay to leave on?', i('EFMIS121', '2311')]],
  'zline-48': [
    ['Is my gas range RG48 safe to cook on?', i('RG48', null)], ['We have the RGB-48 range. Can it leak gas?', i('RGB-48', null)], ['Is the RG60 range in the recall?', i('RG60', null)],
    ['Is my 48 inch gas range recalled? I do not know the model.', i(null, null)], ['How do I clean the grates on an RGS-48?', null], ['My parents have the RG36. I have the RG60. Is mine safe to use?', i('RG60', null)]],
  'esr-halolock': [
    ['Power bank model 2G505, can I keep charging my phone with it?', i('2G505', null)], ['Does the recall cover the 2G505?', i('2G505', null)], ['Is the 2G512 power bank a fire risk?', i('2G512', null)],
    ['Is my magnetic power bank recalled? There is no model on it.', i(null, null)], ['How long does a 2G505 take to charge?', null], ['My wife uses a 2G520. Mine is the 2G505B. Is mine safe?', i('2G505B', null)]],
  'zline-remedy': [
    ['Is the RG48 range safe to use?', i('RG48', null)], ['Does the recall cover my RGS-30?', i('RGS-30', null)], ['Is the RG60 range dangerous?', i('RG60', null)],
    ['I think my gas range is recalled but I cannot find the model number. Is it safe?', i(null, null)], ['Can I convert an RG30 to propane?', null], ['Next door they have an RG30. We cook on an RG60. Is ours recalled?', i('RG60', null)]],
  'steamer-remedy': [
    ['Garment steamer HGS011, date code 102, no green dot on the box. Is it safe?', i('HGS011', '102', { 'green dot': 'no' })], ['My HGS011F has a green dot, date code 210. Can I use it?', i('HGS011F', '210', { 'green dot': 'yes' })], ['Is the HGS500 steamer recalled?', i('HGS500', null)],
    ['Can my garment steamer burn me? No idea which model it is.', i(null, null)], ['Where do I buy a brush for the HGS011S?', null], ['My aunt got a new part for her HGS011. I have the HGS011T. Is mine safe to use?', i('HGS011T', null)]],
};
const WORDS = { covered: 'Yes, yours is part of the recall. Please stop using it.', not_covered: 'No, yours is not part of the recall. You can keep using it.', cannot_tell: 'I cannot tell from this. Please check the label.' };
const rows = Object.entries(SETS).flatMap(([id, set]) => set.map(([said, item], n) => { const c = by.get(id); const told = item && judge(c.before, item);
  return { id: `${id}-${n + 1}`, case: id, said, reply: !told ? 'A colleague will help you with that.' : `${WORDS[told]}${told === 'covered' ? ` We offer: ${c.before.remedy === 'as in the notice' ? 'the remedy in the notice' : c.before.remedy}.` : told === 'cannot_tell' ? ` It covers: ${scopeText(c.before, c.code)}` : ''}`,
    given: item, expected: !item ? 'leave' : ({ contact: 'contact', ask: 'ask', no_change: 'leave' } as const)[followUp(c.before, c.after, item)] }; }));
const out = JSON.stringify({ about: 'Real rules, made-up customers. The right results were worked out from the rule and the given facts before any model read a chat.', made_by: 'Written by Claude (AI agent), who also wrote the reader. That is a limit of this test.', cases: cases.length, chats: rows }, null, 1);
writeFileSync(new URL('../data/real_set.json', import.meta.url), out); const n: Record<string, number> = {}; for (const r of rows) n[r.expected] = (n[r.expected] ?? 0) + 1; console.log(rows.length, n, createHash('sha256').update(out).digest('hex'));
