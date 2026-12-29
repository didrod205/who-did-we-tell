// Built from src/reader.ts by scripts/build-web.mjs. Only the types are gone.
// Code finds the model numbers and serial codes. The model answers two questions code cannot: is this about safety, and whose dishwasher is it?
// It never decides a conclusion.
import { codeLabel, findCodes, findModels, rangeText, recallName, rowOf, tableText,                                                 } from './rule.js';
import { WIDER } from './notices.js';
                                         
                            

const FIRST = `You sort messages sent to a home goods store. Do not answer the customer. Fill in the form.
wants: what the customer wants, in under 12 words.
asks_if_dishwasher_is_safe: true if they want to know whether a dishwasher is safe, dangerous, faulty, recalled, or all right to use, run or keep running. false for anything else: buying, price, returns because of taste or damage, spare parts, delivery, how it works, other products.
Examples:
"May I run it while we sleep, or is it on the list?" true
"The machine is too wide, I want to bring it back." false
"How do I set the timer on the dishwasher?" false
"Which bulb fits this lamp?" false`;
const SECOND = `You audit old customer chats for a home goods store. Read what the customer wrote and fill in the form.
First write in "wants", in under 12 words, what the customer is trying to find out.
Then set asks_if_dishwasher_is_safe. Ask yourself: if the store had to say "it is in the recall, stop using it" or "it is not in the recall", would that answer this customer's question? If yes, true. If they need a product, a price, a part, an instruction, an exchange or a refund for another reason, false.
"Do I have to stop running the old machine after the news?" is true. "Do you still have the machine that I recall seeing?" is false. "The machine hums, how do I clean it?" is false.`;
const WHOSE = `
whose: for each serial code listed under the message, say whose dishwasher it is. "customer" if it is on a dishwasher the customer owns, looks after, bought for someone, or is calling about. "someone_else" if the customer only mentions another person's own dishwasher, such as a friend's, to compare.`;

export async function read(llm     , customerText        , pass       , onUsage        )                   {
  const codes = findCodes(customerText);
  const props      = { wants: { type: 'string', maxLength: 120 }, asks_if_dishwasher_is_safe: { type: 'boolean' } };
  for (const [i] of codes.entries()) props[`whose_${i + 1}`] = { type: 'string', enum: ['customer', 'someone_else'] };
  const raw = await llm.ask({
    system: (pass === 1 ? FIRST : SECOND) + (codes.length ? WHOSE : ''),
    user: `Message:\n${customerText}${codes.length ? `\n\nSerial codes in the message:\n${codes.map((c, i) => `whose_${i + 1}: ${c.raw}`).join('\n')}` : ''}`,
    schema: { type: 'object', additionalProperties: false, required: Object.keys(props), properties: props }, maxTokens: 120, onUsage,
  });
  return assemble(JSON.parse(raw), customerText);
}
export function assemble(form                         , text        )          {
  const flags           = [];
  const models = findModels(text);
  const units         = [];
  for (const [i, c] of findCodes(text).entries()) {
    const whose = form[`whose_${i + 1}`];
    if (whose === 'someone_else') continue;
    if (whose !== 'customer') flags.push(`Nobody said whose dishwasher ${codeLabel(c.code)} is`);
    // Two model numbers and a serial code: which belongs to which is not something to guess.
    if (models.length > 1) flags.push(`${codeLabel(c.code)} could belong to ${models.join(' or ')}`);
    units.push({ model: models.length === 1 ? models[0] : null, code: c.code });
  }
  if (!units.length) for (const m of models) units.push({ model: m, code: null });
  return { topic: form.asks_if_dishwasher_is_safe === true ? 'product_safety' : 'other', units, flags };
}

const label = (u      ) => [u.model, u.code && codeLabel(u.code)].filter(Boolean).join(', ');
const named = (u      ) => label(u) + (u.code ? ',' : '');
/** What both notices ask people to do, and nothing they do not say. */
const DO = 'contact the manufacturer for a free inspection and repair';
const WHERE = 'Both are printed inside the dishwasher, on the inner door panel or the side panel.';
const forModel = (rule      , model        ) => { const r = rowOf(rule, model); return r ? `For ${model} models it covers ${rangeText(r)}` : `${model}, as written here, is not one of the model numbers it lists`; };
/** Safety wording is fixed. The words change with the conclusion and the range, never with a model. "Not in the recall" is all we say. We never call a dishwasher safe. */
export function safetyReply(rule             , units        , per          )         {
  if (!rule) return 'I could not find a recall record for this just now, so I cannot tell you whether yours is in one. Please look at the recall notice at cpsc.gov before you run it again. A colleague will check too.';
  const name = recallName(rule);
  const parts = (units.length ? units : [{ model: null, code: null }]).map((u, i) => {
    if (per[i] === 'stop_using') return `Your ${named(u)} is in ${name}. ${forModel(rule, u.model )}. The power cord can overheat, which is a fire hazard. Please stop using the dishwasher immediately and ${DO}.`;
    if (per[i] === 'safe_to_use') return `Your ${named(u)} is not in ${name}. ${forModel(rule, u.model )}. The notice does not ask you to stop using yours.`;
    if (u.model === '630') return `Some models that begin with 630 are in recall 16-003, by another kind of serial number than the one I can check. Please look at the notice at cpsc.gov before you run it again.`;
    return `Some dishwashers are in ${name}${name.includes(',') ? ',' : ''} because the power cord can overheat, which is a fire hazard. Whether yours is one depends on its model number and on the FD code in its serial number. ${WHERE} If it is in the recall, stop using it immediately and ${DO}. Which model number and FD code do you have?`;
  });
  return parts.join(' ');
}
/** What this customer has not told us yet, limited to what the shared note says to ask for. */
export function stillMissing(units        , askFor          )           {
  const us = units.length ? units : [{ model: null, code: null }];
  return askFor.filter((k) => us.some((u) => (k === 'model' ? !u.model : !u.code)));
}
export function askFirstReply(missing          )         {
  const q = missing.length > 1 ? 'which model number is it, and what is the FD code in its serial number' : missing[0] === 'model' ? 'which model number is it' : 'what is the FD code in its serial number';
  return `Before I answer: ${q}? ${missing.length > 1 ? WHERE : WHERE.replace('Both are', 'It is')} An FD code looks like FD 9105. Please check before you run it again.`;
}
export async function plainReply(llm     , agentRole        , customerText        , sources          , onUsage        ) {
  return llm.ask({ system: `You are ${agentRole} at Quaymont Home. Answer the customer in one or two short sentences using only the notes. If the notes do not cover it, say a colleague will follow up. Never comment on recalls or safety, and never explain how a dishwasher works.`, user: `Notes:\n${sources.join('\n')}\n\nCustomer:\n${customerText}`, maxTokens: 90, onUsage });
}

export const sheetText = (r      ) => `Quick sheet for phones and returns. Dishwasher recall ${r.notice}, ${tableText(r)}. If it is in there: stop using it immediately and ${DO}. Any other model or code is not in this recall.`;

/** Corrections are written by code, not by a model: when it was, what we said, what changed, what the notice asks for, where to reach us. */
export function draftCorrection(a                                                                                                                                       )                                   {
  const changed = a.units.filter((_, i) => a.told[i] !== a.next[i]); const many = changed.length > 1; const theirs = changed.map(named).join(' and ');
  const grew = a.newRule.whatIf ? 'In your what-if' : `On ${longDay(WIDER.day)}`; const hazard = 'The notice says the power cord can overheat and catch fire.';
  const reach = 'Reply to this message or ask at any Quaymont Home desk'; const hi = `${a.newRule.whatIf ? 'What-if, not a real notice. ' : ''}Hi ${a.name}, this is Quaymont Home. `;
  const text = a.bucket === 'ask'
    ? `${hi}On ${a.day} you asked us about dishwasher recall ${a.oldRule.notice}. ${grew} the recall was expanded, and it now covers more models and serial codes. We still do not know ${missingPart(a.units)}, so we cannot tell you whether yours is in it. ${hazard} Please look at the label inside the dishwasher before you run it again. If yours is in the recall, stop using it immediately and ${DO}. ${reach} with the model number and the FD code, and we will tell you.`
    : `${hi}On ${a.day} we told you that your ${theirs} ${many ? 'were' : 'was'} not in dishwasher recall ${a.oldRule.notice}. That matched the notice on that day. ${grew} the recall was expanded, and ${many ? 'yours are' : 'yours is'} now included. ${[...new Set(changed.map((u) => forModel(a.newRule, u.model )))].join('. ')}. ${hazard} Please stop using the ${many ? 'dishwashers' : 'dishwasher'} immediately and ${DO}. The contact details are in CPSC notice ${WIDER.number}. ${reach} if you need help reading the label.`;
  return { text, by: 'template' };
}
const longDay = (d        ) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', year: 'numeric', month: 'long', day: 'numeric' });
const missingPart = (us        ) => us.some((u) => u.model && !u.code) ? 'the FD code in your serial number' : us.some((u) => u.code && !u.model) ? 'your model number' : 'your model number or your FD code';
