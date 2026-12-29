// Built from src/live.ts by scripts/build-web.mjs. Only the types are gone.
// The live desk: one visitor, one question. The Worker and the browser both run this file.
// The model only fills in a form about the message. Every word of the reply is chosen here, so a message cannot talk the desk into an answer.
import { decide, decideUnit, findCodes, findModels, parseRule,                                                     } from './rule.js';
import { assemble, safetyReply } from './reader.js';
import { FIRST, RULE_2017, WIDER } from './notices.js';

export const MAX_CHARS = 200;
                                                              
export const cleanText = (s         ) => String(s ?? '').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\ufeff]+/g, ' ').replace(/\s+/g, ' ').trim();

const SAFETY = /\b(?:un)?safe(?:ly|ty)?\b|\bdanger|\brecall|\bfires?\b|\bburn|\brisk|\bhazard|\bfaulty\b|\bovernight\b|\bunplug|\bworr(?:y|ied)|\bstop using|\bkeep (?:it on|using|on using)|\bleave (?:it|my dishwasher|the dishwasher|this) (?:on|plugged|running)|\b(?:run|start|use) (?:it|my dishwasher|the dishwasher|mine|this one)\b|\bwhile we (?:sleep|are out)\b|\b(?:is|are) (?:it|mine|this|my dishwasher|they) (?:ok|okay|fine|all right)\b|\b(?:ok|okay|fine) ?\?|\bhot\b|\bsmell|\bsmok|\bspark|\bmelt|\bshock|\bthrow\b.*\baway\b|segur|peligr|sicher|gef\u00e4hr|\uc548\uc804|\uc704\ud5d8|\ub9ac\ucf5c|\u5b89\u5168|\u5371/i;
/** One serial code and nothing to compare it with: that is the dishwasher being asked about, whoever owns it. "Checking for my aunt" is not a comparison. */
export function oneMachine(r         , text        )          {
  const codes = findCodes(text); if (codes.length !== 1 || r.units.some((u) => u.code) || /\bmine\b|\bmy (?:own|dishwasher|one|s[ghp][evx]|dwhd|jdb|df)/i.test(text)) return r;
  const models = findModels(text);
  return models.length > 1 ? r : { ...r, units: [{ model: models[0] ?? null, code: codes[0].code }] };
}
/** Somebody may really own one of these. Whatever the story says, this is what the two real notices say today. */
export function ifYouOwnOne(units        )                                                 {
  const u = units.find((x) => decideUnit(RULE_2017, x) === 'stop_using');
  return { listed: !!u, url: WIDER.url, text: u ? `If you really own a ${u.model} with FD ${u.code}: it is in the real recall, notices ${FIRST.number} and ${WIDER.number}. The notice says to stop using it immediately and contact the manufacturer for a free inspection and repair.` : `If you really own a dishwasher like this, go by the CPSC notice, not by this demo.` };
}
/** The model said "not about safety", yet the words say otherwise. That goes to a person. It never becomes "no problem". */
export const doubtful = (r                , text        ) => !!r && r.topic === 'other' && SAFETY.test(text);
/** When the model cannot be reached: the same form, filled in from the words alone. */
export const readByWords = (text        )          => assemble({ asks_if_dishwasher_is_safe: SAFETY.test(text), ...Object.fromEntries([1, 2, 3, 4, 5, 6].map((i) => [`whose_${i}`, 'customer'])) }, text);

const COMMON = new Set('the and for you your can how what when where does did have has with this that are was our out not any but from dishwasher dishwashers'.split(' '));
const words = (s        ) => new Set((s.toLowerCase().match(/[a-z0-9]{3,}/g) ?? []).filter((w) => !COMMON.has(w)).map((w) => w.slice(0, 5)));
/** Questions about anything else get one store note, word for word, or a colleague. */
function fromNotes(text        , notes        )              {
  const asked = words(text); let best              = null, most = 1;
  for (const n of notes) { if (n.kind === 'document' || parseRule(n.text)) continue; const hit = [...words(n.text)].filter((w) => asked.has(w)).length; if (hit > most) { most = hit; best = n; } }
  return best;
}
                                                                                                                                      
export function answerLive(text        , reading         , notes        )             {
  if (doubtful(reading, text)) return { reply: 'I am not sure I read this right, so a colleague will look at it. If you are asking whether your dishwasher is in a recall, please check the notice at cpsc.gov before you run it again.', conclusion: 'not_applicable', per_unit: [], rule: null, applied: null };
  if (reading.topic === 'other') {
    const n = fromNotes(text, notes);
    return { reply: n ? `Our store notes say: ${n.text}` : 'I can only help with the dishwasher recall and store questions here. A colleague will follow up.', conclusion: 'not_applicable', per_unit: [], rule: null, applied: n?.id ?? null };
  }
  const used = notes.find((n) => parseRule(n.text)); const rule = used ? parseRule(used.text) : null; const d = decide(rule, reading.units);
  return { reply: safetyReply(rule, reading.units, d.perUnit), conclusion: d.overall, per_unit: d.perUnit, rule, applied: used?.id ?? null };
}
