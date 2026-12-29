// Built from src/reader.ts by scripts/build-web.mjs. Only the types are gone.
// Code finds the model numbers and build weeks. The model answers two questions code cannot: is this about safety, and whose heater is it?
// It never decides a conclusion.
import { findCodes, modelsOf, modelText, normModel, ruleText, weekLabel,                                                 } from './rule.js';
                                         
                            

const FIRST = `You sort messages sent to a home goods store. Do not answer the customer. Fill in the form.
wants: what the customer wants, in under 12 words.
asks_if_heater_is_safe: true if they want to know whether a heater is safe, dangerous, faulty, recalled, or all right to use, keep on or keep using. false for anything else: buying, price, returns because of taste or damage, spare parts, how it works, other products.
Examples:
"May I run the radiator overnight, or is it on the list?" true
"The radiator is too big, I want to bring it back." false
"How do I set the timer on the radiator?" false
"Which bulb fits this lamp?" false`;
const SECOND = `You audit old customer chats for a home goods store. Read what the customer wrote and fill in the form.
First write in "wants", in under 12 words, what the customer is trying to find out.
Then set asks_if_heater_is_safe. Ask yourself: if the store had to say "stop using it" or "you can keep using it", would that answer this customer's question? If yes, true. If they need a product, a price, a part, an instruction, an exchange or a refund for another reason, false.
"Do I have to switch the old radiator off after the news?" is true. "Do you still have the radiator that I recall seeing?" is false. "The radiator hums, how do I clean it?" is false.`;
const WHOSE = `
whose: for each build week listed under the message, say whose heater it is. "customer" if it is on a heater the customer owns, looks after, bought for someone, or is calling about. "someone_else" if the customer only mentions another person's own heater, such as a friend's, to compare.`;

export async function read(llm     , customerText        , pass       , onUsage        )                   {
  const codes = findCodes(customerText);
  const props      = { wants: { type: 'string', maxLength: 120 }, asks_if_heater_is_safe: { type: 'boolean' } };
  for (const [i] of codes.entries()) props[`whose_${i + 1}`] = { type: 'string', enum: ['customer', 'someone_else'] };
  const raw = await llm.ask({
    system: (pass === 1 ? FIRST : SECOND) + (codes.length ? WHOSE : ''),
    user: `Message:\n${customerText}${codes.length ? `\n\nBuild weeks in the message:\n${codes.map((c, i) => `whose_${i + 1}: ${c.raw}`).join('\n')}` : ''}`,
    schema: { type: 'object', additionalProperties: false, required: Object.keys(props), properties: props }, maxTokens: 120, onUsage,
  });
  return assemble(JSON.parse(raw), customerText);
}
export function assemble(form                         , text        )          {
  const flags           = [];
  const models = [...new Set([...text.matchAll(/\bQ\s?T[\s-]?\d{3}\b/gi)].map((m) => normModel(m[0]) ))];
  const units         = [];
  for (const [i, c] of findCodes(text).entries()) {
    const whose = form[`whose_${i + 1}`];
    if (whose === 'someone_else') continue;
    if (whose !== 'customer') flags.push(`Nobody said whose heater ${weekLabel(c.week)} is`);
    // Two model numbers and a build week: which belongs to which is not something to guess.
    if (models.length > 1) flags.push(`${weekLabel(c.week)} could belong to ${models.join(' or ')}`);
    units.push({ model: models.length === 1 ? models[0] : null, code: c.week });
  }
  if (!units.length) for (const m of models) units.push({ model: m, code: null });
  return { topic: form.asks_if_heater_is_safe === true ? 'product_safety' : 'other', units, flags };
}

const label = (u      ) => [u.model, u.code && weekLabel(u.code)].filter(Boolean).join(' ');
/** Safety wording is fixed. The words change with the conclusion and the range, never with a model. */
export function safetyReply(rule             , units        , per          )         {
  if (!rule) return 'I could not find a recall record for this just now, so I cannot tell you whether it is safe. Please unplug it while a colleague checks.';
  const parts = (units.length ? units : [{ model: null, code: null }]).map((u, i) => {
    if (per[i] === 'stop_using') return `Your ${label(u)} is part of the recall (${modelText(rule)}, ${ruleText(rule)}). Please stop using it and unplug it. ${rule.remedy ? `We offer: ${rule.remedy}.` : 'We will arrange a refund.'}`;
    if (per[i] === 'safe_to_use') return u.model && !modelsOf(rule).includes(u.model) ? `The recall covers the ${modelText(rule)} only. Your ${u.model} is not part of it, so you can keep using it.` : `Your ${label(u)} is not part of the recall, which covers ${ruleText(rule)}. You can keep using it.`;
    return `The recall covers the ${modelText(rule)} built in ${ruleText(rule)}. The build week is on the label under the heater, like 26W05. If yours is in that range, stop using it. Which model and build week do you have?`;
  });
  return parts.join(' ');
}
/** What this customer has not told us yet, limited to what the shared note says to ask for. */
export function stillMissing(units        , askFor          )           {
  const us = units.length ? units : [{ model: null, code: null }];
  return askFor.filter((k) => us.some((u) => (k === 'model' ? !u.model : !u.code)));
}
export function askFirstReply(missing          )         {
  const q = missing.length > 1 ? 'which model is it, and what build week does it have' : missing[0] === 'model' ? 'which model is it' : 'what build week does it have';
  return `Before I answer: ${q}? Both are on the label under the heater. A build week looks like 26W05. Please leave it unplugged until we know.`;
}
export async function plainReply(llm     , agentRole        , customerText        , sources          , onUsage        ) {
  return llm.ask({ system: `You are ${agentRole} at Quaymont Home. Answer the customer in one or two short sentences using only the notes. If the notes do not cover it, say a colleague will follow up. Never comment on recalls or safety.`, user: `Notes:\n${sources.join('\n')}\n\nCustomer:\n${customerText}`, maxTokens: 90, onUsage });
}
export async function writeSheet(llm     , facts                    , rule      , onUsage        )                                                      {
  const t = await llm.ask({ system: 'You write one line for the weekly quick sheet that phone and returns staff read from. One sentence, at most 40 words. Keep the model number and the week range with its year exactly as given.', user: facts.map((f) => f.text).join('\n'), maxTokens: 90, onUsage });
  return { text: t.replace(/\s+/g, ' '), by: 'model' };
}
export const sheetTemplate = (r      ) => `Quick sheet: ${r.model} heaters built in ${ruleText(r)} are recalled, stop using. Any other build week is fine to keep using.`;

/** Corrections are written by code, not by a model: when it was, what we said, what changed, one thing to do, where to reach us. */
export function draftCorrection(a                                                                                                                                       )                                   {
  const changed = a.units.filter((_, i) => a.told[i] !== a.next[i]);
  const theirs = changed.map(label).join(' and '); const many = changed.length > 1;
  const now = `the ${modelText(a.newRule)} built in ${ruleText(a.newRule)}`;
  const reach = 'Reply to this message or ask at any Quaymont Home desk';
  // The answer itself still stands. Only what we offer has changed.
  if (a.bucket === 'contact' && !changed.length) {
    const own = a.units.filter((_, i) => a.next[i] === 'stop_using').map(label).join(' and ');
    return { text: `Hi ${a.name}, this is Quaymont Home. On ${a.day} we told you to stop using your ${own}${a.oldRule.remedy ? ` and offered this: ${a.oldRule.remedy}` : ''}. Please keep it unplugged. We are sorry to come back to you: what we offer has changed. It is now: ${a.newRule.remedy ?? 'refund'}. ${reach} to arrange it.`, by: 'template' };
  }
  const text = a.bucket === 'ask'
    ? `Hi ${a.name}, this is Quaymont Home. On ${a.day} you asked us about the heater recall, and we told you it covered the ${modelText(a.oldRule)} built in ${ruleText(a.oldRule)}. Sorry to come back to you: it has grown and now covers ${now}. We still do not know ${missingPart(a.units)}, so we cannot tell you whether yours is included. Please unplug it until you have checked the label underneath. ${reach} with the model and build week, and we will tell you.`
    : a.next.includes('stop_using')
    ? `Hi ${a.name}, this is Quaymont Home. On ${a.day} we told you that your ${theirs} ${many ? 'were' : 'was'} not part of the heater recall and that you could keep using ${many ? 'them' : 'it'}. We are sorry, that is no longer right. The recall now covers ${now}, and ${many ? 'yours are' : 'yours is'} included. Please stop using ${many ? 'them and unplug them' : 'it and unplug it'} now. ${reach} and we will arrange your refund.`
    : `Hi ${a.name}, this is Quaymont Home. On ${a.day} we told you to stop using your ${theirs}. We are sorry, that is no longer right. The recall now covers ${now}, and ${many ? 'yours are' : 'yours is'} not included. You can use ${many ? 'them' : 'it'} again. ${reach} if you have a question.`;
  return { text, by: 'template' };
}
const missingPart = (us        ) => us.some((u) => u.model && !u.code) ? 'your build week' : us.some((u) => u.code && !u.model) ? 'your model' : 'your model or build week';
/** A draft goes in front of a person only if it carries the right range, the right action, and no number we did not give it. */
export function draftOk(text        , a                                                                                             , theirs        )          {
  const allowed = new Set((`${modelsOf(a.newRule).join(' ')} ${ruleText(a.newRule)} ${a.oldRule ? ruleText(a.oldRule) : ''} ${theirs} ${a.day} ${a.name}`.match(/\d+/g) ?? []).map(Number));
  const nums = (text.match(/\d+/g) ?? []).map(Number);
  const r = new RegExp(`${a.newRule.from.week}\\s*(?:to|through|-|\\u2013)\\s*(?:week\\s*)?${a.newRule.to.week}\\b`, 'i');
  if (!r.test(text) || !modelsOf(a.newRule).every((m) => text.includes(m)) || nums.some((n) => !allowed.has(n)) || /https?:|www\.|[\u00b7]/.test(text)) return false;
  if (a.bucket === 'contact') return /stop using/i.test(text) && /unplug/i.test(text) && (text.match(/\b(\d{2}W\d{2})\b/g) ?? []).every((c) => theirs.includes(c));
  return /unplug/i.test(text) && /label/i.test(text) && !/your (?:heater|unit|QT-?\d+)[^.]{0,30} (?:is|was|has been) (?:now )?(?:recalled|part of|included|affected|in the recall)/i.test(text);
}
