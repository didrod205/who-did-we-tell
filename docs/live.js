// The visitor's own question. It goes to the live desk (worker/), or, if the desk is resting, through the same code here in the browser.
import { answerLive, cleanText, oneHeater, readByWords } from './engine/live.js';
import { parseRule } from './engine/rule.js';

const DESK = /\.github\.io$/.test(location.hostname) ? 'https://who-did-we-tell.gdode2080.workers.dev' : '/desk';
const KEY = 'who-did-we-tell:you';
const post = async (path, body) => {
  const r = await fetch(DESK + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(40000) });
  return { status: r.status, body: await r.json() };
};
export const load = () => { try { return JSON.parse(sessionStorage.getItem(KEY)); } catch { return null; } };
export const save = (you) => { try { you ? sessionStorage.setItem(KEY, JSON.stringify(you)) : sessionStorage.removeItem(KEY); } catch { /* private window: it lasts until reload */ } };
export const code = (week) => `26W${String(week).padStart(2, '0')}`;

/** @param saved the shared notes of the saved run, for when the desk rests */
export async function askDesk(said, label, saved) {
  said = cleanText(said); let why = 'error';
  try {
    const r = await post('/ask', { said, label });
    if (r.status === 200 && r.body.live) { const b = r.body; return { live: true, label, said, day: b.day, reply: b.reply, reading: b.reading, second: b.second_reading, conclusion: b.conclusion, notes: b.notes, setAside: b.set_aside, conversation: b.conversation, message: b.message, key: b.key, left: b.left }; }
    why = r.body.why ?? 'error';
  } catch { /* offline, blocked or too slow: same as resting */ }
  const reading = oneHeater(readByWords(said), said); const a = answerLive(said, reading, saved); const now = new Date();
  return { live: false, why, label, said, day: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`, reply: a.reply, reading, second: reading, conclusion: a.conclusion,
    notes: saved.map((n, i) => ({ s: `S${i + 1}`, id: n.id, kind: n.kind, shown: true, applied: n.id === a.applied, text: n.text })).filter((n) => n.applied || parseRule(n.text)) };
}
/** The receipt as Meko holds it, not as this page remembers it. */
export async function findYou(you) {
  try { const r = await post('/find', { conversation: you.conversation, key: you.key }); if (r.status !== 200) return null; const { receipt, trace, message } = r.body; return { reading: receipt.reading, second: receipt.second_reading, received: receipt.received, trace, message }; } catch { return null; }
}
/** The visitor, in the shape of the saved people. */
export function youPerson(you) {
  const old = you.notes.find((n) => n.applied && parseRule(n.text)) ?? you.notes.find((n) => parseRule(n.text));
  return { id: 'you', name: 'You', first: 'You', day: you.day, agent: 'store_chat', thread: you.said, reply: you.reply, reading: you.reading, sources: you.notes, conversation: you.conversation, message: you.message,
    v: old ? { answer: 'you', via: old.kind === 'document' ? 'the notice document' : 'the fact itself', second_reading: you.second } : undefined };
}
