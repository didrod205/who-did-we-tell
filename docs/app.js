import { recheck, group, SAVED_WEEK } from './recheck.js';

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
const S = { week: SAVED_WEEK, seen: D.leads.contact, edits: {}, approved: {} };

let memo = {};
function results() { return memo[S.week] ??= new Map(people.map((p) => { const r = recheck(p, p.v, D.texts, oldIds, S.week); return [p.id, { r, g: group(r) }]; })); }
const count = (g) => [...results().values()].filter((x) => x.g === g).length;
const isSaved = () => S.week === SAVED_WEEK;
const whatIf = () => isSaved() ? '' : `<p class="whatif"><b>Your what-if, not the saved run.</b> <span>The recall ends at week ${S.week}.</span> <button type="button" data-reset>Go back to week ${SAVED_WEEK}</button></p>`;
const go = (back, backText, next, nextText) => `<div class="go">${next ? `<a class="btn" href="#${next}">${nextText}</a>` : ''}<a class="back" href="#${back}">${backText}</a></div>`;
const code = (k, text) => `<a href="${REPO}/blob/main/${D.code[k]}">${text}</a>`;

const STEPS = [['change', 'Change'], ['people', 'People'], ['person', 'One person'], ['after', 'After'], ['measured', 'Measured'], ['meko', 'Meko']];

// ---------- 0. start ----------
function start() {
  const n = byId.get(D.leads.contact);
  const reply = esc(n.reply).replace('You can keep using it.', '<mark>You can keep using it.</mark>');
  main.innerHTML = `<div class="start">
    <div><h1>Who did we tell?</h1><p class="sub">Your AI agents share one memory. When a fact changes, fixing that memory does not reach the people they already answered.</p></div>
    <div class="story"><section class="slip" aria-label="A phone call on 12 November"><header><span>Phone call<span class="wide">, Quaymont Home</span></span><span>${day(n.day)} 2026</span></header>
      <dl><dt>The caller, ${esc(n.name)}</dt><dd>${esc(n.thread.replace('Phone note: caller has', 'Caller has'))}</dd><dt>The store's AI agent</dt><dd>${reply}</dd></dl></section>
      <section class="notice-in" aria-label="Recall notice"><span class="small">Eleven days later, ${day(D.change.day)}</span><b>Heater recall extended: weeks&nbsp;10&nbsp;to&nbsp;31</b><p>Her heater is from week 27. Nobody has told her yet.</p></section></div>
    <div class="act"><a class="btn" href="#change"><span>The recall now covers week 31.</span> <span>Find everyone we told.</span></a></div></div>`;
}

// ---------- 1. the change ----------
const MIN = 5, MAX = 40, N = MAX - MIN + 1;
const x = (w) => (w - MIN + 0.5) / N * 100;
const weekOf = (p) => Math.max(0, ...p.reading.units.filter((u) => u.model === 'QT-417' && u.code?.year === 2026).map((u) => u.code.week));
function change() {
  const placed = people.map((p) => ({ p, w: weekOf(p) })).filter((q) => q.w).sort((a, b) => a.w - b.w);
  main.innerHTML = `<h1>The recall grew. Whose answer changes?</h1><p class="sub">Drag the last week. A fixed rule works every answer out again as you move.</p>
  <section class="band" aria-label="Build weeks">
    <p class="small cap">Each mark is one customer, at the build week on their heater's label. The other ${people.length - placed.length} gave no week, have another model, or asked about something else.</p>
    <div class="strip"><div class="dots" aria-hidden="true">${placed.map((q) => `<span data-dot="${q.p.id}"></span>`).join('')}</div>
      <div class="rng"><i style="left:${x(9.5)}%;width:${x(22.5) - x(9.5)}%"></i><b class="lab" style="left:${x(9.5)}%">2 November<span class="wide">: weeks 10 to 22</span></b></div>
      <div class="rng"><i style="left:${x(9.5)}%;width:${x(22.5) - x(9.5)}%"></i><i class="add"></i><b class="lab" style="left:${x(9.5)}%">23 November</b>
        <input type="range" min="${MIN}" max="${MAX}" step="1" value="${S.week}" aria-label="Last recalled build week"><div class="grip"></div></div>
      <div class="axis" aria-hidden="true">${[5, 10, 15, 20, 25, 30, 35, 40].map((w) => `<span style="left:${x(w)}%">${w}</span>`).join('')}</div></div>
    <div class="ctl"><button type="button" data-d="-1" aria-label="One week less">&minus;</button><button type="button" data-d="1" aria-label="One week more">+</button><output>Weeks 10 to ${S.week}</output><div id="wi"></div></div>
  </section>
  <dl class="tally">${Object.entries(GROUPS).map(([g, [t]]) => `<div>${mark(g)}<dd><strong data-n="${g}"></strong></dd><dt>${t}</dt></div>`).join('')}</dl>
  <ul class="three">${['contact', 'ask', 'leave'].map((k) => `<li data-lead="${D.leads[k]}"></li>`).join('')}</ul>
  <p class="vh" role="status" id="say"></p>
  ${go('start', 'Back to the start', 'people', 'See everyone we told')}`;
  const input = $('input[type=range]');
  const dots = $('.dots');
  const about = { [D.leads.contact]: 'heater in the baby\'s room, week 27', [D.leads.ask]: 'heater in a rental, week not known', [D.leads.leave]: 'heater for a daughter\'s dorm, week 32' };
  const paint = () => {
    const R = results(); const col = dots.clientWidth / N; const size = Math.min(20, Math.max(9, col - 1)); const pile = {};
    dots.style.setProperty('--dot', `${size}px`);
    for (const { p, w } of placed) { const k = pile[w] = (pile[w] ?? 0) + 1; $(`[data-dot="${p.id}"]`).innerHTML = mark(R.get(p.id).g, `left:${x(w)}%;bottom:${4 + (k - 1) * (size + 2)}px`); }
    $('.add').style.cssText = `left:${x(22.5)}%;width:${x(S.week + .5) - x(22.5)}%`; $('.grip').style.left = `${x(S.week + .5)}%`;
    input.value = S.week; input.setAttribute('aria-valuetext', `week ${S.week}`); $('output').textContent = `Weeks 10 to ${S.week}`;
    $('[data-d="-1"]').disabled = S.week <= 23; $('[data-d="1"]').disabled = S.week >= MAX;
    for (const g of Object.keys(GROUPS)) $(`[data-n="${g}"]`).textContent = count(g);
    for (const li of $$('[data-lead]')) { const p = byId.get(li.dataset.lead); const g = R.get(p.id).g; li.innerHTML = `${mark(g)}<span><b>${esc(p.name)}</b>, ${about[p.id]}</span><b${g === 'contact' ? ' class="warn"' : ''}>${GROUPS[g][0]}</b>`; }
    $('#wi').innerHTML = whatIf() || '<p class="whatif still"><b>The saved run.</b> <span>The recall ends at week 31.</span></p>';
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
  const R = results(); const never = people.filter((p) => !p.v);
  main.innerHTML = `<h1>The old range was in view for ${people.length - never.length} answers</h1><p class="sub">Not all of them need a message. Pick anyone to see how the old range reached them.</p>${whatIf()}
  <div class="who"></div>
  <div class="flow"><svg class="wires" aria-hidden="true"></svg>
    <div class="from"><p class="root">The old range: weeks 10 to 22. It was in four places.</p>${PLACES.map(([k, t, s]) => `<div class="place" data-place="${esc(k)}"><b>${t}</b><strong>${people.filter((p) => p.v?.via === k).length}</strong><span>${s}</span></div>`).join('')}</div>
    <div class="to">${Object.entries(GROUPS).map(([g, [t, s]]) => { const list = people.filter((p) => R.get(p.id).g === g); return `<section class="lot"><h2><span>${list.length}</span> ${t}</h2><p>${s}</p><div class="marks" role="group" aria-label="${t}">${list.map((p) => `<button type="button" data-p="${p.id}" tabindex="-1" aria-label="${esc(p.name)}, ${t}">${mark(g)}</button>`).join('')}</div></section>`; }).join('')}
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
      const k = lane[p.v.via] = (lane[p.v.via] ?? 0) + 1; const total = people.filter((q) => q.v?.via === p.v.via).length;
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
    who.innerHTML = `<div><p class="path">${esc(p.name)}, ${day(p.day)}. ${GROUPS[g][0]}.</p><p>${route(p, g)}</p></div><a class="btn" href="#person/${id}">Open ${esc(p.first)}'s page</a>`;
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
function personPage(id) {
  const p = byId.get(id) ?? byId.get(D.leads.contact); S.seen = p.id;
  const { r, g } = results().get(p.id); const step = (t) => D.stories[p.id].find((s) => s.title.includes(t))?.text ?? '';
  const used = p.sources.find((s) => s.applied); const from = step('used one of them').replace(/^"[\s\S]*?" (?=Written by|This is|No link|It )/, '');
  const [t, s] = g === 'never' ? ['Never shown the old fact', 'There is nothing to work out again.'] : GROUPS[g];
  const held = p.sources.some((q) => !q.shown);
  const msg = r?.draft ? (isSaved() ? p.v.draft : r.draft) : null; const key = `${p.id}@${S.week}`; const text = S.edits[key] ?? msg;
  main.innerHTML = `<nav class="pick" aria-label="People"><a href="#people">Everyone</a>${['contact', 'ask', 'leave'].map((k) => { const q = byId.get(D.leads[k]); return `<a href="#person/${q.id}"${q.id === p.id ? ' aria-current="page"' : ''}>${esc(q.name)}</a>`; }).join('')}</nav>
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
  ${go(`person/${S.seen}`, 'Back to one person', 'measured', 'See how well it works')}`;
  $('#print').addEventListener('click', () => print());
}

// ---------- 5. measured ----------
function measured() {
  const H = ['Should hear, not reached', 'Contacted for nothing', 'Handed to a person'];
  const rows = [['Search the chats for "heater", "recall" or the model number', '0 of 64', '68', ''], ['Search for the model number and "recall"', '0 of 64', '50', ''], ['Everyone whose answer was shown the old fact', '0 of 64', '74', ''], ['The same model reads every chat again with both notices', '13 of 64', '43', ''], ['Who Did We Tell?', '0 of 64', '0', '9']];
  main.innerHTML = `<h1>Word search finds them too, and bothers at least 50 others</h1><p class="sub">Two test sets of 73 made-up customers each. In each set, 32 people should hear from the store.</p>
  <div class="score"><table class="stacked"><thead><tr><th>Way of finding people</th>${H.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map((r, i) => `<tr${i === rows.length - 1 ? ' class="us"' : ''}><th scope="row">${esc(r[0])}</th>${r.slice(1).map((c, j) => `<td${c ? ` data-l="${H[j]}"` : ''}>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
  <div class="cols"><section><h2>How to read it</h2><ul class="plain-list"><li>Of the 64, the app found 57 directly. The other 7 are among the 9 it handed to a person.</li><li>24 of the 57 need a question, not a warning. A word search cannot tell those apart.</li><li>The right answers were written and hashed before any run. A first set was used to fix the app and is not counted.</li></ul></section>
  <section><h2>Limits</h2><ul class="plain-list"><li>We wrote both the customers and the app. Real chats will be messier.</li><li>One made-up product, English only.</li><li>A retyped copy is found only if it gives the same model and range in words the parser knows.</li><li>Customers told outside these conversations cannot be found.</li><li>Nora was written for this demo. The run you clicked through is separate from these scores.</li></ul></section></div>
  <p style="margin-top:26px"><a href="${REPO}/tree/main/evidence">Test sets and raw results</a>, with the first bad run included.</p>
  ${go('after', 'Back', 'meko', 'See how it uses Meko')}`;
}

// ---------- 6. Meko ----------
function mekoPage() {
  const arrow = '<div class="arr" aria-hidden="true"><svg viewBox="0 0 52 20"><path d="M2 10h46M40 3l8 7-8 7M10 3l-8 7 8 7" fill="none" stroke="#15181a" stroke-width="2"/></svg></div>';
  const rows = [
    ['Conversations', 'One per customer. Each turn carries its receipt: the notes it got, the one it used, what it said.', 'answer'],
    ['Context search', 'Every answer starts here. A failed search is recorded as failed, not as empty.', 'search'],
    ['Memory', 'The recall fact, the quick sheet an agent wrote from it, and ordinary shop notes.', 'remember'],
    ['Shared memory', 'A person promotes the recall fact, and later its replacement, to all agents.', 'promote'],
    ['Knowledge base', 'Recall notices, care rules, returns policy. The outdated notice leaves with the old fact.', 'document'],
    ['Traces', 'Meko\'s own log of each search sits beside our receipt on the one-person page.', 'trace'],
    ['Artifacts', 'The weekly quick sheet and the filed recall notice.', 'artifact'],
    ['Resume', `We stopped the saved run on purpose after 10 checks. ${D.restart.restored} came back from Meko, ${10 - D.restart.restored} were checked again, nothing was stored twice.`, 'resume'],
    ['Token usage', `${D.token_records} model calls in the saved run are logged on the turn they were for.`, 'tokens'],
    ['Learnings', 'The app reads the list. Sharing a memory stays a person\'s decision.', 'learnings'],
  ];
  main.innerHTML = `<h1>How it uses Meko</h1><p class="sub">Meko holds what the agents know and what they said. A small table of links finds who heard it.</p>
  <div class="map"><div class="stack"><div class="box"><b>Four support agents</b><ul><li>Store chat</li><li>Phone notes</li><li>Returns desk</li><li>Parts and repair</li></ul></div><div class="box"><b>One person</b><p class="small">Approves the changed fact, each message and the replacement.</p></div></div>${arrow}
    <div class="box"><h3>Meko Cloud, one datapack</h3><ul><li><b>Conversations</b><br>every answer, with its receipt</li><li><b>Memory and shared memory</b><br>the recall fact and the quick sheet</li><li><b>Knowledge base</b><br>recall notices and store rules</li><li><b>Traces</b><br>Meko's own log of each search</li><li><b>Artifacts</b><br>quick sheet and filed notice</li></ul></div>${arrow}
    <div class="stack"><div class="box dark"><h3>Fixed rule, in code</h3><p>Works each answer out again without the old range, then with the new one.</p><p style="margin-top:8px">A small model (Qwen3-4B) reads whether the customer asks about safety. It never decides if a heater is safe.</p></div><div class="box"><h3>Table of links</h3><p>Which answer rested on which note. Runs in embedded Postgres (PGlite), inside the app. Tested on YugabyteDB in CI.</p></div></div></div>
  <table class="uses stacked"><thead><tr><th>Meko</th><th>What the app does with it</th><th>Code</th></tr></thead><tbody>${rows.map(([a, b, k]) => `<tr><th scope="row">${a}</th><td>${b}</td><td>${code(k, D.code[k].replace('src/', '').replace('#L', ', line '))}</td></tr>`).join('')}</tbody></table>
  <div class="cols"><section><h2>Links from a fact to a person</h2><p style="margin-top:10px">${code('lineage', 'One recursive query')} follows a changed fact to every note written from it and every answer that was shown one. ${code('copies', 'Retyped copies')} are found by their wording. ${code('compare', 'The comparison')} is the same file your browser ran when you moved the slider.</p></section>
  <section><h2>Tested on YugabyteDB</h2><p style="margin-top:10px">The table of links, the recursive query, and a stop and resume run on a real YugabyteDB server in <a href="https://github.com/didrod205/who-did-we-tell/actions/workflows/yugabytedb.yml">GitHub Actions</a>. This page shows a saved run that used embedded Postgres.</p></section></div>
  ${go('measured', 'Back', 'start', 'Start again')}`;
}

// ---------- routing ----------
let repaint = null; let first = true;
const TITLES = { start: 'Who Did We Tell?', change: 'The change', people: 'The people', person: 'One person', after: 'After', measured: 'Measured', meko: 'How it uses Meko' };
function render() {
  let [page, id] = location.hash.slice(1).split('/'); if (page === 'main') return; if (!TITLES[page]) page = 'start';
  repaint = null; ({ start, change, people: peoplePage, person: () => personPage(id ?? S.seen), after, measured, meko: mekoPage })[page]();
  $('#steps').innerHTML = page === 'start' ? '' : `<ol>${STEPS.map(([k, t], i) => `<li><a href="#${k}"${k === page ? ' aria-current="step"' : ''}>${i + 1} <span>${t}</span></a></li>`).join('')}</ol>`;
  document.title = page === 'start' ? TITLES.start : `${TITLES[page]} | Who Did We Tell?`;
  if (!first) { scrollTo(0, 0); const h = $('h1', main); h.tabIndex = -1; h.style.outline = 'none'; h.focus({ preventScroll: true }); }
  first = false;
}
addEventListener('hashchange', render);
addEventListener('resize', () => repaint?.());
main.addEventListener('click', (e) => { if (!e.target.closest('[data-reset]')) return; S.week = SAVED_WEEK; if ($('.strip')) { repaint(); $('input[type=range]').focus(); } else render(); });
$('#skip').addEventListener('click', (e) => { e.preventDefault(); main.focus(); });
render();
