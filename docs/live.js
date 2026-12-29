// The visitor's own path. Every step goes to the live desk (worker/). If the desk is resting, the same code runs here in the browser
// on the memory of the saved run, and the result says which of the two it was.
import { answerLive, cleanText, ifYouOwnOne, oneMachine, readByWords } from './engine/live.js';
import { lessonText, parseRule, withdrawnText } from './engine/rule.js';
import { askFirstReply, stillMissing } from './engine/reader.js';
import { factText, notice } from './engine/change.js';
import { REAL_END, widened, WIDER } from './engine/notices.js';

const V = new URL(import.meta.url).search;
/** One real visit, answered by the live desk on 29 December 2026 and kept as it came back. It is shown, with that label, when the desk rests. */
export const RECORDED = await (await fetch(`recorded_visit.json${V}`)).json();

const DESK = /\.github\.io$/.test(location.hostname) ? 'https://who-did-we-tell.gdode2080.workers.dev' : '/desk';
const KEY = 'who-did-we-tell:visit4';
const send = (path, body, wait = 45000) => fetch(DESK + path, {
  method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(wait),
});
/** Kept for this browser tab only. */
export const load = () => { try { return JSON.parse(sessionStorage.getItem(KEY)) ?? {}; } catch { return {}; } };
export const save = (visit) => { try { sessionStorage.setItem(KEY, JSON.stringify(visit)); } catch { /* private window: it lasts until reload */ } };
/** The story's own dates, as in worker/desk.ts: asked between the two notices, changed on the day of the second. */
export const STORY = { asked: '2016-06-14', changed: WIDER.day, after: '2017-10-23' };
export const newRule = widened;
/** Is the desk open? Asked before the page promises a live answer. Uses nothing. */
export const ready = async () => { try { return await (await send('/ready', {}, 6000)).json(); } catch { return { open: false, why: 'error' }; } };
const mine = (you) => ({ conversation: you.conversation, key: you.key });

/** @param saved the shared notes of the saved run, for when the desk rests */
export async function askDesk(said, label, saved) {
  said = cleanText(said); let why = 'error';
  try {
    const r = await send('/ask', { said, label }); const b = await r.json();
    if (r.status === 200 && b.live) {
      return { live: true, label, said, day: b.day, reply: b.reply, reading: b.reading, second: b.second_reading, conclusion: b.conclusion,
        own: b.if_you_own_one, notes: b.notes, setAside: b.set_aside, conversation: b.conversation, message: b.message, key: b.key };
    }
    why = b.why ?? 'error';
  } catch { /* offline, blocked or too slow: same as resting */ }
  if (sameAsRecorded(said, label)) return { ...recordedYou(), why };
  const reading = oneMachine(readByWords(said), said); const a = answerLive(said, reading, saved);
  const notes = saved.map((n, i) => ({ s: `S${i + 1}`, id: n.id, kind: n.kind, shown: true, applied: n.id === a.applied, text: n.text }));
  return { live: false, why, label, said, day: STORY.asked, own: ifYouOwnOne([...reading.units, label]), reply: a.reply, reading, second: reading, conclusion: a.conclusion, notes: notes.filter((n) => n.applied || parseRule(n.text)) };
}

/** Sends the change and calls `on` for every step as the desk finishes it. Resolves to the whole result, or null if the desk could not do it. */
export async function changeLive(you, to, on) {
  try {
    const r = await send('/change', { ...mine(you), to, approved: true, stream: true }, 60000);
    if (r.status !== 200) return null;
    const reader = r.body.getReader(); const text = new TextDecoder(); let rest = '';
    for (;;) {
      const { value, done } = await reader.read(); rest += text.decode(value, { stream: !done });
      const lines = rest.split('\n'); rest = lines.pop();
      for (const line of lines.filter(Boolean)) {
        const s = JSON.parse(line);
        if (s.step === 'done') return s.status === 200 ? s.body : null;
        on(s);
      }
      if (done) return null;
    }
  } catch { return null; }
}
const call = async (path, you, extra = {}) => { try { const r = await send(path, { ...mine(you), ...extra }); return r.status === 200 ? await r.json() : null; } catch { return null; } };
export const teachLive = (you) => call('/teach', you, { approved: true });
export const againLive = (you) => call('/again', you);
export const nextLive = (you) => call('/next', you);
export const approveLive = (you) => call('/approve', you, { approved: true });

// ---------- the recorded visit ----------
const sameAsRecorded = (said, label) => cleanText(said) === RECORDED.ask.said && label.model === RECORDED.label.model && label.code === RECORDED.label.code;
export function recordedYou() {
  const b = RECORDED.ask;
  return { live: false, recorded: true, label: RECORDED.label, said: b.said, day: b.day, own: b.if_you_own_one, reply: b.reply, reading: b.reading, second: b.second_reading, conclusion: b.conclusion, notes: b.notes, setAside: b.set_aside, conversation: b.conversation, message: b.message };
}

// ---------- the same steps without the desk ----------
export function changeHere(to, saved) {
  const old = parseRule(saved.oldText); const same = to === REAL_END;
  return { live: false, to, what_if: !same, day: STORY.changed, old_memory: { id: saved.oldId, text: saved.oldText },
    new_memory: { id: same ? saved.newId : null, text: same ? saved.newText : factText(widened(to)) },
    withdrawn: { id: same ? saved.withdrawn.id : null, text: same ? saved.withdrawn.text : withdrawnText({ old, day: STORY.changed, why: `a visitor's what-if ends the expanded models at FD ${to}`, by: 'the new note' }) } };
}
/** `rows` are the people under Ask. */
export function teachHere(rows, told) {
  const units = rows.map((r) => r.units);
  const what = ['model', 'serial code'].filter((k) => units.some((u) => stillMissing(u, [k]).length));
  return { live: false, asked: rows.length, of: told, what, lesson: { id: null, text: lessonText({ day: STORY.after, asked: rows.length, of: told, what, change: 'in this browser' }) } };
}
export function againHere(you, newText, others, lesson) {
  const notes = [{ id: 'new', kind: 'fact', text: newText }, ...others]; const a = answerLive(you.said, you.reading, notes);
  const missing = lesson && a.conclusion === 'cannot_tell' ? stillMissing(you.reading.units, ['model', 'serial code']) : [];
  return { live: false, agent: 'returns_desk', day: STORY.after, said: you.said, conclusion: a.conclusion, reply: missing.length ? askFirstReply(missing) : a.reply, asked_first: missing.length ? { missing } : null,
    notes: notes.map((n) => ({ ...n, applied: n.id === a.applied })) };
}
/** The next customer, without the desk. */
export function nextHere(newText) {
  const said = 'Is my dishwasher from your store on the recall list?', reading = readByWords(said); const a = answerLive(said, reading, [{ id: 'new', kind: 'fact', text: newText }]); const missing = stillMissing(reading.units, ['model', 'serial code']);
  return { live: false, said, without_lesson: a.reply, reply: askFirstReply(missing), asked_first: { missing } };
}
export const noticeHere = (a) => notice({ ...a, approved: true });

/** The visitor, in the shape of the saved people. */
export function youPerson(you) {
  const old = you.notes.find((n) => n.applied && parseRule(n.text)) ?? you.notes.find((n) => parseRule(n.text));
  return { id: 'you', name: 'You', first: 'You', day: you.day, channel: 'live chat', agent: 'store_chat', thread: you.said, reply: you.reply, conclusion: you.conclusion, reading: you.reading, sources: you.notes,
    v: old ? { answer: 'you', via: old.kind === 'document' ? 'the notice document' : 'the fact itself', second_reading: you.second } : undefined };
}
