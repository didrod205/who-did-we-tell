// Shared by every page of the demo: the saved run, small helpers, and the words and marks used for each group.
import { codeAt, codeLabel, modelsOf, parseRule, parseWithdrawn, rangeText, rowOf } from './engine/rule.js';
import { WIDER } from './engine/notices.js';
const V = new URL(import.meta.url).search; // the build puts a version here, so a new release never meets old files

export const REPO = 'https://github.com/didrod205/who-did-we-tell';
export const D = await (await fetch(`data.json${V}`)).json();
let recallFile = null;
export const recallData = () => (recallFile ??= fetch(`recalls.json${V}`).then((r) => r.json()));

export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];
export const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
/** A stored note on one line, without its heading. */
export const note = (t) => esc(String(t ?? '').replace(/^(Section:|#) /, '').replace(/\s+/g, ' '));
/** A note that holds a recall table, in at most four lines. The table itself folds away. Any other note is shown as it is. */
export function brief(text, model = null, remedy = true) {
  const gone = parseWithdrawn(String(text ?? '')), rule = gone?.rule ?? parseRule(String(text ?? '')); if (!rule) return `<p>${note(text)}</p>`;
  const row = rowOf(rule, model); const name = rule.whatIf ? 'A what-if range, not a real notice' : rule.notice === '18-013' ? 'Recall 16-003, as expanded by 18-013' : `Recall ${rule.notice} on its own`;
  return `<div class="brief"><p><b>${gone ? `Withdrawn: ${name[0].toLowerCase()}${name.slice(1)}` : name}</b></p><p>${row ? `${esc(model)}: ${rangeText(row)}` : model ? `${esc(model)}: not in this table` : `${modelsOf(rule).length} kinds of model, each with a range of serial codes`}</p>
    ${gone ? '<p>No agent may use it or save it again.</p>' : `${remedy && /power cord can overheat/i.test(text) ? '<p>Why: the power cord can overheat, a fire hazard.</p>' : ''}${remedy && /free inspection and repair/i.test(text) ? '<p>For one in the recall: stop using it, and contact the manufacturer for a free inspection and repair.</p>' : ''}`}
    <details><summary>The full note</summary><p>${note(text)}</p></details></div>`;
}
export const code = (k, text) => `<a href="${REPO}/blob/main/${D.code[k]}">${text}</a>`;

export const MONTHS = 'January February March April May June July August September October November December'.split(' ');
export const day = (d) => `${+d.slice(8)} ${MONTHS[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}`;
/** Serial codes are counted in months on the page, so a slider can move over them: 9401 comes right after 9312. */
export const weekCode = (n) => codeLabel(codeAt(n));
export const monthName = (n) => `${MONTHS[n % 12]} ${1920 + Math.floor(n / 12)}`;
/** Real or made up, in one sentence, with the notice to read. */
export const OWN = `<a href="${WIDER.url}">CPSC notice 18-013</a>`;

export const AGENT = { store_chat: 'Store chat', phone_notes: 'Phone notes', returns_desk: 'Returns desk', parts_repair: 'Parts and repair', recall_clerk: 'Recall clerk' };
export const SAID = {
  safe_to_use: 'not in the recall', stop_using: 'stop using it', cannot_tell: 'we cannot tell yet',
  no_basis: 'no basis for an answer', not_applicable: 'not a safety question',
};
export const GROUPS = {
  contact: ['Contact', 'The answer is different now.'],
  ask: ['Ask one question', 'We never learned enough to know.'],
  leave: ['Leave alone', 'The answer still holds, or was never about safety.'],
  person: ['A person reads it', 'Two readings of the chat disagree.'],
};
const MARK = {
  contact: '<rect x="1" y="1" width="18" height="18" fill="#b83a00"/><path d="M9 4h2.2v7.6H9zM9 13.6h2.2V16H9z" fill="#fff"/>',
  ask: '<circle cx="10" cy="10" r="8.6" fill="#fff" stroke="#15181a" stroke-width="1.8"/><path d="M7.4 7.9a2.6 2.6 0 1 1 3.9 2.3c-.9.5-1.3.9-1.3 1.9" fill="none" stroke="#15181a" stroke-width="1.8"/><circle cx="10" cy="14.5" r="1.2" fill="#15181a"/>',
  leave: '<circle cx="10" cy="10" r="5" fill="#a9b0ad"/>',
  person: '<path d="M10 1.2 18.8 10 10 18.8 1.2 10z" fill="#fff" stroke="#15181a" stroke-width="1.8"/><path d="M10 1.2 18.8 10 10 18.8z" fill="#15181a"/>',
  never: '<path d="M5 10h10" stroke="#4d5458" stroke-width="1.8" stroke-dasharray="2.4 1.8"/>',
};
export const mark = (g, style = '') => `<svg class="mk" viewBox="0 0 20 20" aria-hidden="true"${style && ` style="${style}"`}>${MARK[g]}</svg>`;

/** One chat, as a slip of paper. */
export function slip({ from, when, asked, who = 'You', reply, tag = '', cls = '' }) {
  return `<section class="slip ${cls}" aria-label="${esc(from)}"><header><span>${esc(from)}</span><span>${esc(when)}</span></header>
    <dl><dt>${esc(who)}</dt><dd>${esc(asked)}</dd><dt>The store's AI agent</dt><dd>${reply}</dd></dl>${tag}</section>`;
}
