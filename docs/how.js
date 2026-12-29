// "How it works": everything behind the story on one page. Every number is read from the data files, not typed here, except the older test (its files are in evidence/).
import { D, REPO, $, $$, esc, note, day, code, MONTHS, OWN, recallData } from './ui.js';

const PARTS = [['measured', 'How well it works'], ['learning', 'What the desks learn'], ['real', 'The real recall, and others'], ['meko', 'Meko'], ['database', 'YugabyteDB']];

export async function howPage(main, part) {
  main.innerHTML = `<h1>How it works</h1>
  <ol class="how4"><li><b>Every answer leaves a receipt.</b> Which notes the agent got, and which one it used.</li><li><b>One query follows a changed fact</b> to its copies, and to everyone who heard it.</li><li><b>A rule in code works each answer out again.</b> No model decides who is in the recall.</li><li><b>A person approves</b> the change, the messages and the lesson.</li></ol>
  <nav class="jump" aria-label="On this page">${PARTS.map(([k, t]) => `<a href="#how/${k}">${t}</a>`).join('')}</nav>
  ${PARTS.map(([k]) => `<section class="part" id="how-${k}"></section>`).join('')}
  <div class="go"><a class="btn" href="#start">Back to the start</a></div>`;
  const R = await recallData(); if (!$('#how-measured')) return;
  measured($('#how-measured'), R.measured); learning($('#how-learning')); real($('#how-real'), R); meko($('#how-meko')); database($('#how-database'));
  if (part) { const at = () => $(`#how-${part}`)?.scrollIntoView(); at(); document.fonts?.ready.then(at); }
}
const num = (n) => n.toLocaleString('en-US');
function table(first, heads, rows) {
  return `<div class="score"><table class="stacked"><thead><tr><th>${first}</th>${heads.map((h) => `<th>${h}</th>`).join('')}</tr></thead>
    <tbody>${rows.map((r, i) => `<tr${i === rows.length - 1 ? ' class="us"' : ''}><th scope="row">${esc(r[0])}</th>${r.slice(1).map((c, j) => `<td${c === '' ? '' : ` data-l="${heads[j]}"`}>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}
function measured(box, { ours, reread }) {
  const row = (name, m) => [name, `${m.missed} of ${m.needed_contact_or_question}`, m.contacted_for_nothing, m.wrong_kind, m.to_a_person, `${m.right} of ${m.chats}`];
  const k = D.against_key;
  box.innerHTML = `<h2>The saved run, against answers fixed before it</h2>
  <p>${k.customers} made-up customers and the real recall. ${k.right} of ${k.customers} ended where the answer key said. ${k.wrong.length ? `${k.wrong.filter((w) => w.got === 'needs_person').length} of the other ${k.wrong.length} were handed to a person.` : ''} One run. We wrote the customers and the app.</p>
  <h3 class="later">Rules from real notices, made-up customers</h3>
  <p>14 real cases from 13 recall notices, six made-up chats each. ${ours.needed_contact_or_question} of the ${ours.chats} need a message or a question. Both ways use Llama 3.3 70B.</p>
  ${table('Way of finding people', ['Needed to hear, left alone', 'Contacted for nothing', 'Wrong kind of message', 'Handed to a person', 'Right'], [row('The large model reads every chat again with both notices', reread), row('Who Did We Tell? Read twice, then a rule in code', ours)])}
  <ul class="plain-list"><li>Our way costs more: ${ours.calls} model calls and ${num(ours.tokens)} tokens, against ${reread.calls} and ${num(reread.tokens)}. It reads each chat twice.</li>
    <li>Our two needless questions come from one kind of sentence, "a friend rides one, mine is another". We left it, because fixing the reader after seeing the result would be fitting it to the test.</li>
    <li>One run, one prompt for the large model, not tuned. Claude wrote the chats, the reader and the prompt.</li></ul>
  <h3 class="later">An earlier test: one made-up product, a small model</h3>
  <p>Two sets of 73 made-up customers. In each set, 32 people should hear from the store.</p>
  ${table('Way of finding people', ['Should hear, not reached', 'Contacted for nothing', 'Handed to a person'], [
    ['Search the chats for "heater", "recall" or the model number', '0 of 64', '68', ''], ['Search for the model number and "recall"', '0 of 64', '50', ''],
    ['Everyone whose answer was shown the old fact', '0 of 64', '74', ''], ['The same small model reads every chat again with both notices', '13 of 64', '43', ''], ['Who Did We Tell?', '0 of 64', '0', '9']])}
  <ul class="plain-list"><li>Of the 64, the app found 57 directly. The other 7 are among the 9 it handed to a person.</li><li>24 of the 57 need a question, not a warning. A word search misses nobody here, but it cannot tell those apart.</li>
    <li>The right answers were written and hashed before any run. A first set was used to fix the app and is not counted.</li></ul>
  <h3 class="later">Limits</h3><ul class="plain-list"><li>We wrote both the customers and the app. Real chats will be messier. English only.</li><li>The notices were turned into rules by hand.</li><li>A retyped copy is found only if it gives the same model and range in words the parser knows.</li><li>Customers told outside these conversations cannot be found.</li></ul>
  <p class="gap"><a href="${REPO}/tree/main/evidence">Test sets and raw results</a>, with the first bad run included.</p>`;
}
function learning(box) {
  const s = D.heater.second, l = s.lesson, t = D.heater.lesson_test, flagged = D.heater.learning.flagged_and_in_ask; const eg = s.people.find((p) => p.session === 'u010'); const by = { returns_desk: 'returns desk', parts_repair: 'parts and repair desk' };
  const bar = (n) => `<div><i style="width:${n / t.customers * 100}%"></i><b>${n}</b></div>`;
  box.innerHTML = `<h2>Next time, the desks ask first</h2><p>From an earlier test with a made-up heater, kept as it was measured. Under Ask are the chats that ended without a label. The app counts what was missing and proposes one habit.</p>
  <ol class="loop"><li><h3>${l.ask} of ${l.of} could not be checked</h3><p>${l.missing['build week']} chats had no build week, ${l.missing.model} had no model.</p><p class="said">"${esc(flagged.at(-1))}"</p><p class="small">${flagged.length} of these questions were also on Meko's own list of searches that lacked context.</p></li>
  <li><h3>A person shares one lesson</h3><p class="said">When a customer asks whether a heater is safe, first ask for: ${l.askFor.join(', ')}.</p><p class="small">It changes nothing until it is approved. Then every desk reads it from Meko's shared memory.</p></li>
  <li><h3>The next desk asks</h3><p class="small">${esc(eg.name)}, ${day(eg.day)}</p><dl class="mini">${eg.turns.map((q) => `<dt>${esc(eg.name.split(' ')[0])}</dt><dd>${esc(q.said)}</dd><dt>Agent</dt><dd>${esc(q.reply)}</dd>`).join('')}</dl></li></ol>
  <h3 class="later">The recall moves again. Who is left under Ask?</h3><p>The same ${t.customers} new customers, with and without the lesson.</p>
  <div class="bars"><p>Not shared</p>${bar(t.not_shared.ask)}<p>Shared</p>${bar(t.shared.ask)}</div>
  <p class="small">${s.left_something_out} of the ${t.customers} left something out. We decided before the run that ${s.wrote_back} of them would write back, so the size of the drop rests on that. The desks also asked ${s.asked_first_for_nothing} people for a week they had already given, and all ${s.asked_first_for_nothing} went to a person.</p>
  <h3 class="later">The old range tried to come back</h3><p>A shared note says it was withdrawn, why, and what replaced it. Two agents ran into that note.</p>
  <div class="back2"><ul>${D.refusals.map((f) => `<li><p><b>${f.what === 'memory' ? 'Retyped' : 'Uploaded again'}</b> by the ${by[f.agent]}, ${day(f.day)}</p><p class="tried">${note(f.text.replace(/^# [^\n]*\n/, ''))}</p><p><b class="warn">Not saved.</b> The agent was pointed to the new note.</p></li>`).join('')}</ul></div>`;
}
/** Real US recalls. Every number is counted from the file, and only the notices that state a number are added up. */
function real(box, R, all = false) {
  const short = (d) => `${+d.slice(8)} ${MONTHS[+d.slice(5, 7) - 1].slice(0, 3)} ${d.slice(0, 4)}`; const to = R.covers.to;
  const stated = R.recalls.filter((r) => r.units_basis === 'stated'); const sum = stated.reduce((n, r) => n + r.units_added, 0);
  const list = all ? [...R.recalls].sort((a, b) => b.date.localeCompare(a.date)) : [...stated].sort((a, b) => b.units_added - a.units_added).slice(0, 5);
  const row = (r, i) => `<tr><th scope="row"><button type="button" aria-expanded="false" aria-controls="g${i}"><span class="small">${short(r.date)}</span><span>${esc(r.title)}</span></button></th><td>${r.units_basis === 'stated' ? num(r.units_added) : '<span class="small">not stated</span>'}</td></tr>
    <tr id="g${i}" class="more" hidden><td colspan="2"><dl><dt>Before</dt><dd>${esc(r.before)}</dd><dt>After</dt><dd>${esc(r.after)}</dd></dl><p><a href="${esc(r.earlier.url)}">Earlier notice</a>, <a href="${esc(r.url)}">wider notice</a> at cpsc.gov</p></td></tr>`;
  box.innerHTML = `<h2>The recall in this demo is real</h2><p>In October 2015 the CPSC announced recall 16-003, for about 149,000 dishwashers. In October 2017 notice 18-013 expanded it by about 408,000: the serial codes of some models already in it now ran to FD 9501, and more models were added. In between, "yours is not in it" was what the notice said. Read it: ${OWN}. The store, its customers and their words are made up.</p><h3 class="later">Other recalls grew too</h3><p>Of ${num(R.covers.recalls)} US recall notices from ${R.covers.from.slice(0, 4)} to ${+to.slice(8)} ${MONTHS[+to.slice(5, 7) - 1]} ${to.slice(0, 4)}, <b>${R.recalls.length} widened an earlier recall</b>. ${stated.length} of them say how many units they added, <b>about ${(sum / 1e6).toFixed(1)} million</b> together. The other ${R.recalls.length - stated.length} are not in that number.</p>
  <table class="grown"><thead><tr><th>Notice</th><th>Units added</th></tr></thead><tbody>${list.map(row).join('')}</tbody></table>
  <p class="small gap">${all ? 'Newest first.' : 'The five largest.'} <button type="button" class="linkish" data-all>${all ? 'Show the five largest' : `Show all ${R.recalls.length}`}</button> <a href="${REPO}#recalls-really-do-grow">How we counted</a>. Before and after are in our words. The CPSC has not checked this list.</p>`;
  for (const b of $$('.grown button', box)) b.addEventListener('click', () => { const more = $(`#${b.getAttribute('aria-controls')}`); more.hidden = !more.hidden; b.setAttribute('aria-expanded', String(!more.hidden)); });
  $('[data-all]', box).addEventListener('click', () => { real(box, R, !all); $('[data-all]', box).focus(); });
}
function meko(box) {
  const arrow = '<div class="arr" aria-hidden="true"><svg viewBox="0 0 52 20"><path d="M2 10h46M40 3l8 7-8 7M10 3l-8 7 8 7" fill="none" stroke="#15181a" stroke-width="2"/></svg></div>';
  const back = D.restart.restored;
  const rows = [
    ['Your question, live', 'One conversation, one search, one saved turn with its receipt. Other visitors\' words are left out of your answer.', 'live'],
    ['Your change, live', 'Your answer is read back from Meko. The new range is saved as a memory, with a note that the old one is withdrawn. Both count for your visit only.', 'change'],
    ['Another desk, live', 'The returns agent runs its own search and has to find the new range by itself.', 'again'],
    ['Your lesson, live', 'Some customers are still unknown. You can share what to ask first, and the next desk reads it before it answers.', 'teach'],
    ['Self-learning, live', 'Once your lesson is in, Meko runs one saved question again with selflearning_verify.', 'verify'],
    ['Your notice, live', 'Filed as an artifact with your line in it, then read back.', 'file'],
    ['Conversations', 'One per customer. Each turn carries its receipt: the notes it got, the one it used, what it said.', 'answer'],
    ['Context search', 'Every answer starts here. A failed search is recorded as failed, not as empty.', 'search'],
    ['Shared memory', 'In the saved run a person promotes the recall fact, and later its replacement, to all agents.', 'promote'],
    ['Knowledge base', 'Recall notices, care rules, returns policy. The outdated notice leaves with the old fact.', 'document'],
    ['Traces', 'Meko\'s own log of each search sits beside our receipt on each saved person\'s page.', 'trace'],
    ['Resume', `We stopped the saved run on purpose after 10 checks. ${back} came back from Meko, ${10 - back} were checked again, nothing was stored twice.`, 'resume'],
    ['Token usage', `${D.token_records} model calls in the saved run are logged on the turn they were for.`, 'tokens'],
    ['Withdrawn facts', 'A shared note stops any agent from saving the old range again.', 'withdrawn'],
    ['Learnings', 'What to ask first starts as a proposal. A person shares it. The app also reads Meko\'s own list.', 'lesson'],
  ];
  box.innerHTML = `<h2>How it uses Meko</h2><p>Meko holds what the agents know and what they said. A small table of links finds who heard it.</p>
  <div class="map"><div class="stack"><div class="box"><b>Four support agents</b><ul><li>Store chat</li><li>Phone notes</li><li>Returns desk</li><li>Parts and repair</li></ul></div><div class="box"><b>One person</b><p class="small">Approves the changed fact, each message, the lesson and the replacement.</p></div></div>${arrow}
    <div class="box"><h3>Meko Cloud, one datapack</h3><ul><li><b>Conversations</b><br>every answer, with its receipt</li><li><b>Memory and shared memory</b><br>the recall fact, the quick sheet, the lesson</li><li><b>Knowledge base</b><br>recall notices and store rules</li><li><b>Traces</b><br>Meko's own log of each search</li><li><b>Artifacts</b><br>quick sheet and filed notice</li></ul></div>${arrow}
    <div class="stack"><div class="box dark"><h3>Fixed rule, in code</h3><p>Works each answer out again without the old range, then with the new one.</p><p class="gap">A model reads whether the customer asks about safety. It never decides who is in the recall. Saved run: Qwen3-4B. Live desk: Llama 3.3 70B on Workers AI.</p></div><div class="box"><h3>Table of links</h3><p>Which answer rested on which note. Live desk: YugabyteDB AMP, serverless Postgres. Saved run: embedded Postgres.</p></div></div></div>
  <p class="small gap">The live desk uses a datapack of its own, with the store as it was before the recall grew.</p>
  <table class="uses stacked"><thead><tr><th>Meko</th><th>What the app does with it</th><th>Code</th></tr></thead><tbody>${rows.map(([a, b, k]) => `<tr><th scope="row">${a}</th><td>${b}</td><td>${code(k, D.code[k].replace('src/', '').replace('#L', ', line '))}</td></tr>`).join('')}</tbody></table>`;
}
function database(box) {
  box.innerHTML = `<h2>Where YugabyteDB does the work</h2>
  <p>When you approve a change, one query starts at the old fact, walks to every note written from it, and returns every answer that was shown one of them. The rule then runs on those rows.</p>
  <div class="cols"><div><ul class="plain-list"><li><b>Live desk:</b> YugabyteDB AMP, serverless Postgres. It holds the links, your answer and your change.</li><li><b>Visitors apart:</b> ${code('apart', 'row level security')} shows you the shared rows and your own. Nothing else.</li><li><b>Distributed YugabyteDB:</b> tested in CI only. <a href="${REPO}/actions/workflows/yugabytedb.yml">GitHub Actions</a> starts a server and runs the tables, the query, and a stop and resume on it. The live desk does not run on it.</li><li><b>Saved run:</b> embedded Postgres (PGlite), with ${code('lineage', 'the same idea')} in its query.</li></ul></div>
  <div><p><b>The live desk's query</b>, ${code('told', 'in the code')}</p><pre tabindex="0">${esc(D.told_sql.trim())}</pre></div></div>`;
}
