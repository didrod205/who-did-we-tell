import { recheck, recheckYou, group, SAVED_WEEK } from './recheck.js';
import { askDesk, code as weekCode, findYou, load, save, youPerson } from './live.js';

const REPO = 'https://github.com/didrod205/who-did-we-tell';
const D = await (await fetch('data.json')).json();
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const main = $('#main');
const verdicts = new Map(D.verdicts.map((v) => [v.answer, v]));
const people = D.people.map((p) => ({ ...p, v: verdicts.get(p.id), first: p.name.split(' ')[0] }));
const byId = new Map(people.map((p) => [p.id, p]));
const oldIds = new Set(D.replaced.retired);
const MONTHS = 'January February March April May June July August September October November December'.split(' ');
const day = (d) => `${+d.slice(8)} ${MONTHS[+d.slice(5, 7) - 1]}`;
const AGENT = { store_chat: 'Store chat', phone_notes: 'Phone notes', returns_desk: 'Returns desk', parts_repair: 'Parts and repair', recall_clerk: 'Recall clerk' };
const SAID = { safe_to_use: 'keep using it', stop_using: 'stop using it', cannot_tell: 'we cannot tell yet', no_basis: 'no basis for an answer', not_applicable: 'not a safety question' };
const GROUPS = {
  contact: ['Contact', 'The answer is different now.'], ask: ['Ask one question', 'We never learned enough to know.'],
  leave: ['Leave alone', 'The answer still holds, or was never about safety.'], person: ['A person reads it', 'Two readings of the chat disagree.'],
};
const PLACES = [
  ['the notice document', 'The notice document', 'Filed 2 November in the knowledge base'], ['the fact itself', 'The shared note', 'Written 2 November from the notice'],
  ['weekly quick sheet', 'The weekly quick sheet', 'An agent rewrote the note on 9 November'], ['same range, no link: found by its wording', 'A note retyped by hand', 'No link back. Found by its wording'],
];
const MARK = {
  contact: '<rect x="1" y="1" width="18" height="18" fill="#b83a00"/><path d="M9 4h2.2v7.6H9zM9 13.6h2.2V16H9z" fill="#fff"/>',
  ask: '<circle cx="10" cy="10" r="8.6" fill="#fff" stroke="#15181a" stroke-width="1.8"/><path d="M7.4 7.9a2.6 2.6 0 1 1 3.9 2.3c-.9.5-1.3.9-1.3 1.9" fill="none" stroke="#15181a" stroke-width="1.8"/><circle cx="10" cy="14.5" r="1.2" fill="#15181a"/>',
  leave: '<circle cx="10" cy="10" r="5" fill="#a9b0ad"/>',
  person: '<path d="M10 1.2 18.8 10 10 18.8 1.2 10z" fill="#fff" stroke="#15181a" stroke-width="1.8"/><path d="M10 1.2 18.8 10 10 18.8z" fill="#15181a"/>',
  never: '<path d="M5 10h10" stroke="#4d5458" stroke-width="1.8" stroke-dasharray="2.4 1.8"/>',
};
const mark = (g, style = '') => `<svg class="mk" viewBox="0 0 20 20" aria-hidden="true"${style && ` style="${style}"`}>${MARK[g]}</svg>`;
const S = { week: SAVED_WEEK, seen: D.leads.contact, edits: {}, approved: {}, you: load(), label: { model: 'QT-417', week: 27 } };

// The visitor stands among the saved people once they have asked something.
let memo = {}; let me = null;
function setYou(you) { S.you = you; save(you); me = you && youPerson(you); memo = {}; if (me) byId.set('you', me); else byId.delete('you'); }
const everyone = () => me ? [me, ...people] : people;
function results() { return memo[S.week] ??= new Map(everyone().map((p) => { const r = p === me ? recheckYou(S.you, me, S.week) : recheck(p, p.v, D.texts, oldIds, S.week); return [p.id, { r, g: group(r) }]; })); }
const count = (g) => [...results().values()].filter((x) => x.g === g).length;
const isSaved = () => S.week === SAVED_WEEK;
const whatIf = () => isSaved() ? '' : me ? `<p class="whatif still"><b>You ended the recall at week ${S.week}.</b> <span>In the saved run it ended at week ${SAVED_WEEK}.</span></p>` : `<p class="whatif"><b>Your what-if, not the saved run.</b> <span>The recall ends at week ${S.week}.</span> <button type="button" data-reset>Go back to week ${SAVED_WEEK}</button></p>`;
const go = (back, backText, next, nextText) => `<div class="go">${next ? `<a class="btn" href="#${next}">${nextText}</a>` : ''}<a class="back" href="#${back}">${backText}</a></div>`;
const code = (k, text) => `<a href="${REPO}/blob/main/${D.code[k]}">${text}</a>`;

const STEPS = [['ask', 'Ask'], ['change', 'Change'], ['people', 'People'], ['after', 'After'], ['learning', 'Learning'], ['measured', 'Measured'], ['meko', 'Meko']];
const note = (t) => esc(t.replace(/^Section: /, '').replace(/\s+/g, ' '));

// ---------- 0. start ----------
function start() {
  const n = byId.get(D.leads.contact);
  const reply = esc(n.reply).replace('You can keep using it.', '<mark>You can keep using it.</mark>');
  main.innerHTML = `<div class="start">
    <div><h1>Who did we tell?</h1><p class="sub">Your AI agents share one memory. When a fact changes, fixing that memory does not reach the people they already answered.</p></div>
    <div class="story"><section class="slip" aria-label="A phone call on 12 November"><header><span>Phone call<span class="wide">, Quaymont Home</span></span><span>${day(n.day)} 2026</span></header>
      <dl><dt>The caller, ${esc(n.name)}</dt><dd>${esc(n.thread.replace('Phone note: caller has', 'Caller has'))}</dd><dt>The store's AI agent</dt><dd>${reply}</dd></dl></section>
      <section class="notice-in" aria-label="Recall notice"><span class="small">Eleven days later, ${day(D.change.day)}</span><b>Heater recall extended: weeks&nbsp;10&nbsp;to&nbsp;31</b><p>Her heater is from week 27. Nobody has told her yet.</p></section></div>
    <div class="act"><a class="btn" href="#ask">Ask the store about a heater</a><a class="back" href="#change">Skip to the saved run</a></div></div>
    <section class="real" id="real" aria-label="Real recalls"></section>`;
  realRecalls();
}
let R92 = null;
/** Real US recalls. Every number on screen is counted from the file, and only the notices that state a number are added up. */
async function realRecalls(all = false) {
  R92 ??= await fetch('recalls.json').then((r) => r.json()); const box = $('#real'); if (!box) return;
  const stated = R92.recalls.filter((r) => r.units_basis === 'stated'); const sum = stated.reduce((n, r) => n + r.units_added, 0); const rest = R92.recalls.length - stated.length;
  const list = all ? [...R92.recalls].sort((a, b) => b.date.localeCompare(a.date)) : [...stated].sort((a, b) => b.units_added - a.units_added).slice(0, 5);
  box.innerHTML = `<h2>Real recalls grow like this one</h2><p>Of ${R92.covers.recalls.toLocaleString('en-US')} US recall notices from ${R92.covers.from.slice(0, 4)} to ${+R92.covers.to.slice(8)} ${MONTHS[+R92.covers.to.slice(5, 7) - 1]} ${R92.covers.to.slice(0, 4)}, <b>${R92.recalls.length} widened an earlier recall</b>. ${stated.length} of them say how many units they added, <b>about ${(sum / 1e6).toFixed(1)} million</b> together. The other ${rest} are not in that number.</p>
  <table class="grown"><thead><tr><th>Notice</th><th>Units added</th></tr></thead><tbody>${list.map((r, i) => `<tr><th scope="row"><button type="button" aria-expanded="false" aria-controls="g${i}"><span class="small">${+r.date.slice(8)} ${MONTHS[+r.date.slice(5, 7) - 1].slice(0, 3)} ${r.date.slice(0, 4)}</span><span>${esc(r.title)}</span></button></th><td>${r.units_basis === 'stated' ? r.units_added.toLocaleString('en-US') : '<span class="small">not stated</span>'}</td></tr>
    <tr id="g${i}" class="more" hidden><td colspan="2"><dl><dt>Before</dt><dd>${esc(r.before)}</dd><dt>After</dt><dd>${esc(r.after)}</dd></dl><p><a href="${esc(r.earlier.url)}">Earlier notice</a>, <a href="${esc(r.url)}">wider notice</a> at cpsc.gov</p></td></tr>`).join('')}</tbody></table>
  <p class="small">${all ? 'Newest first.' : 'The five largest.'} <button type="button" class="linkish" data-all>${all ? 'Show the five largest' : `Show all ${R92.recalls.length}`}</button> <a href="${REPO}#recalls-really-do-grow">How we counted</a>. Before and after are in our words. The CPSC has not checked this list.</p>`;
  for (const b of $$('.grown button', box)) b.addEventListener('click', () => { const row = $(`#${b.getAttribute('aria-controls')}`); row.hidden = !row.hidden; b.setAttribute('aria-expanded', String(!row.hidden)); });
  $('[data-all]', box).addEventListener('click', async () => { await realRecalls(!all); $('[data-all]').focus(); });
}

// ---------- 1. ask ----------
const WHY = { you: 'You have used your three live questions for today.', today: 'Today\'s live questions are used up.', total: 'The live questions set aside for now are used up.', error: 'We could not reach it just now.' };
const savedNotes = () => { const oldFact = D.memories.find((m) => oldIds.has(m.id) && m.kind === 'fact'); const rows = [{ id: oldFact.id, kind: 'fact', text: D.texts[oldFact.id] ?? oldFact.text }]; for (const p of people) for (const q of p.sources) if (q.kind === 'memory' && !rows.some((r) => r.id === q.id)) rows.push({ id: q.id, kind: q.kind, text: D.texts[q.id] }); return rows; };
const examples = () => [`My ${S.label.model} says ${weekCode(S.label.week)} on the label. Is it safe to keep using?`, 'Can I leave my heater on overnight?', `How do I reset my ${S.label.model}?`];
const pickers = (l, id) => `<label for="${id}m">Model</label><select id="${id}m">${['QT-417', 'QT-560'].map((m) => `<option${m === l.model ? ' selected' : ''}>${m}</option>`).join('')}</select><label for="${id}w">Build week</label><select id="${id}w">${Array.from({ length: 36 }, (_, i) => i + 5).map((w) => `<option value="${w}"${w === l.week ? ' selected' : ''}>${weekCode(w)}</option>`).join('')}</select>`;
const HEATER = `<svg class="heater" viewBox="0 0 320 190" role="img" aria-label="A small heater with a label"><g fill="none" stroke="#15181a" stroke-width="3"><rect x="22" y="14" width="276" height="146" rx="10" fill="#fff"/><path d="M52 160v16h34v-16M234 160v16h34v-16" fill="#15181a"/>${Array.from({ length: 11 }, (_, i) => `<path d="M${46 + i * 14} 38v98"/>`).join('')}<circle cx="252" cy="54" r="15"/><path d="M252 54l8-9"/></g><rect x="222" y="98" width="60" height="40" fill="#d9dddb" stroke="#15181a" stroke-width="2"/><path d="M230 110h44M230 119h44M230 128h26" stroke="#15181a" stroke-width="2.4"/></svg>`;
function receipt(y) {
  const used = y.notes.filter((n) => n.applied), rest = y.notes.filter((n) => !n.applied);
  return `<h2>What it had to go on</h2><ul class="notes">${used.map((n) => `<li class="used"><span>Used</span><span>${note(n.text)}</span></li>`).join('')}${used.length ? '' : '<li><span>Used</span><span>None</span></li>'}</ul>
  ${rest.length ? `<details><summary>${rest.length} more it got and did not use</summary><ul class="notes">${rest.map((n) => `<li><span>${n.s}</span><span>${note(n.text)}</span></li>`).join('')}</ul></details>` : ''}
  ${y.live && y.setAside ? `<p class="small" style="margin-top:10px">${y.setAside} more came from outside the store's own notes, such as what Meko picked up from earlier visitors. The agent left ${y.setAside === 1 ? 'it' : 'them'} out.</p>` : ''}
  ${y.live ? `<table class="ids"><tbody><tr><th>Meko conversation</th><td class="id">${esc(y.conversation)}</td></tr><tr><th>Turn</th><td class="id">${esc(y.message)}</td></tr></tbody></table>` : ''}`;
}
function askPage() {
  const y = S.you;
  if (y) {
    main.innerHTML = `<h1>${{ safe_to_use: 'You were told to keep using it', stop_using: 'You were told to stop using it' }[y.conclusion] ?? 'You have an answer'}</h1>
    <p class="tag">${y.live ? `<b>Live, answered now</b> <span>The agent searched Meko Cloud and saved this turn there. ${y.left ? `You have ${y.left} live question${y.left > 1 ? 's' : ''} left today.` : 'That was your last live question today.'}</span>` : `<b class="rest">Live desk is resting. This answer uses the saved memory.</b> <span>${WHY[y.why] ?? WHY.error} The rule is the same, and it runs in your browser.</span>`}</p>
    <div class="two"><section class="slip" aria-label="Your chat"><header><span>Store chat<span class="wide">, Quaymont Home</span></span><span>${day(y.day)} ${y.day.slice(0, 4)}</span></header><dl><dt>You</dt><dd>${esc(y.said)}</dd><dt>The store's AI agent</dt><dd>${esc(y.reply)}</dd></dl></section>
    <section class="rcpt">${receipt(y)}</section></div>
    <div class="go"><a class="btn" href="#change">Three weeks pass. The recall grows.</a><button type="button" class="linkish" id="again">Ask something else</button></div>`;
    $('#again').addEventListener('click', () => { setYou(null); if (S.seen === 'you') S.seen = D.leads.contact; render(); });
    return;
  }
  main.innerHTML = `<h1>Ask the store about your heater</h1><p class="sub">Say you bought this one from us. Ask what you would really ask.</p>
  <form class="desk"><section class="plate" aria-label="Your heater">${HEATER}<div class="tagcard"><p class="small">The label underneath. You can change it.</p><div class="picks">${pickers(S.label, 'l')}</div><p class="small">${weekCode(S.label.week)} means week ${S.label.week} of 2026.</p></div></section>
  <section class="talk"><div class="tries" role="group" aria-label="Examples">${['Give the label', 'Leave it out', 'Something else'].map((t, i) => `<button type="button" data-try="${i}"><b>${t}</b><span></span></button>`).join('')}</div>
    <label for="q">Your question</label><textarea id="q" maxlength="200" rows="3"></textarea>
    <p class="small"><span id="left"></span> characters left. The label and your question are saved in our Meko account. No other visitor can see them. Please leave out names and other personal details.</p>
    <button class="btn" id="send">Ask</button><p id="state" role="status" class="small"></p></section></form>`;
  const q = $('#q'), send = $('#send'); let picked = 0;
  const count = () => { $('#left').textContent = 200 - q.value.length; send.disabled = !q.value.trim(); };
  const paint = () => { const e = examples(); $$('[data-try]').forEach((b, i) => { $('span', b).textContent = e[i]; b.setAttribute('aria-pressed', String(i === picked)); }); if (picked >= 0) q.value = e[picked]; $('.tagcard p:last-child').textContent = `${weekCode(S.label.week)} means week ${S.label.week} of 2026.`; count(); };
  for (const b of $$('[data-try]')) b.addEventListener('click', () => { picked = +b.dataset.try; paint(); });
  q.addEventListener('input', () => { picked = -1; $$('[data-try]').forEach((b) => b.setAttribute('aria-pressed', 'false')); count(); });
  $('#lm').addEventListener('change', (e) => { S.label.model = e.target.value; paint(); }); $('#lw').addEventListener('change', (e) => { S.label.week = +e.target.value; paint(); });
  $('.desk').addEventListener('submit', async (e) => {
    e.preventDefault(); if (send.disabled) return; send.disabled = true; q.readOnly = true; send.textContent = 'Asking'; $('#state').textContent = 'The agent is searching the shared memory.';
    const you = await askDesk(q.value, { ...S.label }, savedNotes()); setYou(you); S.seen = 'you'; if (location.hash === '#ask') render();
  });
  paint();
}

// ---------- 1. the change ----------
const MIN = 5, MAX = 40, N = MAX - MIN + 1;
const x = (w) => (w - MIN + 0.5) / N * 100;
const weekOf = (p) => p === me && S.you.told?.model === 'QT-417' ? S.you.told.week : Math.max(0, ...p.reading.units.filter((u) => u.model === 'QT-417' && u.code?.year === 2026).map((u) => u.code.week));
function change() {
  const all = everyone(); const placed = all.map((p) => ({ p, w: weekOf(p) })).filter((q) => q.w >= MIN && q.w <= MAX).sort((a, b) => a.w - b.w || (a.p === me) - (b.p === me));
  main.innerHTML = `<h1>${me ? 'Three weeks pass. The recall grows.' : 'The recall grew. Whose answer changes?'}</h1><p class="sub">${me ? 'You decide how far. Drag the last week, and a fixed rule works every answer out again, yours too.' : 'Drag the last week. A fixed rule works every answer out again as you move.'}</p>
  <section class="band" aria-label="Build weeks">
    <p class="small cap">Each mark is one customer, at the build week on their heater's label. The other ${all.length - placed.length} gave no week, have another model, or asked about something else.</p>
    <div class="strip"><div class="dots${me ? ' with' : ''}" aria-hidden="true">${placed.map((q) => `<span data-dot="${q.p.id}"></span>`).join('')}</div>
      <div class="rng"><i style="left:${x(9.5)}%;width:${x(22.5) - x(9.5)}%"></i><b class="lab" style="left:${x(9.5)}%">2 November<span class="wide">: weeks 10 to 22</span></b></div>
      <div class="rng"><i style="left:${x(9.5)}%;width:${x(22.5) - x(9.5)}%"></i><i class="add"></i><b class="lab" style="left:${x(9.5)}%">23 November</b>
        <input type="range" min="${MIN}" max="${MAX}" step="1" value="${S.week}" aria-label="Last recalled build week"><div class="grip"></div></div>
      <div class="axis" aria-hidden="true">${[5, 10, 15, 20, 25, 30, 35, 40].map((w) => `<span style="left:${x(w)}%">${w}</span>`).join('')}</div></div>
    <div class="ctl"><button type="button" data-d="-1" aria-label="One week less">&minus;</button><button type="button" data-d="1" aria-label="One week more">+</button><output>Weeks 10 to ${S.week}</output><div id="wi"></div></div>
  </section>
  <dl class="tally">${Object.entries(GROUPS).map(([g, [t]]) => `<div>${mark(g)}<dd><strong data-n="${g}"></strong></dd><dt>${t}</dt></div>`).join('')}</dl>
  <ul class="three">${(me ? ['you', D.leads.ask, D.leads.leave] : ['contact', 'ask', 'leave'].map((k) => D.leads[k])).map((id) => `<li data-lead="${id}"></li>`).join('')}</ul>
  <p class="vh" role="status" id="say"></p>
  ${me ? go('ask', 'Back to your answer', 'people', 'Find everyone we told') : go('start', 'Back to the start', 'people', 'See everyone we told')}`;
  const input = $('input[type=range]');
  const dots = $('.dots');
  const about = { [D.leads.contact]: 'heater in the baby\'s room, week 27', [D.leads.ask]: 'heater in a rental, week not known', [D.leads.leave]: 'heater for a daughter\'s dorm, week 32', you: me && (weekOf(me) ? `heater you asked about, week ${weekOf(me)}` : me.reading.topic === 'other' ? 'not a safety question' : 'we never learned your build week') };
  const paint = () => {
    const R = results(); const col = dots.clientWidth / N; const size = Math.min(20, Math.max(9, col - 1)); const pile = {};
    dots.style.setProperty('--dot', `${size}px`);
    for (const { p, w } of placed) { const k = pile[w] = (pile[w] ?? 0) + 1; $(`[data-dot="${p.id}"]`).innerHTML = mark(R.get(p.id).g, `left:${x(w)}%;bottom:${4 + (k - 1) * (size + 2)}px`) + (p === me ? `<b class="me" style="left:${x(w)}%;bottom:${8 + k * (size + 2)}px">You</b>` : ''); }
    $('.add').style.cssText = `left:${x(22.5)}%;width:${x(S.week + .5) - x(22.5)}%`; $('.grip').style.left = `${x(S.week + .5)}%`;
    input.value = S.week; input.setAttribute('aria-valuetext', `week ${S.week}`); $('output').textContent = `Weeks 10 to ${S.week}`;
    $('[data-d="-1"]').disabled = S.week <= 23; $('[data-d="1"]').disabled = S.week >= MAX;
    for (const g of Object.keys(GROUPS)) $(`[data-n="${g}"]`).textContent = count(g);
    for (const li of $$('[data-lead]')) { const p = byId.get(li.dataset.lead); const g = R.get(p.id).g; li.innerHTML = `${mark(g === 'never' ? 'never' : g)}<span><b>${esc(p.name)}</b>, ${about[p.id]}</span><b${g === 'contact' ? ' class="warn"' : ''}>${GROUPS[g]?.[0] ?? 'Not touched'}</b>`; }
    $('#wi').innerHTML = whatIf() || `<p class="whatif still"><b>The saved run${me ? ', plus you' : ''}.</b> <span>The recall ends at week 31.</span></p>`;
  };
  const set = (w) => { S.week = Math.min(MAX, Math.max(23, w)); paint(); clearTimeout(set.t); set.t = setTimeout(() => { const s = $('#say'); if (s) s.textContent = `Weeks 10 to ${S.week}. Contact ${count('contact')}, ask ${count('ask')}, leave alone ${count('leave')}, a person reads ${count('person')}.${isSaved() ? '' : ' Your what-if, not the saved run.'}`; }, 400); };
  input.addEventListener('input', () => set(+input.value));
  for (const b of $$('[data-d]')) b.addEventListener('click', () => set(S.week + +b.dataset.d));
  repaint = paint; paint();
}

// ---------- 2. the people ----------
const placeOf = (p) => PLACES.find((q) => q[0] === p.v?.via);
function route(p, g) {
  if (!p.v) return 'Never shown the old fact, so there is nothing to work out again.';
  const mid = p.v.via === 'weekly quick sheet' ? 'the shared note, then the weekly quick sheet' : p.v.via.startsWith('same range') ? 'the shared note, then a note retyped by hand' : placeOf(p)[1].toLowerCase();
  return `The old range reached this answer through ${mid}.`;
}
function peoplePage() {
  const R = results(); const folk = everyone(); const never = folk.filter((p) => !p.v); const mine = me?.v; if (mine && !S.metYou) { S.seen = 'you'; S.metYou = true; }
  main.innerHTML = `<h1>The old range was in view for ${folk.length - never.length} answers${mine ? '. One was yours.' : ''}</h1><p class="sub">Not all of them need a message. Pick anyone to see how the old range reached them.</p>${whatIf()}
  <div class="who"></div>
  <div class="flow"><svg class="wires" aria-hidden="true"></svg>
    <div class="from"><p class="root">The old range: weeks 10 to 22. It was in four places.</p>${PLACES.map(([k, t, s]) => `<div class="place" data-place="${esc(k)}"><b>${t}</b><strong>${folk.filter((p) => p.v?.via === k).length}</strong><span>${s}</span></div>`).join('')}</div>
    <div class="to">${Object.entries(GROUPS).map(([g, [t, s]]) => { const list = folk.filter((p) => R.get(p.id).g === g); return `<section class="lot"><h2><span>${list.length}</span> ${t}</h2><p>${s}</p><div class="marks" role="group" aria-label="${t}">${list.map((p) => `<button type="button" data-p="${p.id}" tabindex="-1" aria-label="${esc(p.name)}, ${t}"${p === me ? ' class="mine"' : ''}>${mark(g)}${p === me ? 'You' : ''}</button>`).join('')}</div></section>`; }).join('')}
    <p class="small" style="padding:10px 0 0 18px;border-top:1px solid var(--ink)">${never.length} more people asked something else and were never shown the old range.</p></div></div>
  <p class="small wide" style="margin-top:14px">Lines show the note each answer used. If it used none, the line starts at an old note it was shown.</p>
  ${go('change', 'Back to the change')}`;
  const buttons = $$('[data-p]');
  const wires = $('.wires');
  const draw = () => {
    const box = $('.flow').getBoundingClientRect(); if (!wires.getClientRects().length) return;
    const lane = {};
    wires.innerHTML = buttons.map((b) => {
      const p = byId.get(b.dataset.p); const a = $(`[data-place="${p.v.via}"]`).getBoundingClientRect(); const m = b.getBoundingClientRect(); const lot = b.closest('.lot').getBoundingClientRect();
      const k = lane[p.v.via] = (lane[p.v.via] ?? 0) + 1; const total = folk.filter((q) => q.v?.via === p.v.via).length;
      const x1 = a.right - box.left, y1 = a.top - box.top + a.height * (k / (total + 1)), x2 = lot.left - box.left + 14, y2 = m.top - box.top + m.height / 2, c = (x2 - x1) / 2;
      return `<path data-w="${p.id}" d="M${x1} ${y1}C${x1 + c} ${y1} ${x2 - c} ${y2} ${x2} ${y2}"/>`;
    }).join('');
    show(S.seen);
  };
  const show = (id) => {
    const p = byId.get(id); const g = R.get(id).g; S.seen = id;
    for (const b of buttons) { const on = b.dataset.p === id; b.classList.toggle('on', on); b.tabIndex = on ? 0 : -1; }
    for (const w of $$('path', wires)) w.setAttribute('class', w.dataset.w === id ? `on ${g}` : '');
    const on = $('path.on', wires); if (on) wires.append(on);
    for (const f of $$('.place')) f.classList.toggle('on', f.dataset.place === p.v?.via);
    const who = $('.who'); who.className = `who ${g}`;
    who.innerHTML = `<div><p class="path">${esc(p.name)}, ${day(p.day)}. ${GROUPS[g][0]}.</p><p>${route(p, g)}</p>${p === me ? '<p class="small found"></p>' : ''}</div><a class="btn" href="#person/${id}">${p === me ? 'What we would tell you' : `Open ${esc(p.first)}'s page`}</a>`; if (p === me) lookUpYou();
  };
  if (!byId.get(S.seen)?.v) S.seen = D.leads.contact;
  for (const b of buttons) {
    b.addEventListener('mouseenter', () => show(b.dataset.p)); b.addEventListener('focus', () => show(b.dataset.p));
    b.addEventListener('click', () => { if (matchMedia('(hover:hover)').matches) location.hash = `person/${b.dataset.p}`; else show(b.dataset.p); });
    b.addEventListener('keydown', (e) => { const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!step) return; e.preventDefault(); buttons[(buttons.indexOf(b) + step + buttons.length) % buttons.length].focus(); });
  }
  show(S.seen); draw(); repaint = draw; document.fonts?.ready.then(() => repaint === draw && draw());
}

// ---------- 3. one person ----------
/** Reads the visitor's receipt back from Meko, once, and says so wherever a place for it is on screen. */
async function lookUpYou() {
  const y = S.you; const say = (t) => { for (const f of $$('.found')) f.innerHTML = t; };
  if (!y.live) return say('The live desk was resting, so this chat is only in your browser.');
  if (!y.found) { say('Reading your receipt back from Meko.'); y.asking ??= findYou(y); const f = await y.asking; delete y.asking; if (S.you !== y) return; if (!f) return say('Meko could not be read just now, so this uses the copy in your browser.'); setYou({ ...y, reading: f.reading, second: f.second, found: { trace: f.trace, message: f.message } }); }
  say(`Receipt read back from Meko. Conversation <span class="id">${esc(y.conversation)}</span>`);
}
function youPage() {
  const y = S.you, p = me; const { r, g } = results().get('you'); S.seen = 'you'; const wk = weekOf(p);
  const told = { safe_to_use: 'keep using it', stop_using: 'stop using it', cannot_tell: 'check your label', no_basis: 'wait for a colleague' }[y.conclusion];
  const head = { contact: ['We told you.', y.told ? `Your label says ${weekCode(y.told.week)}, and the recall now runs to week ${S.week}.` : `On ${day(y.day)} our agent told you to ${told}. The recall now runs to week ${S.week}${wk ? `, and your heater is from week ${wk}` : ''}.`],
    ask: ['We told you, but never learned enough', 'Your question did not give the model and the build week, so the rule cannot place you. One question settles it.'],
    leave: ['You do not need to hear from us', r?.answered || r?.bucket === 'no_change' ? `${r.why} The recall now runs to week ${S.week}.` : r?.why], person: ['A person should read your chat', r?.why], never: ['You were never told the old range', 'There is nothing to correct.'] }[g];
  main.innerHTML = `<nav class="pick" aria-label="People"><a href="#people">Everyone</a><a href="#person/you" aria-current="page">You</a>${['contact', 'ask', 'leave'].map((k) => { const q = byId.get(D.leads[k]); return `<a href="#person/${q.id}">${esc(q.name)}</a>`; }).join('')}</nav>
  <h1>${head[0]}</h1><p class="result">${mark(g)}<span>${esc(head[1])}</span></p>${whatIf()}
  <div class="two"><section class="fix" aria-label="${g === 'ask' ? 'One question' : 'Message'}">${
    g === 'ask' ? `<div class="letter"><header>To you, from Quaymont Home</header><p>${esc(r.draft)}</p></div><form class="reply"><h2>Look at your label again</h2><div class="picks">${pickers(y.label, 'a')}</div><button class="btn">Send my label</button></form>`
    : g === 'contact' || r?.answered ? `<div class="letter"><header>To you, from Quaymont Home</header><p>${esc(r.draft)}</p></div><p class="small">Written by code from the dates and ranges. In a real store a person approves it first. Nothing is sent.</p>`
    : g === 'person' ? `<h2>No message yet</h2><p>We do not count "could not check" as "no problem".</p>`
    : `<h2>No message</h2><p>${r?.next === 'safe_to_use' ? 'What we told you still holds. A message would only worry you.' : r?.next === 'stop_using' ? 'We already told you to stop using it, and that still holds.' : 'Your answer did not rest on the old range.'}</p>`}</section>
  <div><dl class="book">
    <div><dt>You asked</dt><dd><p class="small">${day(y.day)}, store chat</p><p class="said">${esc(y.said)}</p></dd></div>
    <div><dt>We answered</dt><dd class="said">${esc(y.reply)}</dd></div>
    <div><dt>It rested on</dt><dd>${y.notes.filter((n) => n.applied).map((n) => note(n.text)).join('<br>') || 'No note.'}</dd></div>
    ${y.told ? `<div><dt>You told us later</dt><dd>${esc(y.told.model)}, ${weekCode(y.told.week)}. <span class="small">Kept in your browser only.</span></dd></div>` : ''}
    ${r ? `<div><dt>Worked out again</dt><dd><dl class="turn"><dt style="all:unset">Told then</dt><b>${SAID[r.old]}</b><dt style="all:unset">Weeks 10 to ${S.week} put in</dt><b${g === 'contact' ? ' class="warn"' : ''}>${SAID[r.next] ?? 'not checked'}</b></dl></dd></div>` : ''}
    <div><dt>Where it is kept</dt><dd class="small found"></dd></div></dl></div></div>
  ${go('people', 'Back to everyone', 'after', 'Retire the old range')}`;
  $('.reply')?.addEventListener('submit', (e) => { e.preventDefault(); setYou({ ...S.you, told: { model: $('#am').value, week: +$('#aw').value } }); render(); });
  lookUpYou();
}
function personPage(id) {
  if (id === 'you' && me) return youPage();
  const p = byId.get(id) ?? byId.get(D.leads.contact); S.seen = p.id;
  const { r, g } = results().get(p.id); const step = (t) => D.stories[p.id].find((s) => s.title.includes(t))?.text ?? '';
  const used = p.sources.find((s) => s.applied); const from = step('used one of them').replace(/^"[\s\S]*?" (?=Written by|This is|No link|It )/, '');
  const [t, s] = g === 'never' ? ['Never shown the old fact', 'There is nothing to work out again.'] : GROUPS[g];
  const held = p.sources.some((q) => !q.shown);
  const msg = r?.draft ? (isSaved() ? p.v.draft : r.draft) : null; const key = `${p.id}@${S.week}`; const text = S.edits[key] ?? msg;
  main.innerHTML = `<nav class="pick" aria-label="People"><a href="#people">Everyone</a>${me ? '<a href="#person/you">You</a>' : ''}${['contact', 'ask', 'leave'].map((k) => { const q = byId.get(D.leads[k]); return `<a href="#person/${q.id}"${q.id === p.id ? ' aria-current="page"' : ''}>${esc(q.name)}</a>`; }).join('')}</nav>
  <h1>What did we tell ${esc(p.first)}, and why?</h1><p class="result">${mark(g)}<span><b>${t}.</b> ${esc(r?.why ?? s)}</span></p>${whatIf()}
  <div class="two"><div><dl class="book">
    <div><dt>${esc(p.first)} asked</dt><dd><p class="small">${day(p.day)}, ${esc(AGENT[p.agent])}</p><p class="said">${esc(p.thread)}</p></dd></div>
    <div><dt>The agent looked it up</dt><dd><p>${esc(step('looked it up'))}</p><ul class="notes">${p.sources.filter((q) => oldIds.has(q.id)).sort((a, b) => b.applied - a.applied).map((q) => `<li${q.applied ? ' class="used"' : ''}><span>${q.applied ? 'Used' : q.shown ? 'Not used' : 'Held back'}</span><span>${esc(D.texts[q.id].replace(/^Section: /, '').replace(/\s+/g, ' '))}</span></li>`).join('')}${p.sources.some((q) => !oldIds.has(q.id)) ? `<li><span>Not used</span><span>${p.sources.filter((q) => !oldIds.has(q.id)).length} notes about other things, listed below under the source ids.</span></li>` : ''}</ul>${held ? '<p class="small">Phone and returns staff work from the quick sheet, so the notice and the shared note are held back.</p>' : ''}</dd></div>
    ${used ? `<div><dt>It used one note</dt><dd>${esc(from)}</dd></div>` : ''}
    <div><dt>A fixed rule decided</dt><dd>${esc(step('fixed rule'))}</dd></div>
    <div><dt>The agent answered</dt><dd class="said">${esc(p.reply)}</dd></div>
    ${r ? `<div><dt>Worked out again</dt><dd><dl class="turn"><dt style="all:unset">Told then</dt><b>${SAID[r.old]}</b><dt style="all:unset">Old range taken away</dt><b>${SAID[r.without] ?? 'not checked'}</b><dt style="all:unset">Weeks 10 to ${S.week} put in</dt><b${g === 'contact' ? ' class="warn"' : ''}>${SAID[r.next] ?? 'not checked'}</b></dl></dd></div>` : ''}
  </dl>
  <details><summary>Trace it to the source</summary><p class="small">Meko's own log of this conversation, and the ids in the saved run.</p>
    <table><thead><tr><th>Call</th><th>Agent</th><th>Memories</th><th>Documents</th></tr></thead><tbody>${D.traces[p.id].map((q) => `<tr><td class="id">${esc(q.tool)}</td><td>${esc(AGENT[q.agent] ?? q.agent)}</td><td>${q.memories}</td><td>${q.knowledge}</td></tr>`).join('')}</tbody></table>
    <table><tbody><tr><th>Conversation</th><td class="id">${p.conversation}</td></tr><tr><th>Turn</th><td class="id">${p.message}</td></tr>${p.sources.map((q) => `<tr><th>${q.s}, ${q.kind === 'derived' ? 'quick sheet' : q.kind}</th><td><span class="id">${q.id}</span><br>${esc(D.texts[q.id].replace(/^Section: /, '').replace(/\s+/g, ' '))}</td></tr>`).join('')}</tbody></table></details></div>
  <section class="msg" aria-label="Message">${msg ? `<h2><label for="m">Message to ${esc(p.first)}</label></h2><p class="small">Written by code from the dates and ranges. Change any word.</p><textarea id="m" spellcheck="true">${esc(text)}</textarea><button class="btn" type="button" id="ok">Approve this message</button><p id="done" role="status" class="small" style="margin-top:10px"></p>`
    : g === 'person' ? `<h2>No message yet</h2><p style="margin-top:10px">A person reads this chat first. We do not count "could not check" as "no problem".</p>`
    : g === 'leave' ? `<h2>No message</h2><p style="margin-top:10px">${r.next === 'safe_to_use' ? `The answer still holds with weeks 10 to ${S.week}. Writing to ${esc(p.first)} would only cause worry.` : 'The new range does not change what we said.'}</p>` : `<h2>No message</h2><p style="margin-top:10px">This answer did not come from the old range.</p>`}</section></div>
  ${go('people', 'Back to everyone', 'after', 'Retire the old range')}`;
  if (msg) {
    const box = $('#m'), ok = $('#ok'), done = $('#done');
    const paint = () => { const yes = S.approved[key]; box.readOnly = !!yes; ok.textContent = yes ? 'Take back approval' : 'Approve this message'; ok.classList.toggle('plain', !!yes); done.innerHTML = yes ? '<span class="ok">You approved this message.</span> Nothing is sent. It stays in this browser tab.' : 'Nothing goes out without a person. In the saved run a script pressed this button.'; };
    box.addEventListener('input', () => { S.edits[key] = box.value; ok.disabled = !box.value.trim(); });
    ok.addEventListener('click', () => { S.approved[key] = !S.approved[key]; paint(); }); paint();
  }
}

// ---------- 4. after ----------
function report() {
  const sec = Object.fromEntries(D.report.split(/\n#{2,3} /).slice(1).map((b) => [b.slice(0, b.indexOf('\n')), b.slice(b.indexOf('\n') + 1).trim()]));
  const bullets = (k) => sec[k].split('\n').filter((l) => l.startsWith('- ')).map((l) => l.slice(2));
  const rows = sec['Who had been told'].split('\n').filter((l) => /^\| [A-Z]/.test(l) && !l.startsWith('| Result')).map((l) => l.split('|').slice(1, 3).map((c) => c.trim()));
  const names = (k) => bullets(k).map((l) => /^(.*?), (.*?), (\d{4}-\d\d-\d\d)/.exec(l)).map((m) => `<li>${esc(m[1])}, ${day(m[3])}</li>`).join('');
  const ok = bullets('Who approved what'); const messages = ok.filter((l) => l.startsWith('customer message')).length;
  return `<article class="paper"><h2>Recall notice for a shared fact</h2><p class="small" style="margin-top:10px">Made-up store, products and customers. No message was sent.</p>
    <h3>What changed</h3>${bullets('What changed').map((l) => `<p>${esc(l)}</p>`).join('')}
    <h3>Who had been told</h3><p>${esc(sec['Who had been told'].split('\n')[0])}</p><table><tbody>${rows.map(([a, b]) => `<tr><td>${esc(a)}</td><td>${esc(b)}</td></tr>`).join('')}</tbody></table>
    ${Object.keys(sec).filter((k) => ['Contact', 'Ask'].some((q) => k.startsWith(q)) || k.startsWith('A person')).map((k) => `<h3>${esc(k)}</h3><ul class="names">${names(k)}</ul>`).join('')}
    <h3>Approved by ${esc(D.change.approved_by)}</h3><p>The changed fact, ${messages} messages, sharing the new fact and retiring the old one. In this saved run a script stood in for the shift lead.</p></article>`;
}
function after() {
  const HOW = { fact: 'The shared note', derived: 'The weekly quick sheet', document: 'The notice document' };
  const gone = D.replaced.retired.map((id) => D.memories.find((m) => m.id === id));
  const label = (m) => m.kind !== 'note' ? HOW[m.kind] : m.agent === 'recall_clerk' ? 'A note Meko wrote by itself from our change request' : 'The note retyped by hand';
  main.innerHTML = `<h1>The next customer hears the new answer</h1><p class="sub">The old range left search. The record of who was told stays.</p>
  <p class="ask">"${esc(D.after[0].thread)}"</p>
  <div class="desks"><table class="stacked"><thead><tr><th>Agent</th><th>Answer</th><th>Read from</th></tr></thead><tbody>${D.after.map((a) => `<tr><th scope="row">${AGENT[a.agent]}</th><td>${esc(a.reply)}</td><td data-l="Read from">${{ document: 'the new notice', derived: 'the new quick sheet', fact: 'the new shared note' }[a.sources.find((s) => s.applied).kind]}</td></tr>`).join('')}</tbody></table></div>
  <div class="two" style="margin-top:40px"><div>${report()}<p class="no-print" style="margin-top:14px"><button class="btn plain" type="button" id="print">Print this notice</button></p></div>
  <section class="no-print"><h2>What left search</h2><ul class="gone">${gone.map((m) => `<li><b>${label(m)}</b><br><del>${esc(m.text.replace(/^Section: /, '').replace(/\s+/g, ' '))}</del></li>`).join('')}</ul>
  <p class="small" style="margin-top:12px">We searched again for the recall after removing them. ${D.replaced.stillFound.length ? `${D.replaced.stillFound.length} still came back.` : 'None of the five came back.'}</p></section></div>
  ${go(`person/${S.seen}`, 'Back to one person', 'learning', 'See what the team learned')}`;
  $('#print').addEventListener('click', () => print());
}

// ---------- 5. learning ----------
function learning() {
  const s = D.second, l = s.lesson, t = D.lesson_test; const eg = s.people.find((p) => p.session === 'u010'); const by = { returns_desk: 'returns desk', parts_repair: 'parts and repair desk' };
  main.innerHTML = `<h1>Next time, the desks ask first</h1><p class="sub">Under Ask are the people nobody asked for a label. The app counts why, and proposes one habit.</p>
  <ol class="loop"><li><h2>${l.ask} of ${l.of} could not be checked</h2><p>${l.missing['build week']} had not given a build week, ${l.missing.model} had not given a model.</p><p class="said">"${esc(D.learning.flagged_and_in_ask.at(-1))}"</p><p class="small">${D.learning.flagged_and_in_ask.length} of these questions were also on Meko's own list of searches that lacked context.</p></li>
  <li><h2>A person shares one lesson</h2><p class="said">${esc(s.lesson_text.replace(/^LESSON from \S+\. /, '').replace(/ Source: .*$/, ''))}</p><p class="small">It changes nothing until it is approved. Then every desk reads it from Meko's shared memory.</p></li>
  <li><h2>The next desk asks</h2><p class="small">${esc(eg.name)}, ${day(eg.day)}</p><dl class="mini">${eg.turns.map((q) => `<dt>${esc(eg.name.split(' ')[0])}</dt><dd>${esc(q.said)}</dd><dt>Agent</dt><dd>${esc(q.reply)}</dd>`).join('')}</dl></li></ol>
  <section class="fell"><h2>The recall moves again. Who is left under Ask?</h2><p>The same ${t.customers} new customers, with and without the lesson.</p>
    <div class="bars"><p>Not shared</p><div><i style="width:${t.not_shared.ask / t.customers * 100}%"></i><b>${t.not_shared.ask}</b></div><p>Shared</p><div><i style="width:${t.shared.ask / t.customers * 100}%"></i><b>${t.shared.ask}</b></div></div>
    <p class="small">${s.left_something_out} of the ${t.customers} left something out. We decided before the run that ${s.wrote_back} of them would write back, so the size of the drop rests on that. The desks also asked ${s.asked_first_for_nothing} people for a week they had already given, and all ${s.asked_first_for_nothing} went to a person.</p></section>
  <section class="back2"><h2>The old range tried to come back</h2><p>A shared note says it was withdrawn, why, and what replaced it. Two agents ran into that note.</p><ul>${D.refusals.map((f) => `<li><p><b>${f.what === 'memory' ? 'Retyped' : 'Uploaded again'}</b> by the ${by[f.agent]}, ${day(f.day)}</p><p class="tried">${note(f.text.replace(/^# [^\n]*\n/, ''))}</p><p><b class="warn">Not saved.</b> The agent was pointed to the new note.</p></li>`).join('')}</ul></section>
  ${go('after', 'Back', 'measured', 'See how well it works')}`;
}

// ---------- 6. measured ----------
function measured() {
  const H = ['Should hear, not reached', 'Contacted for nothing', 'Handed to a person'];
  const rows = [['Search the chats for "heater", "recall" or the model number', '0 of 64', '68', ''], ['Search for the model number and "recall"', '0 of 64', '50', ''], ['Everyone whose answer was shown the old fact', '0 of 64', '74', ''], ['The same model reads every chat again with both notices', '13 of 64', '43', ''], ['Who Did We Tell?', '0 of 64', '0', '9']];
  main.innerHTML = `<h1>None of the 64 missed. No one else contacted.</h1><p class="sub">Two test sets of 73 made-up customers each. In each set, 32 people should hear from the store.</p>
  <div class="score"><table class="stacked"><thead><tr><th>Way of finding people</th>${H.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map((r, i) => `<tr${i === rows.length - 1 ? ' class="us"' : ''}><th scope="row">${esc(r[0])}</th>${r.slice(1).map((c, j) => `<td${c ? ` data-l="${H[j]}"` : ''}>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
  <div class="cols"><section><h2>How to read it</h2><ul class="plain-list"><li>Of the 64, the app found 57 directly. The other 7 are among the 9 it handed to a person.</li><li>24 of the 57 need a question, not a warning. A word search cannot tell those apart.</li><li>Reading every chat again took 146 model calls and 62,111 tokens. Our second check took 138 calls and 41,936 tokens, with the receipts already there.</li><li>The right answers were written and hashed before any run. A first set was used to fix the app and is not counted.</li></ul></section>
  <section><h2>Limits</h2><ul class="plain-list"><li>We wrote both the customers and the app. Real chats will be messier.</li><li>One made-up product, English only.</li><li>A retyped copy is found only if it gives the same model and range in words the parser knows.</li><li>Customers told outside these conversations cannot be found.</li><li>Reading again used one small model (Qwen3-4B) and one prompt. A larger model may do better.</li><li>Nora was written for this demo. The run you clicked through is separate from these scores.</li></ul></section></div>
  <p style="margin-top:26px"><a href="${REPO}/tree/main/evidence">Test sets and raw results</a>, with the first bad run included.</p>
  ${go('learning', 'Back', 'meko', 'See how it uses Meko')}`;
}

// ---------- 7. Meko ----------
function mekoPage() {
  const arrow = '<div class="arr" aria-hidden="true"><svg viewBox="0 0 52 20"><path d="M2 10h46M40 3l8 7-8 7M10 3l-8 7 8 7" fill="none" stroke="#15181a" stroke-width="2"/></svg></div>';
  const rows = [
    ['Live desk', 'Your question on the Ask page: one conversation, one search, one saved turn with its receipt. Other visitors\' words are left out of your answer.', 'live'],
    ['Finding you', 'The receipt is read back from Meko before you are placed among the others.', 'find'],
    ['Conversations', 'One per customer. Each turn carries its receipt: the notes it got, the one it used, what it said.', 'answer'],
    ['Context search', 'Every answer starts here. A failed search is recorded as failed, not as empty.', 'search'],
    ['Memory', 'The recall fact, the quick sheet an agent wrote from it, and ordinary shop notes.', 'remember'],
    ['Shared memory', 'A person promotes the recall fact, and later its replacement, to all agents.', 'promote'],
    ['Knowledge base', 'Recall notices, care rules, returns policy. The outdated notice leaves with the old fact.', 'document'],
    ['Traces', 'Meko\'s own log of each search sits beside our receipt on the one-person page.', 'trace'],
    ['Artifacts', 'The weekly quick sheet and the filed recall notice.', 'artifact'],
    ['Resume', `We stopped the saved run on purpose after 10 checks. ${D.restart.restored} came back from Meko, ${10 - D.restart.restored} were checked again, nothing was stored twice.`, 'resume'],
    ['Token usage', `${D.token_records} model calls in the saved run are logged on the turn they were for.`, 'tokens'],
    ['Withdrawn facts', 'A shared note stops any agent from saving the old range again.', 'withdrawn'],
    ['Learnings', 'What to ask first starts as a proposal. A person shares it. The app also reads Meko\'s own list.', 'lesson'],
  ];
  main.innerHTML = `<h1>How it uses Meko</h1><p class="sub">Meko holds what the agents know and what they said. A small table of links finds who heard it.</p>
  <div class="map"><div class="stack"><div class="box"><b>Four support agents</b><ul><li>Store chat</li><li>Phone notes</li><li>Returns desk</li><li>Parts and repair</li></ul></div><div class="box"><b>One person</b><p class="small">Approves the changed fact, each message and the replacement.</p></div></div>${arrow}
    <div class="box"><h3>Meko Cloud, one datapack</h3><ul><li><b>Conversations</b><br>every answer, with its receipt</li><li><b>Memory and shared memory</b><br>the recall fact and the quick sheet</li><li><b>Knowledge base</b><br>recall notices and store rules</li><li><b>Traces</b><br>Meko's own log of each search</li><li><b>Artifacts</b><br>quick sheet and filed notice</li></ul></div>${arrow}
    <div class="stack"><div class="box dark"><h3>Fixed rule, in code</h3><p>Works each answer out again without the old range, then with the new one.</p><p style="margin-top:8px">A model reads whether the customer asks about safety. It never decides if a heater is safe. Saved run: Qwen3-4B. Live desk: Llama 3.3 70B on Workers AI.</p></div><div class="box"><h3>Table of links</h3><p>Which answer rested on which note. Runs in embedded Postgres (PGlite), inside the app. Tested on YugabyteDB in CI.</p></div></div></div>
  <table class="uses stacked"><thead><tr><th>Meko</th><th>What the app does with it</th><th>Code</th></tr></thead><tbody>${rows.map(([a, b, k]) => `<tr><th scope="row">${a}</th><td>${b}</td><td>${code(k, D.code[k].replace('src/', '').replace('#L', ', line '))}</td></tr>`).join('')}</tbody></table>
  <div class="cols"><section><h2>Links from a fact to a person</h2><p style="margin-top:10px">${code('lineage', 'One recursive query')} follows a changed fact to every note written from it and every answer that was shown one. ${code('copies', 'Retyped copies')} are found by their wording. ${code('compare', 'The comparison')} is the same file your browser ran when you moved the slider.</p></section>
  <section><h2>Tested on YugabyteDB</h2><p style="margin-top:10px">The table of links, the recursive query, and a stop and resume run on a real YugabyteDB server in <a href="https://github.com/didrod205/who-did-we-tell/actions/workflows/yugabytedb.yml">GitHub Actions</a>. This page shows a saved run that used embedded Postgres.</p></section></div>
  ${go('measured', 'Back', 'start', 'Start again')}`;
}

// ---------- routing ----------
let repaint = null; let first = true;
const TITLES = { start: 'Who Did We Tell?', ask: 'Ask', learning: 'Learning', change: 'The change', people: 'The people', person: 'One person', after: 'After', measured: 'Measured', meko: 'How it uses Meko' };
function render() {
  let [page, id] = location.hash.slice(1).split('/'); if (page === 'main') return; if (!TITLES[page]) page = 'start';
  repaint = null; ({ start, ask: askPage, learning, change, people: peoplePage, person: () => personPage(id ?? S.seen), after, measured, meko: mekoPage })[page]();
  $('#steps').innerHTML = page === 'start' ? '' : `<ol>${STEPS.map(([k, t], i) => `<li><a href="#${k}"${k === (page === 'person' ? 'people' : page) ? ' aria-current="step"' : ''}>${i + 1} <span>${t}</span></a></li>`).join('')}</ol>`;
  $('.stamp').innerHTML = page === 'ask' && (!S.you || S.you.live) ? '<b>Live desk</b><span>A real agent on Meko Cloud answers you. The store and its products are made up. Nothing is sent.</span>' : `<b>Saved run${me ? ', plus you' : ''}</b><span>Recorded 29 December 2026 on Meko Cloud. The store, products and customers are made up. Nothing is sent.</span>`;
  document.title = page === 'start' ? TITLES.start : `${TITLES[page]} | Who Did We Tell?`;
  if (!first) { scrollTo(0, 0); const h = $('h1', main); h.tabIndex = -1; h.style.outline = 'none'; h.focus({ preventScroll: true }); }
  first = false;
}
setYou(S.you); addEventListener('hashchange', render);
addEventListener('resize', () => repaint?.());
main.addEventListener('click', (e) => { if (!e.target.closest('[data-reset]')) return; S.week = SAVED_WEEK; if ($('.strip')) { repaint(); $('input[type=range]').focus(); } else render(); });
$('#skip').addEventListener('click', (e) => { e.preventDefault(); main.focus(); });
render();
