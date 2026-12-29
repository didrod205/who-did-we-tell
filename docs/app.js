// Four steps: ask, the recall grows, we told you, after. The visitor is one of the customers from the first step to the last.
import { D, REPO, $, $$, esc, note, day, weekCode, monthName, OWN, AGENT, SAID, GROUPS, mark, slip, recallData } from './ui.js';
import { recheck, recheckYou, group } from './recheck.js';
import * as live from './live.js';
import { codeAt, decide, monthNo } from './engine/rule.js';
import { OLD_END, REAL_END, STARRED, WIDER } from './engine/notices.js';
import { safetyReply } from './engine/reader.js';
import { howPage } from './how.js';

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
const toldLine = () => { const n = told(), mine = me && results().get('you').g !== 'never'; return mine ? `${n} people were told the old range: ${n - 1} in the saved run, and you` : `${n} people in the saved run were told the old range`; };
const RESTING = {
  you: 'You have used your live visits for today.', today: 'Today\'s live visits are used up.',
  total: 'The live visits set aside for now are used up.', error: 'We could not reach it just now.',
};
const recordedTag = (why) => `<p class="tag"><b class="rest">Recorded live visit, 29 December 2026</b> <span>${RESTING[why] ?? ''} This is a real answer from the live desk, kept as it came back, ids and all.</span></p>`;
/** For someone who really owns one. It never depends on the story. */
const ownLine = (o) => (o ? `<p class="small gap own"><b>${esc(o.text)}</b> <a href="${esc(o.url)}">Read the notice at cpsc.gov</a></p>` : '');
const resting = (why, then) => `<p class="tag"><b class="rest">The live desk is resting</b> <span>${RESTING[why] ?? RESTING.error} ${then}</span></p>`;

// ---------- start ----------
function start() {
  const n = byId.get(D.leads.contact); const m = SCORE;
  main.innerHTML = `<div class="start">
    <div class="lead"><h1>Who did we tell?</h1><p class="sub">Your AI agents share one memory. When a fact changes, fixing that memory does not reach the people they already answered.</p>
      <div class="act"><a class="btn" href="#ask">Ask the store about a dishwasher</a><a class="back" href="#change" id="skipask">Watch the saved run</a></div>
      <dl class="nums"><div><dt>${m.widened}</dt><dd>real US recalls were widened after the first notice, 2010 to 2026.</dd></div>
        <div><dt>0 missed</dt><dd>in two earlier tests with made-up customers. Contacted for nothing: 0 with one product, ${m.ours.contacted_for_nothing} of ${m.ours.chats} with rules from real notices. <a href="#how/measured">See both</a></dd></div></dl></div>
    <div class="story">${slip({ from: 'Phone call', when: `${day(n.day)}`, who: `The caller, ${n.name}`, asked: n.thread.replace('Phone note: caller has', 'Caller has'), reply: esc(n.reply).replace('is not in recall 16-003', '<mark>is not in recall 16-003</mark>') })}
      <section class="notice-in" aria-label="Recall notice"><span class="small">${day(D.change.day)}, <a href="${WIDER.url}">CPSC notice 18-013</a></span><b>The recall is expanded, to FD&nbsp;9501</b><p>Hers says FD 9406. Nobody has told her yet.</p></section></div>
  </div>`;
  $('#skipask').addEventListener('click', () => startOver());
}

// ---------- 1. ask ----------
function savedNotes() {
  const rows = [{ id: oldFact.id, kind: 'fact', text: D.texts[oldFact.id] ?? oldFact.text }];
  for (const p of people) for (const q of p.sources) if (q.kind === 'memory' && !rows.some((r) => r.id === q.id)) rows.push({ id: q.id, kind: q.kind, text: D.texts[q.id] });
  return rows;
}
const examples = () => [`My ${S.label.model} says ${weekCode(S.label.week)} on the label. Is it safe to use?`, 'Can I run my dishwasher overnight, or is it in the recall?', 'Can you take the old dishwasher away on delivery day?'];
function pickers(l, id) {
  const models = [...new Set(['SHX7ER', 'SHE9PT', 'SHE68E', 'SHE53T', 'DWHD64', 'SHE3AR', l.model])].map((m) => `<option${m === l.model ? ' selected' : ''}>${m}</option>`).join('');
  const weeks = Array.from({ length: MAX - MIN + 1 }, (_, i) => i + MIN).map((w) => `<option value="${w}"${w === l.week ? ' selected' : ''}>${weekCode(w)}</option>`).join('');
  return `<label for="${id}m">Model</label><select id="${id}m">${models}</select><label for="${id}w">Serial code</label><select id="${id}w">${weeks}</select>`;
}
const MACHINE = `<svg class="heater" viewBox="0 0 320 190" role="img" aria-label="A dishwasher with a label"><g fill="none" stroke="#15181a" stroke-width="3"><rect x="70" y="10" width="180" height="168" rx="6" fill="#fff"/><path d="M70 40h180M84 178v8M236 178v8"/><circle cx="90" cy="25" r="4"/><circle cx="106" cy="25" r="4"/><path d="M200 25h34M110 56h100"/></g><rect x="170" y="112" width="60" height="40" fill="#d9dddb" stroke="#15181a" stroke-width="2"/><path d="M178 124h44M178 133h44M178 142h26" stroke="#15181a" stroke-width="2.4"/></svg>`;
const ids = (rows) => `<table class="ids"><tbody>${rows.filter((r) => r[1]).map(([k, v]) => `<tr><th>${k}</th><td class="id">${esc(v)}</td></tr>`).join('')}</tbody></table>`;

function receipt(y) {
  const used = y.notes.filter((n) => n.applied), rest = y.notes.filter((n) => !n.applied);
  return `<h2>What it had to go on</h2><ul class="notes">${used.map((n) => `<li class="used"><span>Used</span><span>${note(n.text)}</span></li>`).join('') || '<li><span>Used</span><span>None</span></li>'}</ul>
  ${rest.length ? `<details><summary>${rest.length} more it got and did not use</summary><ul class="notes">${rest.map((n) => `<li><span>${n.s}</span><span>${note(n.text)}</span></li>`).join('')}</ul></details>` : ''}
  ${(y.live || y.recorded) && y.setAside ? `<p class="small gap">${y.setAside} more came from outside the store's own notes, such as what Meko picked up from earlier visitors. The agent left ${y.setAside === 1 ? 'it' : 'them'} out.</p>` : ''}
  ${y.live || y.recorded ? ids([['Meko conversation', y.conversation], ['Turn', y.message]]) : ''}`;
}
function answered(y) {
  const head = { safe_to_use: 'You were told it is not in the recall', stop_using: 'You were told to stop using it', cannot_tell: 'The store could not tell you yet' }[y.conclusion] ?? 'You have an answer';
  main.innerHTML = `<h1>${head}</h1>
    ${y.live ? '<p class="tag"><b>Live, answered now</b> <span>The agent searched Meko Cloud and saved this turn there.</span></p>' : y.recorded ? recordedTag(y.why) : resting(y.why, 'This answer uses the saved memory. The rule is the same, and it runs in your browser.')}
    <div class="two">${slip({ from: 'Store chat', when: `${day(y.day)}`, asked: y.said, reply: esc(y.reply) })}<section class="rcpt">${receipt(y)}</section></div>${ownLine(y.own)}
    <div class="go"><a class="btn" href="#change">October 2017. The recall grows.</a><button type="button" class="linkish" id="fresh">Ask something else</button></div>`;
  $('#fresh').addEventListener('click', () => { startOver(); render(); });
}
function askPage() {
  if (S.visit.you) return answered(S.visit.you);
  main.innerHTML = `<h1>Ask the store about your dishwasher</h1><p class="sub">It is June 2016. Say you bought this one from us, and you have heard about a recall. The recall is real. The store is not.</p><p class="small" id="open"></p>
  <form class="desk"><section class="plate" aria-label="Your dishwasher">${MACHINE}<div class="tagcard"><p class="small">The label inside the door. You can change it.</p><div class="picks">${pickers(S.label, 'l')}</div><p class="small" id="means"></p></div></section>
  <section class="talk"><div class="tries" role="group" aria-label="Examples">${['Give the label', 'Leave it out', 'Something else'].map((t, i) => `<button type="button" data-try="${i}"><b>${t}</b><span></span></button>`).join('')}</div>
    <label for="q">Your question</label><textarea id="q" maxlength="200" rows="3"></textarea>
    <p class="small"><span id="left"></span> characters left. The label and your question are saved in our Meko account. No other visitor can see them. Please leave out names and other personal details.</p>
    <button class="btn" id="send">Ask</button><p id="state" role="status" class="small"></p></section></form>`;
  const q = $('#q'), ask = $('#send'); let picked = 0;
  const size = () => { $('#left').textContent = 200 - q.value.length; ask.disabled = !q.value.trim(); };
  const paint = () => {
    const e = examples(); $$('[data-try]').forEach((b, i) => { $('span', b).textContent = e[i]; b.setAttribute('aria-pressed', String(i === picked)); });
    if (picked >= 0) q.value = e[picked];
    $('#means').textContent = `Going by the dates in the first notice, ${weekCode(S.label.week)} is ${monthName(S.label.week)}. Really own one? Go by the CPSC notice, not this demo.`; size();
  };
  for (const b of $$('[data-try]')) b.addEventListener('click', () => { picked = +b.dataset.try; paint(); });
  q.addEventListener('input', () => { picked = -1; $$('[data-try]').forEach((b) => b.setAttribute('aria-pressed', 'false')); size(); });
  $('#lm').addEventListener('change', (e) => { S.label.model = e.target.value; paint(); });
  $('#lw').addEventListener('change', (e) => { S.label.week = +e.target.value; paint(); });
  $('.desk').addEventListener('submit', async (e) => {
    e.preventDefault(); if (ask.disabled) return;
    ask.disabled = true; q.readOnly = true; ask.textContent = 'Asking'; $('#state').textContent = 'The agent is searching the shared memory.';
    const you = await live.askDesk(q.value, { model: S.label.model, code: codeAt(S.label.week) }, savedNotes());
    startOver(); keep({ you }); S.seen = 'you'; if (location.hash === '#ask') render();
  });
  paint();
  live.ready().then((r) => { const p = $('#open'); if (p) p.innerHTML = r.open ? 'The live desk is open. A real agent on Meko Cloud answers you.' : `<b>The live desk is resting.</b> ${RESTING[r.why] ?? RESTING.error} Your question is answered in your browser from the saved memory. <button type="button" class="linkish" id="rec">Or watch a recorded live visit</button>`; $('#rec')?.addEventListener('click', () => { startOver(); keep({ you: { ...live.recordedYou(), why: r.why } }); S.seen = 'you'; render(); }); });
}

// ---------- 2. the recall grows ----------
const MIN = monthNo('9101'), MAX = monthNo('9512'), N = MAX - MIN + 1;
const x = (w) => (w - MIN + 0.5) / N * 100;
const weekOf = (p) => Math.max(0, ...p.reading.units.filter((u) => u.code && STARRED.includes(u.model)).map((u) => monthNo(u.code)));
const tally = () => `<dl class="tally">${Object.entries(GROUPS).map(([g, [t]]) => `<div>${mark(g)}<dd><strong data-n="${g}">${count(g)}</strong></dd><dt>${t}</dt></div>`).join('')}</dl><p class="small sum"></p>`;

/** One line for each thing that happened. `more` opens the ids or the SQL behind it. */
const didLine = (text, more = '', state = 'yes') => `<li class="${state}"><i aria-hidden="true"></i><div><p>${text}</p>${more}</div></li>`;
const LINES = {
  receipt: (s) => didLine(`Your answer was read back from ${s.read_from === 'Meko' ? 'Meko' : 'Postgres, because Meko could not show the new turn yet'}.`, more('The ids', ids([['Conversation', s.conversation], ['Turn', s.message]]))),
  saved: (s) => didLine('The new range is saved in shared memory.', more('The memory', `<p>${note(s.text)}</p>${ids([['Memory id', s.id]])}`)),
  withdrawn: (s) => didLine('The old range is withdrawn, for your visit only. Other visitors keep theirs.', more('The note that says so', `<p>${note(s.text)}</p>${ids([['Memory id', s.id]])}`)),
  found: (s) => didLine(`The database found ${s.rows} answers that rested on the old range.${s.yours ? ' One is yours.' : ''}`, more('The SQL', `<p class="small">One query, run on ${esc(s.ran_on)}. It returned ${s.rows} rows.</p><pre tabindex="0">${esc(s.sql)}</pre>`)),
  checked: () => didLine(`Each answer was worked out again: ${count('contact')} to contact, ${count('ask')} to ask, ${count('leave')} to leave alone, ${count('person')} for a person to read.`),
};
const more = (t, html) => `<details><summary>${t}</summary>${html}</details>`;
const WAIT = [['receipt', 'Read your answer back from Meko'], ['saved', 'Save the new range in shared memory'], ['withdrawn', 'Withdraw the old range'], ['found', 'Find every answer that rested on it'], ['checked', 'Work each one out again']];

function liveLines(done) {
  const next = WAIT.findIndex(([k]) => !done[k]);
  return WAIT.map(([k, t], i) => (done[k] ? LINES[k](done[k]) : didLine(`${t}${i === next ? '<span class="dotdot"></span>' : ''}`, '', i === next ? 'now' : 'next'))).join('');
}
function hereLines(run) {
  const saved = run.to === REAL_END; const mine = me && results().get('you').g !== 'never';
  return [
    didLine(saved ? 'The new range, as the saved run stored it in shared memory.' : 'The new range, written here in your browser.', more('The memory', `<p>${note(run.new_memory.text)}</p>${ids([['Memory id', run.new_memory.id]])}`)),
    didLine('The old range is withdrawn.', more('The note that says so', `<p>${note(run.withdrawn.text)}</p>${ids([['Memory id', run.withdrawn.id]])}`)),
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
  main.innerHTML = `<h1>${run ? `${run.what_if ? 'Your what-if: the' : 'The'} recall now runs to FD ${run.to}` : 'October 2017. The recall grows.'}</h1><p class="sub">${run ? `${run.recorded ? 'It was approved in the recorded visit, and saved.' : run.live ? 'You approved it, and it is saved.' : 'You approved it.'} ${toldLine()}.` : `The real notice, ${OWN}, takes the expanded models to FD ${REAL_END}. Approve it, or move the end to try a what-if.`}</p>
  <section class="band" aria-label="Serial codes">
    <p class="small cap">Each mark is one customer with a model the notice expanded, at the FD code on their label. The other ${all.length - placed.length} gave no code, have an older code or another model, or asked about something else.</p>
    <div class="strip"><div class="dots${me ? ' with' : ''}" aria-hidden="true">${placed.map((q) => `<span data-dot="${q.p.id}"></span>`).join('')}</div>
      <div class="rng"><i style="left:0;width:${x(OLD_WEEK + 0.5)}%"></i><b class="lab" style="left:0">Before<span class="wide">: to FD ${OLD_END}</span></b></div>
      <div class="rng${run ? ' set' : ''}"><i style="left:0;width:${x(OLD_WEEK + 0.5)}%"></i><i class="add"></i><b class="lab" style="left:0">Now</b>
        <input type="range" min="${MIN}" max="${MAX}" step="1" value="${S.week}" aria-label="Last recalled serial code"${run ? ' disabled' : ''}><div class="grip"></div></div>
      <div class="axis" aria-hidden="true">${['9101', '9201', '9301', '9401', '9501'].map((c) => `<span style="left:${Math.max(3, x(monthNo(c)))}%">${c}</span>`).join('')}</div></div>
    <div class="ctl">${run ? '' : '<button type="button" data-d="-1" aria-label="One month less">&minus;</button><button type="button" data-d="1" aria-label="One month more">+</button>'}<output>To ${weekCode(S.week)}</output><p class="small" id="wi">${run ? '' : 'A preview in your browser. Nothing is saved until you approve it.'}</p></div>
  </section>
  ${tally()}<div id="work">${run ? worked(run) : `<div class="go"><button type="button" class="btn" id="approve"></button><a class="back" href="#${me ? 'ask' : 'start'}">${me ? 'Back to your answer' : 'Back to the start'}</a></div>`}</div>
  <p class="vh" role="status" id="say"></p>`;
  const input = $('input[type=range]'), dots = $('.dots');
  const paint = () => {
    const R = results(); const col = dots.clientWidth / N; const size = Math.min(20, Math.max(9, col - 1)); const pile = {};
    dots.style.setProperty('--dot', `${size}px`);
    for (const { p, w } of placed) {
      const k = (pile[w] = (pile[w] ?? 0) + 1);
      $(`[data-dot="${p.id}"]`).innerHTML = mark(R.get(p.id).g, `left:${x(w)}%;bottom:${4 + (k - 1) * (size + 2)}px`) + (p === me ? `<b class="me" style="left:${x(w)}%;bottom:${8 + k * (size + 2)}px">You</b>` : '');
    }
    $('.add').style.cssText = `left:${x(OLD_WEEK + 0.5)}%;width:${x(S.week + 0.5) - x(OLD_WEEK + 0.5)}%`; $('.grip').style.left = `${x(S.week + 0.5)}%`;
    input.value = S.week; input.setAttribute('aria-valuetext', weekCode(S.week)); $('output').textContent = `${S.week === SAVED_WEEK ? 'The real notice' : 'Your what-if'}: to ${weekCode(S.week)}`;
    for (const g of Object.keys(GROUPS)) $(`[data-n="${g}"]`).textContent = count(g);
    const mine = me && !placed.some((q) => q.p === me) ? `You are under "${GROUPS[R.get('you').g]?.[0] ?? 'Never told'}". ` : '';
    $('.sum').textContent = `${mine}${Object.keys(GROUPS).map(count).join(' + ')} = ${told()}. ${run ? '' : `${toldLine()}.`}`;
    if (run) return;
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
  const next = !me ? 'See who we told' : 'See what we told you';
  return `${run.recorded ? recordedTag() : run.live ? `<p class="tag"><b>Live, done just now</b> <span>Meko Cloud holds the new range. ${esc(run.sql.ran_on)} found the people.</span></p>` : hereNote(run)}
  <ol class="did">${run.live ? liveLines(stepsOf(run)) : hereLines(run)}</ol>
  <div class="go"><a class="btn" href="#told">${next}</a>${run.live ? '<span class="small">One change for each visit.</span>' : '<button type="button" class="linkish" id="undo">Try another end</button>'}</div>`;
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
  const wk = weekOf(p), us = p === me ? 'you' : p.first, model = p.reading.units[0]?.model;
  const said = { safe_to_use: 'it was not in the recall', stop_using: 'to stop using it' }[p.conclusion];
  if (g === 'contact') return [`We told ${us}.`, `On ${day(p.day)} our agent told ${us} ${said ?? 'something else'}, and the notice said the same. The recall now runs to ${weekCode(S.week)}${wk ? `, and ${p === me ? 'your' : 'the'} label says ${weekCode(wk)}` : ''}.`];
  if (g === 'ask') return ['We told you, but never learned enough.', `${model ? 'Your chat has no serial code' : 'Your chat is missing the model or the serial code'}, so the rule cannot place you. The store gave the range first and asked for your label last.`];
  if (g === 'person') return ['We told you. A person should read your chat.', r.why];
  if (g === 'leave') return [r.bucket === 'no_change' ? 'We told you, and it still holds.' : 'Your answer stands.', r.why];
  return ['You were never told the old range.', 'Your answer was not shown it, so there is nothing to correct.'];
}
function letter(p, r, g) {
  if (r?.draft) return `<div class="letter"><header>To ${p === me ? 'you' : esc(p.name)}, from Quaymont Home</header><p>${esc(r.draft)}</p></div>`;
  const why = g === 'person' ? 'A person reads the chat first. We do not count "could not check" as "no problem".'
    : r?.next === 'safe_to_use' ? 'What we told you is still right. A message would only worry you.'
      : r?.next === 'stop_using' ? 'We already told you to stop using it, and that still holds.' : 'Your answer did not rest on the old range.';
  return `<div class="letter none"><header>No message</header><p>${why}</p></div>`;
}
function toldPage() {
  if (needRun()) return;
  const p = hero(), { r, g } = results().get(p.id), { filed, you } = S.visit; const head = headFor(p, r, g); const isMe = p === me;
  const used = p.sources.find((s) => s.applied); const n = told();
  main.innerHTML = `<h1>${head[0]}</h1><p class="result">${mark(g)}<span>${esc(head[1])}</span></p>
  <div class="two"><section class="fix" aria-label="Message">${letter(p, r, g)}
      <div class="sign">${filed ? `<p><b>${r?.draft ? 'Approved' : 'Filed'}.</b> ${filed.live ? 'The notice is in Meko, with your line in it.' : 'The notice is on the next page.'} Nothing was sent.</p><a class="btn" href="#after">See the notice and ask another desk</a>`
    : `<button type="button" class="btn" id="file">${r?.draft ? 'Approve this message' : 'File the notice'}</button><p class="small" role="status" id="filing">${r?.draft ? 'Written by code from the dates and ranges. It waits for a person, and here that is you. Nothing is sent.' : 'The notice records who had been told, you too. Nothing is sent.'}</p>`}</div></section>
    <dl class="book"><div><dt>${isMe ? 'You' : esc(p.first)} asked</dt><dd><p class="small">${day(p.day)}, ${esc(AGENT[p.agent].toLowerCase())}</p><p class="said">${esc(p.thread)}</p></dd></div>
      <div><dt>We answered</dt><dd class="said">${esc(p.reply)}</dd></div>
      <div><dt>It rested on</dt><dd>${used ? note(used.text ?? D.texts[used.id]) : 'No note.'}</dd></div>
      ${r ? `<div><dt>Worked out again</dt><dd>${turnAgain(r, g)}</dd></div>` : ''}
      ${isMe ? '' : `<div><dt>The full record</dt><dd><a href="#person/${p.id}">Every step, with ids</a></dd></div>`}</dl></div>
  <section class="crowd"><h2>${isMe && r ? `You are one of ${n}` : `${n} people were told`}</h2><p class="sub">Not all of them need a message. Pick anyone to see how the old range reached them.</p>
    <div class="who"></div>${flow()}</section>`;
  drawFlow();
  $('#file')?.addEventListener('click', async (e) => {
    const b = e.currentTarget; b.disabled = true; b.textContent = 'Filing the notice';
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
    return `<section class="lot"><h3><span>${list.length}</span> ${t}</h3><p>${sub}</p><div class="marks" role="group" aria-label="${t}">${list.map((p) => `<button type="button" data-p="${p.id}" tabindex="-1" aria-label="${esc(p.name)}, ${t}"${p === me ? ' class="mine"' : ''}>${mark(g)}${p === me ? 'You' : ''}</button>`).join('')}</div></section>`;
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
    who.innerHTML = `<div><p class="path">${esc(p.name)}, ${day(p.day)}. ${GROUPS[g][0]}.</p><p>${route(p)}</p></div>${p === me ? '' : `<a class="btn plain" href="#person/${id}">Open ${esc(p.first)}'s page</a>`}`;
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
  const oldNotes = p.sources.filter((q) => oldIds.has(q.id)).sort((a, b) => b.applied - a.applied).map((q) => `<li${q.applied ? ' class="used"' : ''}><span>${q.applied ? 'Used' : q.shown ? 'Not used' : 'Held back'}</span><span>${note(D.texts[q.id])}</span></li>`).join('');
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
  const parts = md.split(/\n#{2,3} /).slice(1).map((b) => [b.slice(0, b.indexOf('\n')), b.slice(b.indexOf('\n') + 1).trim()]);
  const body = (k) => parts.find(([t]) => t === k)?.[1] ?? ''; const list = (b) => b.split('\n').filter((l) => l.startsWith('- ')).map((l) => l.slice(2));
  const rows = body('Who had been told').split('\n').filter((l) => /^\| [A-Z]/.test(l) && !l.startsWith('| Result')).map((l) => l.split('|').slice(1, 3).map((c) => c.trim()));
  const name = (l) => { const m = /^\**(.*?)\**, (.*?), (\d{4}-\d\d-\d\d)/.exec(l); return m[1] === 'You' ? `<li class="you"><b>You</b>, ${day(m[3])}. ${esc(l.slice(l.indexOf(').') + 2).trim())}</li>` : `<li>${esc(m[1])}, ${day(m[3])}</li>`; };
  const people = parts.filter(([t]) => /^(Contact|Ask|Leave|A person)/.test(t)).map(([t, b]) => {
    const names = list(b); const html = `<ul class="names">${names.map(name).join('')}</ul>`;
    return t.startsWith('Leave') && !names[0].startsWith('**You') ? `<details><summary>${esc(t)} (${names.length})</summary>${html}</details>` : `<h3>${esc(t)}</h3>${html}`;
  }).join('');
  const yours = body('The message you approved').replace(/^> /, ''); const total = rows.reduce((n, r) => n + +r[1], 0);
  return `<article class="paper"><h2>Correction notice for a shared fact</h2><p class="small gap">A real recall. A made-up store and customers. No message was sent.</p>
    <h3>What changed</h3>${list(body('What changed')).map((l) => `<p>${esc(l)}</p>`).join('')}
    <h3>Who had been told</h3><p>${esc(body('Who had been told').split('\n')[0])}</p><table><tbody>${rows.map(([a, b]) => `<tr><td>${esc(a)}</td><td>${b}</td></tr>`).join('')}<tr class="total"><td>Together</td><td>${total}</td></tr></tbody></table>
    ${people}${yours ? `<h3>The message you approved</h3><p>${esc(yours)}</p>` : ''}</article>`;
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
  const first = slip({ from: 'Store chat', when: `${day(y.day)}, before`, asked: y.said, reply: esc(y.reply) });
  if (!a) {
    if (!asks) return `<div class="pair">${first}<section class="turnto"><h2>Now ask another desk</h2><p>The returns desk has not seen your chat. It has only the shared memory.</p><button type="button" class="btn" id="second">Ask the returns desk the same thing</button><p class="small" role="status" id="busy"></p></section></div>`;
    const n = count('ask');
    return `<div class="pair">${first}<section class="turnto"><h2>Why could we not tell you?</h2><p>${n} of ${told()} people are under Ask, and you are one. The desks gave the range first and asked for the label last, so those chats ended without it. One habit would change that:</p>
      <blockquote>When a customer asks whether a dishwasher is safe, first ask for the model number and the serial code.</blockquote>
      <button type="button" class="btn" id="teach">Teach the desks to ask first</button><p class="small" role="status" id="busy">It changes nothing until you approve it. Then the returns desk gets your question again.</p></section></div>`;
  }
  const used = a.notes.find((n) => n.applied), needs = !!a.asked_first; const lines = [];
  if (lesson && !S.visit.next) lines.push(didLine(lesson.live ? 'Your lesson is saved in shared memory, for your visit.' : 'Your lesson, kept in this browser.', more('The lesson', `<p>${note(lesson.lesson.text)}</p>${ids([['Memory id', lesson.lesson.id]])}`)));
  if (needs) lines.push(didLine(`The returns desk ${a.live ? `found the lesson${a.lesson_from === 'Postgres' ? ' in Postgres, because the search in Meko did not bring it back' : ' in Meko'}` : 'read the lesson'} and asked before it answered.`));
  else if (used) lines.push(didLine(`The returns desk ${a.live ? 'searched Meko itself and ' : ''}answered from ${used.kind === 'fact' ? 'the new range' : 'one of the store\'s notes'}.`, more('The note it used', `<p>${note(used.text)}</p>${ids([['Memory id', a.live ? used.id : null], ['Conversation', a.conversation], ['Turn', a.message]])}`)));
  if (a.live && a.withdrawn_for_you.length) lines.push(didLine(`It left out ${a.withdrawn_for_you.length} note${a.withdrawn_for_you.length > 1 ? 's' : ''} that still gave recall 16-003 on its own.`, more('What it left out', `<ul>${a.withdrawn_for_you.map((n) => `<li>${note(n.text)}</li>`).join('')}</ul>`)));
  let end = '';
  if (needs && !late) end = `<form class="reply"><h3>Look at your label</h3><div class="picks">${pickers({ model: y.label.model, week: monthNo(y.label.code) }, 'a')}</div><button class="btn">Answer the desk</button></form>`;
  if (needs && late) {
    const rule = live.newRule(run.to), units = [{ model: late.model, code: codeAt(late.week) }];
    end = `<dl class="then"><dt>You</dt><dd>${esc(late.model)}, ${weekCode(late.week)}.</dd><dt>The store's AI agent</dt><dd>${esc(safetyReply(rule, units, decide(rule, units).perUnit))}</dd></dl><p class="small end">This last answer was worked out in your browser by the same rule. It is not saved.</p>`;
  }
  return `<div class="pair">${first}${slip({ from: AGENT.returns_desk, when: `${day(a.day)}, now`, asked: y.said, reply: esc(a.reply), tag: end, cls: 'now' })}</div>
    ${run.recorded ? recordedTag() : a.live ? '<p class="tag"><b>Live, answered now</b> <span>A second agent, in its own Meko conversation.</span></p>' : `<p class="tag"><b class="rest">${y.live ? 'The live desk did not finish this step' : 'The live desk is resting'}</b> <span>The same code answered in your browser, from ${run.live ? 'the range you saved' : 'the saved memory'}.</span></p>`}
    <ol class="did">${lines.join('')}</ol>`;
}
/** After the second desk, for a visitor whose own label was known: the people who are still unknown, one lesson, and the next customer. */
function lessonForAll() {
  const { you: y, again: a, lesson, next, run } = S.visit; if (!y || !a || (a.asked_first && !next)) return '';
  const rows = under('ask'); if (!rows.length) return '';
  const tag = run.recorded ? recordedTag() : next?.live ? '<p class="tag"><b>Live, answered now</b> <span>The desk searched Meko for your lesson. This chat is not saved, to spare turns.</span></p>' : next ? resting(y.why, 'The same code answered in your browser.') : '';
  return `<section class="crowd"><h2>${rows.length} people are still unknown</h2><p class="sub">Their chats ended without a model number or a serial code, so nobody can tell them anything today.</p>
    <ul class="plain-list">${rows.slice(0, 3).map(({ p }) => `<li>${esc(p.name)}, ${day(p.day)}: "${esc(p.thread)}"</li>`).join('')}</ul>
    ${next ? `${tag}<div class="pair">${slip({ from: 'Without the lesson', when: 'before', who: 'The next customer', asked: next.said, reply: esc(next.without_lesson) })}${slip({ from: AGENT.returns_desk, when: 'now', who: 'The next customer', asked: next.said, reply: esc(next.reply), cls: 'now' })}</div>
      <ol class="did">${didLine(lesson.live ? 'Your lesson is saved in shared memory, for your visit.' : 'Your lesson, kept in this browser.', more('The lesson', `<p>${note(lesson.lesson.text)}</p>${ids([['Memory id', lesson.lesson.id]])}`))}${lesson.replayed ? didLine(`Meko's self-learning ran a saved question again: "${esc(lesson.replayed.question)}"`, ids([['Test prompt', lesson.replayed.prompt]])) : ''}${next.live ? didLine(`The next desk found the lesson in ${next.lesson_from === 'Meko' ? 'Meko' : 'Postgres, because the search in Meko did not bring it back'}.`) : ''}</ol>`
      : `<p class="gap">One lesson would change that: when a customer asks whether a dishwasher is safe, first ask for the model number and the serial code.</p><p class="gap"><button type="button" class="btn" id="teachall">Approve the lesson, then see the next customer</button></p><p class="small" role="status" id="busy2"></p>`}</section>`;
}
async function teachAll(b) {
  const { you: y, run } = S.visit; b.disabled = true; $('#busy2').textContent = 'Saving the lesson, then a new customer writes in.';
  if (run.recorded) { keep({ lesson: live.RECORDED.teach, next: live.RECORDED.next }); return render(false); }
  const got = run.live ? await live.teachLive(y) : null; const next = got ? await live.nextLive(y) : null; if (S.visit.you !== y) return;
  const lesson = got ?? live.teachHere(under('ask').map(({ p }) => ({ units: p.v.second_reading?.units ?? [] })), told());
  keep({ lesson, next: next ?? live.nextHere(run.new_memory.text) }); if (location.hash === '#after') render(false);
}
function leftSearch() {
  const { run, again: a } = S.visit; const HOW = { fact: 'The shared note', derived: 'The quick sheet', document: 'The notice document' };
  if (run.live) {
    return `<h2>What the desks no longer use</h2><p class="gap">${run.no_longer_seen.length} notes in the table of links give recall 16-003 on its own or were written from a note that does. For your visit no desk answers from them. The record of who was told stays.</p>
    ${a?.live && a.withdrawn_for_you.length ? `<ul class="gone">${a.withdrawn_for_you.map((n) => `<li><b>${/^(Section|#)/.test(n.text) ? HOW.document : HOW.fact}</b><br><del>${note(n.text)}</del></li>`).join('')}</ul>` : ''}`;
  }
  const gone = D.replaced.retired.map((id) => D.memories.find((m) => m.id === id));
  const label = (m) => (m.kind !== 'note' ? HOW[m.kind] : m.agent === 'recall_clerk' ? 'A note Meko wrote by itself from our change request' : 'The note retyped by hand');
  return `<h2>What left search in the saved run</h2><ul class="gone">${gone.map((m) => `<li><b>${label(m)}</b><br><del>${note(m.text)}</del></li>`).join('')}</ul>
  <p class="small gap">We searched again for the recall after removing them. ${D.replaced.stillFound.length ? `${D.replaced.stillFound.length} still came back.` : 'None of them came back.'}</p>`;
}
function after() {
  if (needRun()) return;
  const { you: y, again: a, filed } = S.visit;
  const head = !y ? 'The next customer hears the new answer' : !a ? 'Does the next desk know?' : a.asked_first ? 'Now the desk asks first' : a.conclusion !== y.conclusion ? 'The next desk gives the new answer' : a.conclusion === 'not_applicable' ? 'The next desk says the same' : 'The next desk works from the new range';
  main.innerHTML = `<h1>${head}</h1><p class="sub">${!y ? 'The old range left search. The record of who was told stays.' : a ? 'Same question, another agent, and the shared memory as you left it.' : 'Your change is in. One agent told you the old answer, and three others share its memory.'}</p>
  <div id="desk2">${y ? secondDesk() : savedDesks()}</div>${lessonForAll()}
  <div class="two filed"><div>${filed ? `${paper(filed.notice)}<p class="no-print gap"><button class="btn plain" type="button" id="print">Print this notice</button></p>` : `<section class="paper"><h2>Correction notice for a shared fact</h2><p class="gap">Not filed yet. ${me ? 'Your line waits' : 'It waits'} for an approval on the page before.</p><p class="gap"><a class="btn plain" href="#told">Go back and approve</a></p></section>`}</div>
  <section class="no-print">${filed?.live ? `<h2>Filed in Meko</h2><p class="gap">This is the notice as Meko gave it back${filed.same ? ', the same as what we sent, letter for letter' : ''}. You are in it.</p>${ids([['Artifact', filed.artifact]])}<div class="space"></div>` : filed ? `<h2>${y ? 'Written in your browser' : S.week === SAVED_WEEK ? 'The saved run\'s notice' : 'Written in your browser'}</h2><p class="gap">${y ? 'You are in it. The live desk files this in Meko. This time it was written here, by the same function.' : S.week === SAVED_WEEK ? 'This one was filed in Meko during the saved run. A script stood in for the shift lead.' : 'The saved run filed one like it in Meko, for the real notice.'}</p><div class="space"></div>` : ''}${leftSearch()}</section></div>
  <div class="go"><a class="btn${y && !a ? ' plain' : ''}" href="#how">See how it works</a><button type="button" class="linkish" id="over">Start again</button></div>`;
  $('#print')?.addEventListener('click', () => print()); $('#over').addEventListener('click', () => { startOver(); location.hash = 'start'; });
  $('#second')?.addEventListener('click', (e) => askSecond(e.currentTarget, 'The returns desk is searching the shared memory.'));
  $('#teachall')?.addEventListener('click', (e) => teachAll(e.currentTarget));
  $('#teach')?.addEventListener('click', async (e) => {
    const b = e.currentTarget; b.disabled = true; $('#busy').textContent = 'Saving the lesson in shared memory.';
    const got = S.visit.run.live ? await live.teachLive(y) : null; if (S.visit.you !== y) return;
    const rows = under('ask').map(({ p }) => ({ units: p.v.second_reading?.units ?? [] }));
    keep({ lesson: got ?? live.teachHere(rows, told()) }); await askSecond(b, 'The lesson is shared. The returns desk is reading your question.');
  });
  $('.reply')?.addEventListener('submit', (e) => { e.preventDefault(); keep({ late: { model: $('#am').value, week: +$('#aw').value } }); render(false); toView('.then'); });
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
const PAGES = { start: [start, 'Who Did We Tell?'], ask: [askPage, 'Ask'], change: [change, 'The recall grows'], told: [toldPage, 'We told you'], person: [(id) => personPage(id), 'One person'], after: [after, 'After'], how: [(id) => howPage(main, id), 'How it works'] };
const MOVED = { people: 'told', learning: 'how/learning', measured: 'how/measured', meko: 'how/meko', real: 'how/real' };
let repaint = null, first = true;
function stamp(page) {
  const y = S.visit.you, made = `The recall is real (${OWN}). The store, the customers and their words are made up. Nothing is sent.`;
  if (page === 'start' || page === 'how') return `<b>Real recall, made-up store</b><span>${made}</span>`;
  if (page === 'ask' && !y) return `<b>Ask</b><span>${made}</span>`;
  if (y?.recorded) return `<b>Recorded live visit, 29 December 2026</b><span>${made}</span>`;
  if (page === 'ask' && y.live) return `<b>Live</b><span>${made}</span>`;
  if (y?.live && S.visit.run?.live !== false) return `<b>You are live${page === 'person' ? ', this person is not' : ''}</b><span>The other customers come from a run saved on Meko Cloud on 29 December 2026. ${made}</span>`;
  return `<b>Saved run${y ? ', plus you' : ''}</b><span>Recorded 29 December 2026 on Meko Cloud. ${made}</span>`;
}
function render(top = true) {
  let [page, id] = location.hash.slice(1).split('/'); if (page === 'main') return;
  if (MOVED[page]) return location.replace(`#${MOVED[page]}`);
  if (!PAGES[page]) page = 'start';
  repaint = null; const at = location.hash; PAGES[page][0](id); if (location.hash !== at) return; // the page sent the visitor elsewhere
  const now = page === 'person' ? 'told' : page;
  $('#steps').innerHTML = page === 'start' ? '' : `<ol>${STEPS.map(([k, t], i) => `<li><a href="#${k}"${k === now ? ' aria-current="step"' : ''}>${i + 1} <span>${k === 'told' && !me ? 'Who we told' : t}</span></a></li>`).join('')}</ol>`;
  $('.howlink').toggleAttribute('aria-current', page === 'how'); $('.stamp').innerHTML = stamp(page);
  document.title = page === 'start' ? PAGES.start[1] : `${PAGES[page][1]} | Who Did We Tell?`;
  if (!first) { if (top && !(page === 'how' && id)) scrollTo(0, 0); const h = $('h1', main); h.tabIndex = -1; h.style.outline = 'none'; h.focus({ preventScroll: true }); }
  first = false;
}
const { headline, measured } = await recallData(); const SCORE = { widened: headline.widened, ours: measured.ours };
keep({}); if (me) S.seen = 'you';
addEventListener('hashchange', () => render());
addEventListener('resize', () => repaint?.());
$('#skip').addEventListener('click', (e) => { e.preventDefault(); main.focus(); });
render();
