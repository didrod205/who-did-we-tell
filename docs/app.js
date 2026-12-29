// Four steps: ask, the recall grows, we told you, after. The visitor is one of the customers from the first step to the last.
import { D, REPO, $, $$, esc, brief, note, day, weekCode, monthName, OWN, AGENT, SAID, GROUPS, mark, slip } from './ui.js';
import { recheck, recheckYou, group } from './recheck.js';
import * as live from './live.js';
import { codeAt, decide, findModels, isCode, monthNo } from './engine/rule.js';
import { FIRST, OLD_END, REAL_END, STARRED, WIDER } from './engine/notices.js';
import { safetyReply } from './engine/reader.js';
import { howPage } from './how.js';
import { ownPage, ownStamp } from './own.js';

const main = $('#main');
const SAVED_WEEK = monthNo(REAL_END), OLD_WEEK = monthNo(OLD_END);
const verdicts = new Map(D.verdicts.map((v) => [v.answer, v]));
const people = D.people.map((p) => ({ ...p, v: verdicts.get(p.id), first: p.name.split(' ')[0] }));
const byId = new Map(people.map((p) => [p.id, p]));
const oldIds = new Set(D.replaced.retired);
const oldFact = D.memories.find((m) => oldIds.has(m.id) && m.kind === 'fact');
const newFact = D.memories.find((m) => m.id === D.change.new_memory);
const SAVED = { oldId: oldFact.id, oldText: oldFact.text, newId: newFact.id, newText: newFact.text, withdrawn: D.withdrawn };
const PLACES = [
  ['the notice document', 'The notice document', 'CPSC 16-003, filed in the knowledge base'],
  ['the fact itself', 'The shared note', 'Written from the notice in October 2015'],
  ['quick sheet', 'The quick sheet', 'An agent rewrote the note for phones and returns'],
  ['same range, no link: found by its wording', 'A note retyped by hand', 'No link back. Found by its wording'],
];

// ---------- the visit ----------
// visit: you (the chat), run (the approved change), filed (the notice), lesson, again (the second desk), late (a label given at the second desk)
const S = { week: SAVED_WEEK, label: { model: 'SHX7ER', week: monthNo('9406') }, edits: {}, approved: {}, seen: D.leads.contact, visit: live.load() };
let me = null, memo = {};
function keep(change) {
  S.visit = { ...S.visit, ...change }; live.save(S.visit); memo = {};
  const { you, run } = S.visit; if (run) S.week = monthNo(run.to);
  me = you ? live.youPerson(you) : null; if (me) byId.set('you', me); else byId.delete('you');
}
const RECORDED_TO = live.RECORDED.change.to;
/** A recorded visit is somebody else's. The page never calls that person "you". */
const rec = () => !!S.visit.you?.recorded;
const words = () => (rec() ? { You: 'The recorded visitor', you: 'the recorded visitor', Your: "The recorded visitor's", your: "the recorded visitor's", were: 'was', tag: 'Visitor' } : { You: 'You', you: 'you', Your: 'Your', your: 'your', were: 'were', tag: 'You' });
function startOver() { S.visit = {}; S.week = SAVED_WEEK; S.seen = D.leads.contact; keep({}); }
const everyone = () => (me ? [me, ...people] : people);
/** Where everyone ends up with the week now set. After a live change these are the Worker's own results. Before it, or without it, the same rule runs here. */
function results() {
  if (memo[S.week]) return memo[S.week];
  const there = S.visit.run?.live && new Map(S.visit.run.people.map((p) => [p.you ? 'you' : p.id, p]));
  return (memo[S.week] = new Map(everyone().map((p) => {
    const here = p === me ? recheckYou(S.visit.you, me, codeAt(S.week)) : recheck(p, p.v, D.texts, oldIds, codeAt(S.week));
    const r = there ? (there.has(p.id) ? { ...here, ...there.get(p.id) } : null) : here;
    return [p.id, { r, g: group(r) }];
  })));
}
const count = (g) => [...results().values()].filter((x) => x.g === g).length;
const told = () => results().size - count('never');
const under = (bucket) => everyone().map((p) => ({ p, r: results().get(p.id).r })).filter((x) => x.r?.bucket === bucket);
/** "73 people were told", said the same way on every step. */
const toldLine = () => { const n = told(), mine = me && results().get('you').g !== 'never'; return mine ? `${n} people were told the old range: ${n - 1} in the saved run, and ${words().you}` : `${n} people in the saved run were told the old range`; };
const RESTING = {
  you: 'You have used your live visits for today.', today: 'Today\'s live visits are used up.',
  total: 'The live visits set aside for now are used up.', error: 'We could not reach it just now.',
};
const recordedTag = (why) => `<p class="tag"><b class="rest">Recorded live visit, 29 December 2026</b> <span>${RESTING[why] ? `The live desk is resting. ${RESTING[why]} ` : ''}One real visit from our own test, kept as the live desk returned it, ids and all.</span></p>`;
/** For someone who really owns one. It never depends on the story. */
const ownLine = (o) => (o ? `<p class="small gap own"><b>${esc(o.text)}</b> <a href="${esc(o.url)}">Read the notice at cpsc.gov</a></p>` : '');
const resting = (why, then) => `<p class="tag"><b class="rest">The live desk is resting</b> <span>${RESTING[why] ?? RESTING.error} ${then}</span></p>`;

// ---------- start ----------
const DAYS = Math.round((Date.parse(WIDER.day) - Date.parse(FIRST.day)) / 864e5);
function start() {
  const n = byId.get(D.leads.contact);
  main.innerHTML = `<div class="start">
    <div class="lead"><h1>Who did we tell?</h1><p class="sub">A store's AI agent told Nora her dishwasher was not in the recall. That was right. Then the recall grew, and fixing the agent's memory does not tell Nora.</p>
      <div class="act"><a class="btn" href="#ask">Ask the store yourself</a></div></div>
    <ol class="line" aria-label="What happened">
      <li class="fact"><p class="when">${day(FIRST.day)}<span>Real notice</span></p><b>${FIRST.units} US dishwashers are recalled</b><p>The power cord can overheat. <a href="${FIRST.url}">CPSC notice ${FIRST.number}</a></p></li>
      <li class="told"><p class="when">${day(n.day)}<span>Made up</span></p><dl><dt>Nora calls the store</dt><dd>${esc(n.thread.replace('Phone note: caller has', 'Caller has'))}</dd><dt>The store's AI agent</dt><dd>${esc(n.reply).replace('is not in recall 16-003', '<mark>is not in recall 16-003</mark>')}</dd></dl></li>
      <li class="fact grew"><p class="when">${day(WIDER.day)}<span>Real notice, ${DAYS} days after the first</span></p><b>The recall grows by ${WIDER.units.toLowerCase()}</b><p>FD 9406 is now in it. Nobody has told Nora. <a href="${WIDER.url}">CPSC notice ${WIDER.number}</a></p></li>
      <li class="fact end"><p class="when">Then this app looks<span>Saved run, made-up store</span></p><b>${told()} people had been told the old range</b><p>${count('contact')} to contact, ${count('ask')} to ask one question, ${count('leave')} to leave alone, ${count('person')} for a person to read.</p></li>
    </ol></div>`;
}

// ---------- 1. ask ----------
function savedNotes() {
  const rows = [{ id: oldFact.id, kind: 'fact', text: D.texts[oldFact.id] ?? oldFact.text }];
  for (const p of people) for (const q of p.sources) if (q.kind === 'memory' && !rows.some((r) => r.id === q.id)) rows.push({ id: q.id, kind: q.kind, text: D.texts[q.id] });
  return rows;
}
/** Three labels to pick from. The same model each time: only the serial code decides. */
const LABELS = [{ model: 'SHX7ER', code: '9105', says: 'In the recall since 2015' }, { model: 'SHX7ER', code: '9406', says: 'Added in 2017' }, { model: 'SHX7ER', code: '9510', says: 'In neither notice' }];
const plate = (model, code) => `<span class="plate"><i>Dishwasher</i><span>Model</span><b>${model}</b><span>Serial</span><b>${code}</b></span>`;
const examples = () => [`My ${S.label.model} says ${weekCode(S.label.week)} on the label. Is it safe to use?`, 'Can I run my dishwasher overnight, or is it in the recall?'];
const ids = (rows) => `<table class="ids"><tbody>${rows.filter((r) => r[1]).map(([k, v]) => `<tr><th>${k}</th><td class="id">${esc(v)}</td></tr>`).join('')}</tbody></table>`;

function receipt(y) {
  const used = y.notes.filter((n) => n.applied), rest = y.notes.filter((n) => !n.applied);
  return `<h2>What it had to go on</h2><ul class="notes">${used.map((n) => `<li class="used"><span>Used</span><div>${brief(n.text, y.reading.units[0]?.model)}</div></li>`).join('') || '<li><span>Used</span><span>None</span></li>'}</ul>
  ${rest.length ? `<details><summary>${rest.length} more it got and did not use</summary><ul class="notes">${rest.map((n) => `<li><span>${n.s}</span><div>${brief(n.text, y.reading.units[0]?.model)}</div></li>`).join('')}</ul></details>` : ''}
  ${(y.live || y.recorded) && y.setAside ? `<details><summary>${y.setAside} left out</summary><p class="small">These came from outside the store's own notes, such as what Meko picked up from earlier visitors. The agent did not use ${y.setAside === 1 ? 'it' : 'them'}.</p></details>` : ''}
  ${y.live || y.recorded ? ids([['Meko conversation', y.conversation], ['Turn', y.message]]) : ''}`;
}
function answered(y) {
  const w = words(); const head = { safe_to_use: `${w.You} ${w.were} told: not in the recall`, stop_using: `${w.You} ${w.were} told to stop using it`, cannot_tell: `The store could not tell ${w.you} yet` }[y.conclusion] ?? `${w.You} got an answer`;
  main.innerHTML = `<h1>${head}</h1>
    ${y.live ? '<p class="tag"><b>Live, answered now</b> <span>The agent searched Meko Cloud and saved this turn there.</span></p>' : y.recorded ? recordedTag(y.why) : resting(y.why, 'This answer uses the saved memory. The rule is the same, and it runs in your browser.')}
    <div class="two">${slip({ from: 'Store chat', when: `${day(y.day)}`, who: words().You, asked: y.said, reply: esc(y.reply) })}<section class="rcpt">${receipt(y)}</section></div>${y.recorded ? '' : ownLine(y.own)}
    <div class="go"><a class="btn" href="#change">October 2017. The recall grows.</a><button type="button" class="linkish" id="fresh">${y.recorded ? 'Ask your own question' : 'Ask something else'}</button></div>`;
  $('#fresh').addEventListener('click', () => { startOver(); render(); });
}
function askPage() {
  if (S.visit.you) return answered(S.visit.you);
  const at = LABELS.findIndex((l) => l.model === S.label.model && monthNo(l.code) === S.label.week);
  main.innerHTML = `<h1>Read the label, then ask</h1><p class="sub">It is June 2016. You bought a dishwasher from our made-up store, and you have heard about a recall.</p>
  <p class="tag" id="open" role="status"><b class="rest">One moment</b> <span>Checking whether the live desk is open.</span></p>
  <form class="desk"><fieldset class="labels"><legend>Which label is inside your door?</legend>
    ${LABELS.map((l, i) => `<label><input type="radio" name="lab" value="${i}"${i === at ? ' checked' : ''}>${plate(l.model, `FD ${l.code}`)}<em>${l.says}</em></label>`).join('')}
    <label class="own"><input type="radio" name="lab" value="own"${at < 0 ? ' checked' : ''}><span class="plate"><i>Type your own</i><span>Model</span><input id="om" aria-label="Model number" maxlength="16" autocomplete="off" spellcheck="false" placeholder="SHE9PT"${at < 0 ? ` value="${S.label.model}"` : ''}><span>Serial</span><span class="fd">FD <input id="oc" aria-label="Four digits after FD" maxlength="4" inputmode="numeric" autocomplete="off" placeholder="9410"${at < 0 ? ` value="${codeAt(S.label.week)}"` : ''}></span></span><em id="ownsay">Any model and FD code</em></label></fieldset>
  <section class="talk"><div class="tries" role="group" aria-label="What you tell the store">${['Read the label out', 'Forget to say it'].map((t, i) => `<button type="button" data-try="${i}">${t}</button>`).join('')}</div>
    <label for="q">Your question</label><textarea id="q" maxlength="200" rows="2"></textarea>
    <div class="send"><button class="btn" id="send">Ask</button><button type="button" class="linkish" id="rec">Watch a recorded visit instead</button></div><p id="state" role="status" class="small"></p>
    <p class="small"><span id="kept">Your label and question are saved in our Meko account. No other visitor can see them. Please leave out personal details.</span> Really own one? Go by the ${OWN}, not this demo.</p></section></form>`;
  const q = $('#q'), ask = $('#send'); let picked = 0, bad = false, why;
  const size = () => { ask.disabled = bad || !q.value.trim(); };
  const paint = () => { $$('[data-try]').forEach((b, i) => b.setAttribute('aria-pressed', String(i === picked))); if (picked >= 0) q.value = examples()[picked]; size(); };
  const own = () => {
    const model = findModels($('#om').value)[0] ?? null, code = $('#oc').value.trim(); const blank = !$('#om').value.trim() || code.length < 4; bad = !model || model === '630' || !isCode(code);
    $('#ownsay').textContent = model === '630' ? 'Models that begin with 630 use another kind of serial number. Read the notice.' : bad ? (blank ? 'Any model and FD code' : 'We need a model like SHE9PT and a code like 9410.') : `Read as ${model}, FD ${code}`;
    if (!bad) S.label = { model, week: monthNo(code) }; paint();
  };
  const pick = (v) => { if (v === 'own') return own(); bad = false; const l = LABELS[+v]; S.label = { model: l.model, week: monthNo(l.code) }; paint(); };
  for (const r of $$('[name=lab]')) r.addEventListener('change', () => { pick(r.value); if (r.value === 'own') $('#om').focus(); });
  for (const i of [$('#om'), $('#oc')]) { i.addEventListener('focus', () => { const r = $('[value=own]'); if (!r.checked) { r.checked = true; own(); } }); i.addEventListener('input', own); }
  for (const b of $$('[data-try]')) b.addEventListener('click', () => { picked = +b.dataset.try; paint(); });
  q.addEventListener('input', () => { picked = -1; $$('[data-try]').forEach((b) => b.setAttribute('aria-pressed', 'false')); size(); });
  $('.desk').addEventListener('submit', async (e) => {
    e.preventDefault(); if (ask.disabled) return;
    ask.disabled = true; q.readOnly = true; ask.textContent = 'Asking'; $('#state').textContent = why ? '' : 'The agent is searching the shared memory.';
    const you = await live.askDesk(q.value, { model: S.label.model, code: codeAt(S.label.week) }, savedNotes(), why);
    startOver(); keep({ you }); S.seen = 'you'; if (location.hash === '#ask') render();
  });
  const watch = (why) => { startOver(); keep({ you: { ...live.recordedYou(), why } }); S.seen = 'you'; render(); };
  $('#rec').addEventListener('click', () => watch(why)); paint();
  live.ready().then((r) => {
    const p = $('#open'); if (!p) return;
    if (r.open) { p.innerHTML = '<b>Live</b> <span>A real agent on Meko Cloud will answer you.</span>'; return; }
    why = r.why ?? 'error'; $('#kept').textContent = 'Nothing you type is saved while the desk is not live.'; p.innerHTML = `<b class="rest">Not live right now</b> <span>${RESTING[why] ?? RESTING.error} Watch one real visit as it was recorded, or ask and get an answer worked out in your browser.</span>`;
    const send = $('.send'), rec = $('#rec'); rec.className = 'btn'; rec.type = 'button'; rec.textContent = 'Watch the recorded visit'; ask.className = 'btn plain'; ask.textContent = 'Ask in this browser'; send.prepend(rec);
  });
}

// ---------- 2. the recall grows ----------
const MIN = monthNo('9101'), MAX = monthNo('9512'), N = MAX - MIN + 1;
const x = (w) => (w - MIN + 0.5) / N * 100;
const weekOf = (p) => Math.max(0, ...p.reading.units.filter((u) => u.code && STARRED.includes(u.model)).map((u) => monthNo(u.code)));
const tally = () => `<dl class="tally">${Object.entries(GROUPS).map(([g, [t]]) => `<div>${mark(g)}<dd><strong data-n="${g}">${count(g)}</strong></dd><dt>${t}</dt></div>`).join('')}</dl><p class="small sum"></p>`;

/** One line for each thing that happened. `more` opens the ids or the SQL behind it. */
const didLine = (text, more = '', state = 'yes') => `<li class="${state}"><i aria-hidden="true"></i><div><p>${text}</p>${more}</div></li>`;
const LINES = {
  receipt: (s) => didLine(`${words().Your} answer was read back from ${s.read_from === 'Meko' ? 'Meko' : 'Postgres, because Meko could not show the new turn yet'}.`, more('The ids', ids([['Conversation', s.conversation], ['Turn', s.message]]))),
  saved: (s) => didLine(`The new range is saved in Meko, marked for ${rec() ? 'that' : 'your'} visit only. In a real store a person shares it with every desk.`, more('The memory', `${brief(s.text, visitorModel())}${ids([['Memory id', s.id]])}`)),
  withdrawn: (s) => didLine(`The old range is withdrawn, for ${rec() ? 'that' : 'your'} visit only.`, more('The note that says so', `${brief(s.text, visitorModel())}${ids([['Memory id', s.id]])}`)),
  found: (s) => didLine(`The database found ${s.rows} answers that rested on the old range.${s.yours ? (rec() ? ' One is the visitor\'s.' : ' One is yours.') : ''}`, more('The SQL', `<p class="small">One query, run on ${esc(s.ran_on)}. It returned ${s.rows} rows.</p><pre tabindex="0">${esc(s.sql)}</pre>`)),
  checked: () => didLine(`Each answer was worked out again: ${count('contact')} to contact, ${count('ask')} to ask, ${count('leave')} to leave alone, ${count('person')} for a person to read.`),
};
const visitorModel = () => S.visit.you?.reading.units[0]?.model;
const more = (t, html) => `<details><summary>${t}</summary>${html}</details>`;
const WAIT = [['receipt', 'Read your answer back from Meko'], ['saved', 'Save the new range in Meko'], ['withdrawn', 'Withdraw the old range'], ['found', 'Find every answer that rested on it'], ['checked', 'Work each one out again']];

function liveLines(done) {
  const next = WAIT.findIndex(([k]) => !done[k]);
  return WAIT.map(([k, t], i) => (done[k] ? LINES[k](done[k]) : didLine(`${t}${i === next ? '<span class="dotdot"></span>' : ''}`, '', i === next ? 'now' : 'next'))).join('');
}
function hereLines(run) {
  const saved = run.to === REAL_END; const mine = me && results().get('you').g !== 'never';
  return [
    didLine(saved ? 'The new range. In the saved run a person approved it, and it was shared with every desk. <a href="#how/shared">See the record</a>' : 'The new range, written here in your browser.', more('The memory', `${brief(run.new_memory.text, visitorModel())}${ids([['Memory id', run.new_memory.id]])}`)),
    didLine('The old range is withdrawn.', more('The note that says so', `${brief(run.withdrawn.text, visitorModel())}${ids([['Memory id', run.withdrawn.id]])}`)),
    didLine(`The links in the saved run lead to ${told() - (mine ? 1 : 0)} answers that rested on the old range.${mine ? ' Yours makes ' + told() + '.' : ''}`, more('The SQL', `<p class="small">The live desk runs this on YugabyteDB AMP, serverless Postgres. The saved run used embedded Postgres. Nothing ran in a database just now.</p><pre tabindex="0">${esc(D.told_sql.trim())}</pre>`)),
    LINES.checked(),
  ].join('');
}
function hereNote(run) {
  const week = run.to === REAL_END ? '' : ` This is your what-if: the expanded models end at FD ${run.to}. The real notice ends them at FD ${REAL_END}.`;
  if (!S.visit.you) return `<p class="tag"><b class="rest">Saved run</b> <span>You did not ask the live desk, so this runs in your browser on the saved memory.${week}</span></p>`;
  if (!S.visit.you.live) return resting(S.visit.you.why, `This step runs in your browser on the saved memory.${week}`);
  return `<p class="tag"><b class="rest">The live desk did not finish this step</b> <span>The page carries on in your browser with the saved memory. Your first answer is still in Meko.${week}</span></p>`;
}
const stepsOf = (run) => ({ receipt: { ...run.receipt }, saved: run.new_memory, withdrawn: run.withdrawn, found: { rows: run.told, yours: !!run.you, sql: run.sql.text, ran_on: run.sql.ran_on }, checked: {} });
const runHere = () => keep({ run: S.visit.you?.recorded && codeAt(S.week) === RECORDED_TO ? { ...live.RECORDED.change, live: true, recorded: true } : live.changeHere(codeAt(S.week), SAVED) });

function change() {
  const { run } = S.visit; const all = everyone();
  const placed = all.map((p) => ({ p, w: weekOf(p) })).filter((q) => q.w >= MIN && q.w <= MAX).sort((a, b) => a.w - b.w || (a.p === me) - (b.p === me));
  main.innerHTML = `<h1>${run ? `${run.what_if ? 'Your what-if: the' : 'The'} recall now runs to FD ${run.to}` : 'October 2017. The recall grows.'}</h1><p class="sub">${run ? `${run.recorded ? 'The recorded visitor approved it, and it was saved.' : run.live ? 'You approved it, and it is saved.' : 'You approved it.'} ${toldLine()}.` : `The real notice, ${OWN}, takes the expanded models to FD ${REAL_END}. ${rec() ? 'The recorded visitor approved it.' : 'Approve it, or move the end to try a what-if.'}`}</p>
  <section class="band" aria-label="Serial codes">
    <p class="small cap">Each mark is one customer with a model the notice expanded, at the FD code on their label. The other ${all.length - placed.length} gave no code, have an older code or another model, or asked about something else.</p>
    <div class="strip"><div class="dots${me ? ' with' : ''}" aria-hidden="true">${placed.map((q) => `<span data-dot="${q.p.id}"></span>`).join('')}</div>
      <div class="rng"><i style="left:0;width:${x(OLD_WEEK + 0.5)}%"></i><b class="lab" style="left:0">Before<span class="wide">: to FD ${OLD_END}</span></b></div>
      <div class="rng${run ? ' set' : ''}"><i style="left:0;width:${x(OLD_WEEK + 0.5)}%"></i><i class="add"></i><b class="lab" style="left:0">Now</b>
        <input type="range" min="${MIN}" max="${MAX}" step="1" value="${S.week}" aria-label="Last recalled serial code"${run || rec() ? ' disabled' : ''}><div class="grip"></div></div>
      <div class="axis" aria-hidden="true">${['9101', '9201', '9301', '9401', '9501'].map((c) => `<span style="left:${Math.max(3, x(monthNo(c)))}%">${c}</span>`).join('')}</div></div>
    <div class="ctl">${run || rec() ? '' : '<button type="button" data-d="-1" aria-label="One month less">&minus;</button><button type="button" data-d="1" aria-label="One month more">+</button>'}<output>To ${weekCode(S.week)}</output><p class="small" id="wi">${run || rec() ? '' : 'A preview in your browser. Nothing is saved until you approve it.'}</p></div>
  </section>
  ${tally()}<div id="work">${run ? worked(run) : `<div class="go"><button type="button" class="btn" id="approve"></button><a class="back" href="#${me ? 'ask' : 'start'}">${me ? `Back to ${words().your} answer` : 'Back to the start'}</a></div>`}</div>
  <p class="vh" role="status" id="say"></p>`;
  const input = $('input[type=range]'), dots = $('.dots');
  const paint = () => {
    const R = results(); const col = dots.clientWidth / N; const size = Math.min(20, Math.max(9, col - 1)); const pile = {};
    dots.style.setProperty('--dot', `${size}px`);
    for (const { p, w } of placed) {
      const k = (pile[w] = (pile[w] ?? 0) + 1);
      $(`[data-dot="${p.id}"]`).innerHTML = mark(R.get(p.id).g, `left:${x(w)}%;bottom:${4 + (k - 1) * (size + 2)}px`) + (p === me ? `<b class="me" style="left:${x(w)}%;bottom:${8 + k * (size + 2)}px">${words().tag}</b>` : '');
    }
    $('.add').style.cssText = `left:${x(OLD_WEEK + 0.5)}%;width:${x(S.week + 0.5) - x(OLD_WEEK + 0.5)}%`; $('.grip').style.left = `${x(S.week + 0.5)}%`;
    input.value = S.week; input.setAttribute('aria-valuetext', weekCode(S.week)); $('output').textContent = `${S.week === SAVED_WEEK ? 'The real notice' : 'Your what-if'}: to ${weekCode(S.week)}`;
    for (const g of Object.keys(GROUPS)) $(`[data-n="${g}"]`).textContent = count(g);
    const mine = me && !placed.some((q) => q.p === me) ? `${words().You} ${rec() ? 'is' : 'are'} under "${GROUPS[R.get('you').g]?.[0] ?? 'Never told'}". ` : '';
    $('.sum').textContent = `${mine}${Object.keys(GROUPS).map(count).join(' + ')} = ${told()}. ${run ? '' : `${toldLine()}.`}`;
    if (run) return; if (rec()) { $('#approve').textContent = `See what happened next, to ${weekCode(S.week)}`; return; }
    $('[data-d="-1"]').disabled = S.week <= OLD_WEEK + 1; $('[data-d="1"]').disabled = S.week >= MAX; $('#approve').textContent = `Approve ${S.week === SAVED_WEEK ? 'the real range' : 'your what-if'}, to ${weekCode(S.week)}`;
  };
  const set = (w) => {
    S.week = Math.min(MAX, Math.max(OLD_WEEK + 1, w)); paint(); clearTimeout(set.t);
    set.t = setTimeout(() => { const s = $('#say'); if (s) s.textContent = `To ${weekCode(S.week)}. Contact ${count('contact')}, ask ${count('ask')}, leave alone ${count('leave')}, a person reads ${count('person')}.`; }, 400);
  };
  input.addEventListener('input', () => set(+input.value));
  for (const b of $$('[data-d]')) b.addEventListener('click', () => set(S.week + +b.dataset.d));
  $('#approve')?.addEventListener('click', () => approveChange(paint));
  $('#undo')?.addEventListener('click', () => { keep({ run: null, filed: null, lesson: null, again: null, late: null, next: null }); render(); });
  repaint = paint; paint();
}
function worked(run) {
  const next = !me ? 'See who we told' : rec() ? 'See what the visitor had been told' : 'See what we told you';
  return `${run.recorded ? '' : run.live ? `<p class="tag"><b>Live, done just now</b> <span>Meko Cloud holds the new range. The people were found in ${esc(run.sql.ran_on)}.</span></p>` : hereNote(run)}
  <ol class="did">${run.live ? liveLines(stepsOf(run)) : hereLines(run)}</ol>
  <div class="go"><a class="btn" href="#told">${next}</a>${run.live ? '' : '<button type="button" class="linkish" id="undo">Try another end</button>'}</div>`;
}
async function approveChange() {
  const y = S.visit.you, to = codeAt(S.week);
  if (!y?.live) { runHere(); return render(); }
  $('input[type=range]').disabled = true; for (const b of $$('.ctl button')) b.disabled = true;
  $('#wi').textContent = '';
  const done = {}; const box = $('#work');
  const show = () => { if (box.isConnected) box.innerHTML = `<p class="tag"><b>Live, running now</b> <span>Each line fills in when the desk has really done it.</span></p><ol class="did" role="status">${liveLines(done)}</ol>`; };
  show(); box.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  const run = await live.changeLive(y, to, (s) => { done[s.step] = s; show(); });
  if (S.visit.you !== y) return;
  if (run) keep({ run }); else runHere();
  if (location.hash === '#change') render(false);
}

// ---------- 3. we told you ----------
const placeOf = (p) => PLACES.find((q) => q[0] === p.v?.via);
function route(p) {
  if (!p.v) return 'Never shown the old range, so there is nothing to work out again.';
  const mid = p.v.via === 'quick sheet' ? 'the shared note, then the quick sheet' : p.v.via.startsWith('same range') ? 'the shared note, then a note retyped by hand' : placeOf(p)[1].toLowerCase();
  return `The old range reached this answer through ${mid}.`;
}
const turnAgain = (r, g) => `<dl class="turn"><dt>Told then</dt><b>${SAID[r.old]}</b><dt>With the recall to ${weekCode(S.week)}</dt><b${g === 'contact' ? ' class="warn"' : ''}>${SAID[r.next] ?? 'not checked'}</b></dl>`;
/** Step 3 without the visitor follows Nora, the caller on the first screen. */
const hero = () => me ?? byId.get(D.leads.contact);

function headFor(p, r, g) {
  const wk = weekOf(p), w = words(), us = p === me ? w.you : p.first, model = p.reading.units[0]?.model;
  const said = { safe_to_use: 'it was not in the recall', stop_using: 'to stop using it' }[p.conclusion];
  if (g === 'contact') return [`We told ${us}.`, `On ${day(p.day)} our agent told ${us} ${said ?? 'something else'}, and the notice said the same. The recall now runs to ${weekCode(S.week)}${wk ? `, and ${p === me ? w.your : 'the'} label says ${weekCode(wk)}` : ''}.`];
  if (g === 'ask') return [`We told ${us}, but never learned enough.`, `The chat has ${model ? 'no serial code' : p.reading.units[0]?.code ? 'no model number' : 'neither a model number nor a serial code'}, so nobody can say if ${p === me && !rec() ? 'yours' : 'this one'} is in the recall. The store gave the range first and asked for the label last.`];
  if (g === 'person') return [`We told ${us}. A person should read the chat.`, r.why];
  if (g === 'leave') return [r.bucket === 'no_change' ? `We told ${us}, and it still holds.` : 'The answer stands.', r.why];
  return [`${w.You} ${w.were} never told the old range.`, 'This answer was not shown it, so there is nothing to correct.'];
}
function letter(p, r, g) {
  if (r?.draft) return `<div class="letter"><header>To ${p === me ? words().you : esc(p.name)}, from Quaymont Home</header><p>${esc(r.draft)}</p></div>`;
  const why = g === 'person' ? 'A person reads the chat first. We do not count "could not check" as "no problem".'
    : r?.next === 'safe_to_use' ? 'The answer is still right. A message would only cause worry.'
      : r?.next === 'stop_using' ? 'The answer was to stop using it, and that still holds.' : 'This answer did not rest on the old range.';
  return `<div class="letter none"><header>No message</header><p>${why}</p></div>`;
}
function toldPage() {
  if (needRun()) return;
  const p = hero(), { r, g } = results().get(p.id), { filed, you } = S.visit; const head = headFor(p, r, g); const isMe = p === me;
  const used = p.sources.find((s) => s.applied); const n = told();
  main.innerHTML = `<h1>${head[0]}</h1><p class="result">${mark(g)}<span>${esc(head[1])}</span></p>
  <div class="two"><section class="fix" aria-label="Message">${letter(p, r, g)}
      <div class="sign">${filed ? `<p><b>${r?.draft ? 'Approved' : 'Filed'}.</b> ${filed.live ? `The notice is in Meko, with ${words().your} line in it.` : 'The notice is on the next page.'} Nothing was sent.</p><a class="btn" href="#after">${me ? 'Does the next desk know?' : 'See what the next desk says'}</a>`
    : `<button type="button" class="btn" id="file">${rec() ? 'See it approved and filed' : r?.draft ? 'Approve this message' : 'File the notice'}</button><p class="small" role="status" id="filing">${rec() ? 'The recorded visitor approved this message. Nothing was sent.' : r?.draft ? 'Written by code from the dates and ranges. It waits for a person, and here that is you. Nothing is sent.' : `The notice records who had been told${me ? ', you too' : ''}. Nothing is sent.`}</p>`}</div></section>
    <dl class="book"><div><dt>${isMe ? words().You : esc(p.first)} asked</dt><dd><p class="small">${day(p.day)}, ${esc(AGENT[p.agent].toLowerCase())}</p><p class="said">${esc(p.thread)}</p></dd></div>
      <div><dt>We answered</dt><dd class="said">${esc(p.reply)}</dd></div>
      <div><dt>It rested on</dt><dd>${used ? `<details class="fold"><summary>The recall note the desk had</summary>${brief(used.text ?? D.texts[used.id], p.reading.units[0]?.model)}</details>` : 'No note.'}</dd></div>
      ${r ? `<div><dt>Worked out again</dt><dd>${turnAgain(r, g)}</dd></div>` : ''}
      ${isMe ? '' : `<div><dt>The full record</dt><dd><a href="#person/${p.id}">Every step, with ids</a></dd></div>`}</dl></div>
  <section class="crowd"><h2>${isMe && r ? `${words().You} ${rec() ? 'is' : 'are'} one of ${n}` : `${n} people were told`}</h2><p class="sub">Not all of them need a message. Pick anyone to see how the old range reached them.</p>
    <div class="who"></div>${flow()}</section>`;
  drawFlow();
  $('#file')?.addEventListener('click', async (e) => {
    const b = e.currentTarget; b.disabled = true; if (!rec()) b.textContent = 'Filing the notice';
    let got = null; if (S.visit.run.recorded) got = live.RECORDED.approve; else if (S.visit.run.live) { $('#filing').textContent = 'The notice is being saved in Meko and read back.'; got = await live.approveLive(you); if (S.visit.you !== you) return; }
    keep({ filed: got ? { live: true, notice: got.notice, artifact: got.artifact, same: got.same_as_sent } : { live: false, notice: writeNotice() } });
    if (location.hash === '#told') location.hash = 'after';
  });
}
/** The saved run's own notice, or, with the visitor or another week in it, one written here by the Worker's function. */
function writeNotice() {
  const { run } = S.visit; if (!me && S.week === SAVED_WEEK) return D.report;
  const rows = everyone().map((p) => ({ p, r: results().get(p.id).r })).filter((q) => q.r)
    .map(({ p, r }) => ({ id: p.id, you: p === me, name: p.name, channel: p.channel, day: p.day, bucket: r.bucket, old: r.old, next: r.next, why: r.why, draft: r.draft }));
  return live.noticeHere({ old: run.old_memory.text, now: run.new_memory.text, newId: run.new_memory.id, whatIf: run.what_if, day: run.day, rows });
}
/** Steps 3 and 4 need an approved change. A visitor with a live chat makes it on step 2. Without one, the saved run stands in. */
function needRun() {
  if (S.visit.run) return false;
  if (S.visit.you) { location.replace('#change'); return true; }
  runHere(); return false;
}
function flow() {
  const R = results(), folk = everyone(), never = folk.filter((p) => R.get(p.id).g === 'never');
  const still = under('no_change').length, apart = under('not_dependent').length;
  const lot = ([g, [t, s]]) => {
    const list = folk.filter((p) => R.get(p.id).g === g); const sub = g === 'leave' ? `${still} answers still hold. ${apart} were never about the recall.` : s;
    return `<section class="lot"><h3><span>${list.length}</span> ${t}</h3><p>${sub}</p><div class="marks" role="group" aria-label="${t}">${list.map((p) => `<button type="button" data-p="${p.id}" tabindex="-1" aria-label="${esc(p.name)}, ${t}"${p === me ? ' class="mine"' : ''}>${mark(g)}${p === me ? words().tag : ''}</button>`).join('')}</div></section>`;
  };
  return `<div class="flow"><svg class="wires" aria-hidden="true"></svg>
    <div class="from"><p class="root">Recall 16-003 on its own. It was in four places.</p>${PLACES.map(([k, t, s]) => `<div class="place" data-place="${esc(k)}"><b>${t}</b><strong>${folk.filter((p) => p.v?.via === k && R.get(p.id).r).length}</strong><span>${s}</span></div>`).join('')}</div>
    <div class="to">${Object.entries(GROUPS).map(lot).join('')}
    <p class="small never">${never.length} more people asked something else and were never shown the old range.</p></div></div>
  <p class="small wide gap">Lines show the note each answer used. If it used none, the line starts at an old note it was shown.</p>`;
}
function drawFlow() {
  const R = results(), folk = everyone().filter((p) => R.get(p.id).r); const buttons = $$('[data-p]'), wires = $('.wires');
  const show = (id) => {
    const p = byId.get(id), { g } = R.get(id); S.seen = id;
    for (const b of buttons) { const on = b.dataset.p === id; b.classList.toggle('on', on); b.tabIndex = on ? 0 : -1; }
    for (const w of $$('path', wires)) w.setAttribute('class', w.dataset.w === id ? `on ${g}` : '');
    const on = $('path.on', wires); if (on) wires.append(on);
    for (const f of $$('.place')) f.classList.toggle('on', f.dataset.place === p.v?.via);
    const who = $('.who'); who.className = `who ${g}`;
    who.innerHTML = `<div><p class="path">${p === me ? words().You : esc(p.name)}, ${day(p.day)}. ${GROUPS[g][0]}.</p><p>${route(p)}</p></div>${p === me ? '' : `<a class="btn plain" href="#person/${id}">Open ${esc(p.first)}'s page</a>`}`;
  };
  const draw = () => {
    const box = $('.flow').getBoundingClientRect(); if (!wires.getClientRects().length) return;
    const lane = {};
    wires.innerHTML = buttons.map((b) => {
      const p = byId.get(b.dataset.p); const a = $(`[data-place="${p.v.via}"]`).getBoundingClientRect(), m = b.getBoundingClientRect(), to = b.closest('.lot').getBoundingClientRect();
      const k = (lane[p.v.via] = (lane[p.v.via] ?? 0) + 1); const total = folk.filter((q) => q.v.via === p.v.via).length;
      const x1 = a.right - box.left, y1 = a.top - box.top + a.height * (k / (total + 1)), x2 = to.left - box.left + 14, y2 = m.top - box.top + m.height / 2, c = (x2 - x1) / 2;
      return `<path data-w="${p.id}" d="M${x1} ${y1}C${x1 + c} ${y1} ${x2 - c} ${y2} ${x2} ${y2}"/>`;
    }).join('');
    show(S.seen);
  };
  if (!R.get(S.seen)?.r) S.seen = D.leads.contact;
  for (const b of buttons) {
    b.addEventListener('mouseenter', () => show(b.dataset.p)); b.addEventListener('focus', () => show(b.dataset.p));
    b.addEventListener('click', () => { if (b.dataset.p !== 'you' && matchMedia('(hover:hover)').matches) location.hash = `person/${b.dataset.p}`; else show(b.dataset.p); });
    b.addEventListener('keydown', (e) => { const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!step) return; e.preventDefault(); buttons[(buttons.indexOf(b) + step + buttons.length) % buttons.length].focus(); });
  }
  show(S.seen); draw(); repaint = draw; document.fonts?.ready.then(() => repaint === draw && draw());
}

// ---------- one saved person ----------
function personPage(id) {
  if (id === 'you') return location.replace('#told');
  if (needRun()) return;
  const p = byId.get(id) ?? byId.get(D.leads.contact); S.seen = p.id;
  const { r, g } = results().get(p.id); const step = (t) => D.stories[p.id].find((s) => s.title.includes(t))?.text ?? '';
  const used = p.sources.find((s) => s.applied); const from = step('used one of them').replace(/^"[\s\S]*?" (?=Written by|This is|No link|It )/, '');
  const [t, s] = g === 'never' ? ['Never shown the old range', 'There is nothing to work out again.'] : GROUPS[g];
  const held = p.sources.some((q) => !q.shown), others = p.sources.filter((q) => !oldIds.has(q.id));
  const msg = r?.draft ?? null; const key = `${p.id}@${S.week}`; const text = S.edits[key] ?? msg;
  const oldNotes = p.sources.filter((q) => oldIds.has(q.id)).sort((a, b) => b.applied - a.applied).map((q) => `<li${q.applied ? ' class="used"' : ''}><span>${q.applied ? 'Used' : q.shown ? 'Not used' : 'Held back'}</span><div>${brief(D.texts[q.id], p.reading.units[0]?.model)}</div></li>`).join('');
  main.innerHTML = `<nav class="pick" aria-label="People"><a href="#told">Back to everyone</a>${['contact', 'ask', 'leave'].map((k) => { const q = byId.get(D.leads[k]); return `<a href="#person/${q.id}"${q.id === p.id ? ' aria-current="page"' : ''}>${esc(q.name)}</a>`; }).join('')}</nav>
  <h1>What did we tell ${esc(p.first)}, and why?</h1><p class="result">${mark(g)}<span><b>${t}.</b> ${esc(r?.why ?? s)}</span></p>
  <div class="two"><div><dl class="book">
    <div><dt>${esc(p.first)} asked</dt><dd><p class="small">${day(p.day)}, ${esc(AGENT[p.agent])}</p><p class="said">${esc(p.thread)}</p></dd></div>
    <div><dt>The agent looked it up</dt><dd><p>${esc(step('looked it up'))}</p><ul class="notes">${oldNotes}${others.length ? `<li><span>Not used</span><span>${others.length} notes about other things, listed below under the source ids.</span></li>` : ''}</ul>${held ? '<p class="small">Phone and returns staff work from the quick sheet, so the notice and the shared note are held back.</p>' : ''}</dd></div>
    ${used ? `<div><dt>It used one note</dt><dd>${esc(from)}</dd></div>` : ''}
    <div><dt>A fixed rule decided</dt><dd>${esc(step('fixed rule'))}</dd></div>
    <div><dt>The agent answered</dt><dd class="said">${esc(p.reply)}</dd></div>
    ${r ? `<div><dt>Worked out again</dt><dd>${turnAgain(r, g)}</dd></div>` : ''}
  </dl>
  <details><summary>Trace it to the source</summary><p class="small">Meko's own log of this conversation, and the ids in the saved run.</p>
    <table><thead><tr><th>Call</th><th>Agent</th><th>Memories</th><th>Documents</th></tr></thead><tbody>${D.traces[p.id].map((q) => `<tr><td class="id">${esc(q.tool)}</td><td>${esc(AGENT[q.agent] ?? q.agent)}</td><td>${q.memories}</td><td>${q.knowledge}</td></tr>`).join('')}</tbody></table>
    <table><tbody><tr><th>Conversation</th><td class="id">${p.conversation}</td></tr><tr><th>Turn</th><td class="id">${p.message}</td></tr>${p.sources.map((q) => `<tr><th>${q.s}, ${q.kind === 'derived' ? 'quick sheet' : q.kind}</th><td><span class="id">${q.id}</span><br>${note(D.texts[q.id])}</td></tr>`).join('')}</tbody></table></details></div>
  <section class="msg" aria-label="Message">${msg ? `<h2><label for="m">Message to ${esc(p.first)}</label></h2><p class="small">Written by code from the dates and ranges. Change any word.</p><textarea id="m" spellcheck="true">${esc(text)}</textarea><button class="btn" type="button" id="ok">Approve this message</button><p id="done" role="status" class="small gap"></p>`
    : g === 'person' ? '<h2>No message yet</h2><p class="gap">A person reads this chat first. We do not count "could not check" as "no problem".</p>'
      : g === 'leave' ? `<h2>No message</h2><p class="gap">${r.next === 'safe_to_use' ? `The answer still holds with the recall to ${weekCode(S.week)}. Writing to ${esc(p.first)} would only cause worry.` : 'The new range does not change what we said.'}</p>` : '<h2>No message</h2><p class="gap">This answer did not come from the old range.</p>'}</section></div>
  <div class="go"><a class="btn" href="#told">Back to everyone</a></div>`;
  if (!msg) return;
  const box = $('#m'), ok = $('#ok'), done = $('#done');
  const paint = () => {
    const yes = S.approved[key]; box.readOnly = !!yes; ok.textContent = yes ? 'Take back approval' : 'Approve this message'; ok.classList.toggle('plain', !!yes);
    done.innerHTML = yes ? '<b>You approved this message.</b> Nothing is sent. It stays in this browser tab.' : 'Nothing goes out without a person. In the saved run a script pressed this button.';
  };
  box.addEventListener('input', () => { S.edits[key] = box.value; ok.disabled = !box.value.trim(); });
  ok.addEventListener('click', () => { S.approved[key] = !S.approved[key]; paint(); }); paint();
}

// ---------- 4. after ----------
/** The filed notice, as it came back, on paper. The long "leave them" lists are folded. */
function paper(md) {
  const model = hero().reading.units[0]?.model; const changed = (l) => { const m = /^(Before|After): ([\s\S]*)/.exec(l); return m ? `<div class="was"><b>${m[1]}</b>${brief(m[2], model, m[1] === 'After')}</div>` : `<p class="small">${esc(l)}</p>`; };
  const parts = md.split(/\n#{2,3} /).slice(1).map((b) => [b.slice(0, b.indexOf('\n')), b.slice(b.indexOf('\n') + 1).trim()]);
  const body = (k) => parts.find(([t]) => t === k)?.[1] ?? ''; const list = (b) => b.split('\n').filter((l) => l.startsWith('- ')).map((l) => l.slice(2));
  const rows = body('Who had been told').split('\n').filter((l) => /^\| [A-Z]/.test(l) && !l.startsWith('| Result')).map((l) => l.split('|').slice(1, 3).map((c) => c.trim()));
  const name = (l) => { const m = /^\**(.*?)\**, (.*?), (\d{4}-\d\d-\d\d)/.exec(l); return m[1] === 'You' ? `<li class="you"><b>${words().You}</b>, ${day(m[3])}. ${esc(l.slice(l.indexOf(').') + 2).trim().replace('approved by you', `approved by ${rec() ? 'the visitor' : 'you'}`))}</li>` : `<li>${esc(m[1])}, ${day(m[3])}</li>`; };
  const kept = rows.filter((r) => r[0].startsWith('Leave') && +r[1]).map((r) => r[0]);
  const people = parts.filter(([t]) => /^(Contact|Ask|Leave|A person)/.test(t)).map(([t0, b]) => {
    const t = t0.startsWith('Leave') ? kept.shift() ?? t0 : t0;
    const names = list(b);
    const you = names[0].startsWith('**You') ? `<ul class="names">${name(names[0])}</ul>` : ''; const rest = you ? names.slice(1) : names;
    return `${you}${rest.length ? `<details${t.startsWith('Leave') ? '' : ' data-print'}><summary>${esc(t)}${you ? ', the others' : ''} (${rest.length})</summary><ul class="names">${rest.map(name).join('')}</ul></details>` : ''}`;
  }).join('');
  const yours = body('The message you approved').replace(/^> /, ''); const total = rows.reduce((n, r) => n + +r[1], 0);
  return `<article class="paper"><h2>Correction notice for a shared fact</h2><p class="small gap">A real recall. A made-up store and customers. No message was sent.</p>
    <h3>What changed</h3>${list(body('What changed')).map(changed).join('')}
    <h3>Who had been told</h3><p>${esc(rec() ? body('Who had been told').split('\n')[0].replace('is yours', "is the recorded visitor's") : body('Who had been told').split('\n')[0])}</p><table><tbody>${rows.map(([a, b]) => `<tr><td>${esc(a)}</td><td>${b}</td></tr>`).join('')}<tr class="total"><td>Together</td><td>${total}</td></tr></tbody></table>
    ${people}${yours ? `<h3>The message ${words().you} approved</h3><p>${esc(yours)}</p>` : ''}</article>`;
}
const others = () => savedNotes().filter((n) => !oldIds.has(n.id));

/** The four desks of the saved run, or the same rule at another week. */
function savedDesks() {
  if (S.week === SAVED_WEEK) {
    const from = { document: 'the new notice', derived: 'the new quick sheet', fact: 'the new shared note' };
    return `<p class="qline">"${esc(D.after[0].thread)}"</p><div class="desks"><table class="stacked"><thead><tr><th>Agent</th><th>Answer</th><th>Read from</th></tr></thead><tbody>${D.after.map((a) => `<tr><th scope="row">${AGENT[a.agent]}</th><td>${esc(a.reply)}</td><td data-l="Read from">${from[a.sources.find((s) => s.applied).kind]}</td></tr>`).join('')}</tbody></table></div>`;
  }
  const p = hero(), rule = live.newRule(codeAt(S.week)); const reply = safetyReply(rule, p.reading.units, decide(rule, p.reading.units).perUnit);
  return `<div class="pair">${slip({ from: AGENT[p.agent], when: `${day(p.day)}, before`, who: p.name, asked: p.thread, reply: esc(p.reply) })}${slip({ from: 'Any desk', when: 'now', who: p.name, asked: 'The same question', reply: esc(reply), cls: 'now' })}</div><p class="small gap">The second answer was worked out in your browser. The saved run used the real notice.</p>`;
}
function secondDesk() {
  const { you: y, again: a, lesson, run, late } = S.visit; const asks = y.conclusion === 'cannot_tell';
  const w = words(); const first = slip({ from: 'Store chat', when: `${day(y.day)}, before`, who: w.You, asked: y.said, reply: esc(y.reply) });
  if (!a) {
    if (!asks) return `<div class="pair">${first}<section class="turnto"><h2>Now ask another desk</h2><p>The returns desk has not seen ${rec() ? 'that' : 'your'} chat. It has only what Meko holds.</p><button type="button" class="btn" id="second">${rec() ? 'See what the returns desk said' : 'Ask the returns desk the same thing'}</button><p class="small" role="status" id="busy"></p></section></div>`;
    const n = count('ask');
    return `<div class="pair">${first}<section class="turnto"><h2>Why could we not tell you?</h2><p>${n} of ${told()} people are under Ask, and you are one. The desks gave the range first and asked for the label last, so those chats ended without it. One habit would change that:</p>
      <blockquote>When a customer asks whether a dishwasher is safe, first ask for the model number and the serial code.</blockquote>
      <button type="button" class="btn" id="teach">Teach the desks to ask first</button><p class="small" role="status" id="busy">It changes nothing until you approve it. Then the returns desk gets your question again.</p></section></div>`;
  }
  const used = a.notes.find((n) => n.applied), needs = !!a.asked_first; const lines = [];
  if (lesson && !S.visit.next) lines.push(didLine(lesson.live ? 'The lesson is saved in Meko, for your visit only.' : 'The lesson, kept in this browser.', more('The lesson', `<p>${note(lesson.lesson.text)}</p>${ids([['Memory id', lesson.lesson.id]])}`)));
  if (needs) lines.push(didLine(`The returns desk ${a.live ? `found the lesson${a.lesson_from === 'Postgres' ? ' in Postgres, because the search in Meko did not bring it back' : ' in Meko'}` : 'read the lesson'} and asked before it answered.`));
  else if (used) lines.push(didLine(`The returns desk ${a.live ? 'searched Meko itself and ' : ''}answered from ${used.kind === 'fact' ? 'the new range' : 'one of the store\'s notes'}.`, more('The note it used', `${brief(used.text, visitorModel())}${ids([['Memory id', a.live ? used.id : null], ['Conversation', a.conversation], ['Turn', a.message]])}`)));
  if (a.live && a.withdrawn_for_you.length) lines.push(didLine(`It left out ${a.withdrawn_for_you.length} note${a.withdrawn_for_you.length > 1 ? 's' : ''} that still gave recall 16-003 on its own.`, more('What it left out', `<ul>${a.withdrawn_for_you.map((n) => `<li>${brief(n.text, visitorModel())}</li>`).join('')}</ul>`)));
  let end = '';
  if (needs && !late) end = `<form class="reply"><h3>Your label</h3>${plate(y.label.model, `FD ${y.label.code}`)}<button class="btn">Read it out</button></form>`;
  if (needs && late) {
    const rule = live.newRule(run.to), units = [{ model: late.model, code: codeAt(late.week) }];
    end = `<dl class="then"><dt>You</dt><dd>${esc(late.model)}, ${weekCode(late.week)}.</dd><dt>The store's AI agent</dt><dd>${esc(safetyReply(rule, units, decide(rule, units).perUnit))}</dd></dl><p class="small end">This last answer was worked out in your browser by the same rule. It is not saved.</p>`;
  }
  return `<div class="pair">${first}${slip({ from: AGENT.returns_desk, when: `${day(a.day)}, after`, who: w.You, asked: y.said, reply: esc(a.reply), tag: end, cls: 'now' })}</div>
    ${run.recorded ? '' : a.live ? '<p class="tag"><b>Live, answered now</b> <span>A second agent, in its own Meko conversation.</span></p>' : `<p class="tag"><b class="rest">${y.live ? 'The live desk did not finish this step' : 'The live desk is resting'}</b> <span>The same code answered in your browser, from ${run.live ? 'the range you saved' : 'the saved memory'}.</span></p>`}
    <ol class="did">${lines.join('')}</ol>`;
}
const LESSON = 'When a customer asks whether a dishwasher is safe, first ask for the model number and the serial code.';
/** The end of the story in three boxes: who is still unknown, one lesson, and a desk that asks first. */
function strip({ rows, done, middle, last }) {
  return `<section class="crowd finale"><h2>${rows.length} people are still unknown.${done ? ' The next one is asked first.' : ' One lesson changes that for the next one.'}</h2><ol class="loop"><li><h3>Nobody can tell them yet</h3><p>Their chats ended without a model number or a serial code.</p>${rows.slice(0, 2).map(({ p }) => `<p class="said">"${esc(p.thread)}"</p><p class="small">${esc(p.name)}, ${day(p.day)}</p>`).join('')}</li>
    <li${done ? '' : ' class="do"'}><h3>${done ? 'One lesson, approved' : 'Approve one lesson'}</h3><p class="said">${LESSON}</p>${middle}</li>
    <li${done ? ' class="do"' : ' class="wait"'}><h3>The next desk asks first</h3>${last}</li></ol></section>`;
}
const chat = (rows) => `<dl class="mini">${rows.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl>`;
function lessonForAll() {
  const { you: y, again: a, lesson, next, run } = S.visit; const rows = under('ask'); if (!rows.length) return '';
  if (!y) { const n = D.next.people[0]; return strip({ rows, done: true, middle: '<p class="small">In the saved run a script stood in for the person who approves.</p>', last: chat([[n.name, n.turns[0].said], ['Returns desk', n.turns[0].reply]]) }); }
  if (!a || (a.asked_first && !next)) return '';
  if (!next) return strip({ rows, done: false, middle: `<button type="button" class="btn" id="teachall">${rec() ? 'See it approved' : 'Approve the lesson'}</button><p class="small" role="status" id="busy2">${rec() ? '' : 'It changes nothing until you approve it.'}</p>`, last: '<p>A new customer writes in as soon as the lesson is approved.</p>' });
  const how = `${run.recorded ? 'Recorded.' : next.live ? 'Live, answered now.' : 'Answered in your browser by the same code.'}${next.live && next.lesson_from ? ` The desk found the lesson in ${next.lesson_from === 'Meko' ? 'Meko' : 'Postgres, because the search in Meko did not bring it back'}. This chat is not saved, to spare turns.` : ''}`;
  return strip({ rows, done: true, middle: `<p class="small">${lesson.live ? `Saved in Meko, for ${rec() ? 'that' : 'this'} visit only. In the saved run it was shared with every desk.` : 'Kept in this browser.'}${lesson.replayed ? " Then Meko's self-learning ran a saved question again." : ''}</p>${more('The ids', `<p>${note(lesson.lesson.text)}</p>${ids([['Memory id', lesson.lesson.id], ['Test prompt', lesson.replayed?.prompt]])}`)}`,
    last: `${chat([['The next customer', next.said], ['Returns desk', next.reply]])}<p class="small">${how}</p>${more('Without the lesson', `<p>${esc(next.without_lesson)}</p>`)}` });
}
async function teachAll(b) {
  const { you: y, run } = S.visit; b.disabled = true; $('#busy2').textContent = 'Saving the lesson, then a new customer writes in.';
  if (run.recorded) { keep({ lesson: live.RECORDED.teach, next: live.RECORDED.next }); render(false); return toView('.finale'); }
  const got = run.live ? await live.teachLive(y) : null; const next = got ? await live.nextLive(y) : null; if (S.visit.you !== y) return;
  const lesson = got ?? live.teachHere(under('ask').map(({ p }) => ({ units: p.v.second_reading?.units ?? [] })), told());
  keep({ lesson, next: next ?? live.nextHere(run.new_memory.text) }); if (location.hash === '#after') { render(false); toView('.finale'); }
}
function leftSearch() {
  const { run } = S.visit;
  if (run.live) return `<h2>What the desks no longer use</h2><p class="gap">${run.no_longer_seen.length} notes gave recall 16-003 on its own, or were written from one that does. For ${rec() ? 'that' : 'your'} visit no desk answers from them. The record of who was told stays.</p>`;
  return `<h2>What left search in the saved run</h2><p class="gap">${D.replaced.retired.length} notes that gave recall 16-003 on its own: the notice document, the shared note, the quick sheet and a note retyped by hand. We searched again after removing them. ${D.replaced.stillFound.length ? `${D.replaced.stillFound.length} still came back.` : 'None came back.'} The record of who was told stays.</p>`;
}
function after() {
  if (needRun()) return;
  const { you: y, again: a, filed } = S.visit;
  const head = !y ? 'The next customer hears the new answer' : !a ? 'Does the next desk know?' : a.asked_first ? 'Now the desk asks first' : a.conclusion !== y.conclusion ? 'The next desk gives the new answer' : a.conclusion === 'not_applicable' ? 'The next desk says the same' : 'The next desk works from the new range';
  main.innerHTML = `<h1>${head}</h1><p class="sub">${!y ? 'The old range left search. The record of who was told stays.' : a ? 'Same question, another agent, the same Meko datapack.' : `The change is in. One agent gave ${words().you} the old answer, and three others share its memory.`}</p>
  <div id="desk2">${y ? secondDesk() : savedDesks()}</div>${lessonForAll()}
  <div class="two filed"><div>${filed ? paper(filed.notice) : `<section class="paper"><h2>Correction notice for a shared fact</h2><p class="gap">Not filed yet. It waits for an approval on the page before.</p><p class="gap"><a class="btn plain" href="#told">Go back and approve</a></p></section>`}</div>
  <section class="no-print">${filed ? `<h2>${filed.live ? 'Filed in Meko' : !y && S.week === SAVED_WEEK ? 'The saved run\'s notice' : 'Written in your browser'}</h2><p class="gap">${filed.live ? `This is the notice as Meko gave it back${filed.same ? ', letter for letter what was sent' : ''}.${rec() ? ' On file, the visitor\'s line says "You".' : ''}` : !y && S.week === SAVED_WEEK ? 'Filed in Meko during the saved run. A script stood in for the shift lead.' : 'The live desk files this in Meko. This one was written here, by the same function.'}</p>${filed.live ? ids([['Artifact', filed.artifact]]) : ''}<p class="gap"><button class="btn plain" type="button" id="print">Print it on one page</button></p><div class="space"></div>` : ''}${leftSearch()}</section></div>
  <div class="go"><a class="btn${y && (!a || !S.visit.next && !a.asked_first) ? ' plain' : ''}" href="#how">See how it works</a><a class="btn plain" href="#own">Try it on your own chats</a><button type="button" class="linkish" id="over">Start again</button></div>`;
  $('#print')?.addEventListener('click', () => print()); $('#over').addEventListener('click', () => { startOver(); location.hash = 'start'; });
  $('#second')?.addEventListener('click', (e) => askSecond(e.currentTarget, 'The returns desk is searching the shared memory.'));
  $('#teachall')?.addEventListener('click', (e) => teachAll(e.currentTarget));
  $('#teach')?.addEventListener('click', async (e) => {
    const b = e.currentTarget; b.disabled = true; $('#busy').textContent = 'Saving the lesson in Meko.';
    const got = S.visit.run.live ? await live.teachLive(y) : null; if (S.visit.you !== y) return;
    const rows = under('ask').map(({ p }) => ({ units: p.v.second_reading?.units ?? [] }));
    keep({ lesson: got ?? live.teachHere(rows, told()) }); await askSecond(b, 'The lesson is shared. The returns desk is reading your question.');
  });
  $('.reply')?.addEventListener('submit', (e) => { e.preventDefault(); { const { label } = S.visit.you; keep({ late: { model: label.model, week: monthNo(label.code) } }); }; render(false); toView('.then'); });
}
async function askSecond(button, words) {
  const { you: y, run, lesson } = S.visit; button.disabled = true; $('#busy').textContent = words;
  // A lesson that lives only in this browser cannot be found by a live desk.
  const got = run.recorded ? live.RECORDED.again : run.live && (!lesson || lesson.live) ? await live.againLive(y) : null; if (S.visit.you !== y) return;
  keep({ again: got ?? live.againHere(y, run.new_memory.text, others(), lesson) }); if (location.hash === '#after') { render(false); toView('.slip.now'); }
}
/** On a phone the new part is below the fold. */
const toView = (s) => { if (innerWidth <= 860) $(s)?.scrollIntoView({ block: 'start' }); };

// ---------- routing ----------
const STEPS = [['ask', 'Ask'], ['change', 'The recall grows'], ['told', 'We told you'], ['after', 'After']];
addEventListener('beforeprint', () => $$('details[data-print]').forEach((d) => { d.open = true; }));
const PAGES = { start: [start, 'Who Did We Tell?'], ask: [askPage, 'Ask'], change: [change, 'The recall grows'], told: [toldPage, 'We told you'], person: [(id) => personPage(id), 'One person'], after: [after, 'After'], how: [(id) => howPage(main, id), 'How it works'], own: [() => ownPage(main), 'Your own chats'] };
const MOVED = { people: 'told', learning: 'how/run', measured: 'how/run', meko: 'how/meko', real: 'how/real' };
let repaint = null, first = true;
function stamp(page) {
  const y = S.visit.you, made = 'The recall is real. The store, the customers and their words are made up. Nothing is sent.';
  if (page === 'start') return '<b>Real recall, made-up store</b><span>Both recall notices are real. The store, Nora and what they say are made up.</span>';
  if (page === 'own') return ownStamp();
  if (page === 'how') return `<b>Real recall, made-up store</b><span>${made}</span>`;
  if (page === 'ask' && !y) return `<b>Ask</b><span>${made}</span>`;
  if (y?.recorded) return `<b>Recorded live visit, 29 December 2026</b><span>${made}</span>`;
  if (page === 'ask' && y.live) return `<b>Live</b><span>${made}</span>`;
  if (y?.live && S.visit.run?.live !== false) return `<b>You are live${page === 'person' ? ', this person is not' : ''}</b><span>The others are from a run saved on 29 December 2026. ${made}</span>`;
  return `<b>Saved run${y ? ', plus you' : ''}</b><span>Recorded 29 December 2026 on Meko Cloud. ${made}</span>`;
}
function render(top = true) {
  let [page, id] = location.hash.slice(1).split('/'); if (page === 'main') return;
  if (MOVED[page]) return location.replace(`#${MOVED[page]}`);
  if (!PAGES[page]) page = 'start';
  repaint = null; const at = location.hash; PAGES[page][0](id); if (location.hash !== at) return; // the page sent the visitor elsewhere
  const now = page === 'person' ? 'told' : page;
  $('#steps').innerHTML = page === 'start' || page === 'own' ? '' : `<ol>${STEPS.map(([k, t], i) => `<li><a href="#${k}"${k === now ? ' aria-current="step"' : ''}>${i + 1} <span>${k === 'told' && (!me || rec()) ? 'Who we told' : t}</span></a></li>`).join('')}</ol>`;
  for (const a of $$('.howlink')) a.toggleAttribute('aria-current', a.hash === `#${page}`); $('.stamp').innerHTML = stamp(page);
  document.title = page === 'start' ? PAGES.start[1] : `${PAGES[page][1]} | Who Did We Tell?`;
  if (!first) { if (top && !(page === 'how' && id)) scrollTo(0, 0); const h = $('h1', main); h.tabIndex = -1; h.style.outline = 'none'; h.focus({ preventScroll: true }); }
  first = false;
}
keep({}); if (me) S.seen = 'you';
addEventListener('hashchange', () => render());
addEventListener('resize', () => repaint?.());
$('#skip').addEventListener('click', (e) => { e.preventDefault(); main.focus(); });
render();
