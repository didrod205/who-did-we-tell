// "How it works": everything behind the story on one page. Every number is read from the data files, not typed here.
import { D, REPO, $, $$, esc, code, MONTHS, recallData } from './ui.js';

const PARTS = [['meko', 'How it uses Meko'], ['database', 'Where YugabyteDB does the work'], ['run', 'What happened in this run'], ['rules', '14 real recalls as rules'], ['own', 'Your own chats'], ['real', 'Recalls really do grow'], ['limits', 'Limits']];
/** One line under each closed part. The numbers come from the files. */
const gist = (R, sets) => { const k = D.against_key, { ours, reread } = R.measured, m = sets.find((x) => x.name === 'Written by another model, first run'); return {
  meko: 'Answers, notes, notices, lessons and logs in one datapack. Each use, with its code.',
  database: 'One recursive query finds everyone who was told the old fact.',
  run: `${k.right} of ${k.customers} made-up customers ended where they should. The ${k.wrong.length} that did not are here.`,
  rules: `${ours.right} of ${ours.chats} chats right. A large model reading every chat again got ${reread.right}.`,
  own: `${m.right} of ${m.chats} rough chats by another model right on the first run. Of the ${m.should_hear} who should hear, ${m.missed ? m.missed : 'none'} ${m.missed === 1 ? 'was' : 'were'} left alone.`,
  real: `${R.recalls.length} US recalls widened an earlier one.`,
  limits: 'What it cannot do, and what we made up.' }; };

export async function howPage(main, part) {
  main.innerHTML = `<h1>How it works</h1><p class="sub"><a href="https://youtu.be/ZxDuLdOy59M">Watch the video</a>, just under 3 minutes, with an AI voice.</p>
  <ol class="how4"><li><b>Every answer leaves a receipt.</b> Which notes the agent got, and which one it used.</li><li><b>One query follows a changed fact</b> to its copies, and to everyone who heard it.</li><li><b>A rule in code works each answer out again.</b> No model decides who is in the recall.</li><li><b>A person approves</b> the change, the messages and the lesson.</li></ol>
  <div class="parts">${PARTS.map(([k, t]) => `<details class="part" id="how-${k}"><summary><h2>${t}</h2><span></span></summary><div class="in"></div></details>`).join('')}</div>
  <div class="go"><a class="btn" href="#start">Back to the start</a></div>`;
  const R = await recallData(); if (!$('#how-run')) return;
  const sets = await ownData(); if (!$('#how-run')) return; const g = gist(R, sets); const at = (k) => { $(`#how-${k} > summary span`).textContent = g[k]; return $(`#how-${k} > .in`); };
  real(at('real'), R); run(at('run')); rules(at('rules'), R); own(at('own'), sets); meko(at('meko')); shared(); database(at('database')); limits(at('limits'));
  const to = { measured: 'run', learning: 'run' }[part] ?? part;
  if (to) { const box = $(`#how-${to}`), go = () => box?.scrollIntoView(); box?.closest('details').setAttribute('open', ''); go(); document.fonts?.ready.then(go); }
}
let ownFile = null; const ownData = () => (ownFile ??= fetch(`own_measure.json${new URL(import.meta.url).search}`).then((r) => r.json()));
const num = (n) => n.toLocaleString('en-US');
/** What was real in a measurement and what was made up. Said above every table. */
const both = (yes, no) => `<dl class="both"><dt>Real</dt><dd>${yes}</dd><dt>Made up</dt><dd>${no}</dd></dl>`;
function table(first, heads, rows) {
  return `<div class="score"><table class="stacked"><thead><tr><th>${first}</th>${heads.map((h) => `<th>${h}</th>`).join('')}</tr></thead>
    <tbody>${rows.map((r, i) => `<tr${i === rows.length - 1 ? ' class="us"' : ''}><th scope="row">${esc(r[0])}</th>${r.slice(1).map((c, j) => `<td${c === '' ? '' : ` data-l="${heads[j]}"`}>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}
/** The run the page tells, mistakes first. The four are read from the file. What became of each is in our words. */
const WENT = {
  t065: ['A person reads it', 'The model took this for a returns question, and its reply said "affected" because of the purchase date. No notice says that.'],
  t067: ['A person reads it', 'One of the two is newly in the recall, so this customer needs a message. It waits for that person.'],
  t032: ['A person reads it', 'It was never about a recall. A person reads it for nothing.'],
  t052: ['One question', 'The code, FD 9502, was already in the chat. The model\'s reading left it out, so the app asks for it again.'],
};
function run(box) {
  const k = D.against_key, n = D.next, l = D.learning; const c = {}; for (const v of D.verdicts) c[v.bucket] = (c[v.bucket] ?? 0) + 1;
  const who = (w) => D.people.find((p) => p.id === `${w.session}-1`);
  box.innerHTML = `${both('The recall, its models, codes and dates. The Meko Cloud calls and the answers of the model.', `The store, the ${k.customers} customers and what they wrote. We wrote the right result for each one down before the run.`)}
  <p class="big"><b>${k.right} of ${k.customers}</b> ended where they should.</p><p>${D.verdicts.length} had been shown the old range: ${c.contact} to contact, ${c.ask} to ask one question, ${c.no_change + c.not_dependent} to leave alone, ${c.needs_person} for a person to read. The other ${k.customers - D.verdicts.length} never saw it.</p>
  <h3 class="later">The ${k.wrong.length} that went wrong</h3>
  <table class="wrong stacked"><thead><tr><th>What they wrote</th><th>What the app did</th><th>What that means</th></tr></thead><tbody>${k.wrong.map((w) => { const p = who(w), [did, why] = WENT[w.session]; return `<tr><td>"${esc(p.thread)}"<br><span class="small">${esc(p.name)}, <a href="#person/${p.id}">the full record</a></span></td><td><b>${did}</b></td><td>${why}</td></tr>`; }).join('')}</tbody></table>
  <h3 class="later">After the lesson</h3><p>${n.customers} more made-up customers wrote in. ${n.left_something_out} left out the model or the code, and the desks asked all ${n.asked_first} for it before answering. ${n.wrote_back} wrote back, which we had decided before the run. All ${n.right} ended where they should.</p>
  <p>Meko's own list of searches that lacked context held ${l.flagged_by_meko}. ${l.flagged_and_in_ask.length} of them were questions from the people under Ask. After the lesson the app ran ${l.replayed_after_sharing} of those again with selflearning_verify.</p>
  <p class="small gap">One run, a small model (Qwen3-4B), English only. <a href="${REPO}/blob/main/data/saved_run.json">The whole run</a>. Earlier tests, with a made-up heater, are in <a href="${REPO}/tree/main/evidence">evidence</a>.</p>`;
}
function rules(box, { measured: { ours, reread } }) {
  const row = (name, m) => [name, `${m.missed} of ${m.needed_contact_or_question}`, m.contacted_for_nothing, m.wrong_kind, m.to_a_person, `${m.right} of ${m.chats}`];
  box.innerHTML = `${both('14 cases from 13 notices, what each covered before and after. We turned them into rules by hand.', `${ours.chats} chats, six for each case, ${ours.needed_contact_or_question} of which need a message or a question.`)}
  <p>Both ways use the same large model, Llama 3.3 70B.</p>
  ${table('Way of finding people', ['Needed to hear, left alone', 'Contacted for nothing', 'Wrong kind of message', 'Handed to a person', 'Right'], [row('The model reads every chat again with both notices', reread), row('Who Did We Tell? Read twice, then a rule in code', ours)])}
  <ul class="plain-list"><li>Our way costs more: ${ours.calls} model calls and ${num(ours.tokens)} tokens, against ${reread.calls} and ${num(reread.tokens)}.</li>
    <li>Our ${ours.contacted_for_nothing} needless questions come from one kind of sentence, "a friend rides one, mine is another". We left it, because fixing it after seeing the result would be fitting it to the test.</li>
    <li>One run, one prompt for the model, not tuned. Claude wrote the chats, the reader and the prompt. <a href="${REPO}/blob/main/data/real_measure.json">Every chat and both results</a>.</li></ul>`;
}
function own(box, sets) {
  const wrong = sets.flatMap((s) => s.wrong);
  box.innerHTML = `${both('The two recalls behind most of the chats, and every call to the model.', 'The chats, and a returns policy that went from 30 to 60 days.')}
  <p>Code finds model numbers, codes, dates and the store's answer. If a chat has two products, somebody else's product, a doubt or a guess, the model reads it. It can only pick from lists: this line, that number. The rule then decides, and a chat with no line to show goes to a person.</p>
  ${table('Rough chats, right results written first', ['Right', 'Should hear, left alone', 'Contacted for nothing', 'Handed to a person', 'Code alone, right'], sets.map((s) => [s.name, `${s.right} of ${s.chats}`, `${s.missed} of ${s.should_hear}`, s.messages_for_nothing, s.to_a_person, `${s.code_alone.right}, and ${s.code_alone.to_a_person} to a person`]))}
  ${sets.map((s) => `<p class="small gap">${esc(s.note)}</p>`).join('')}
  ${wrong.length ? `<h3 class="later">What went wrong</h3><table class="wrong stacked"><thead><tr><th>The chat</th><th>Got</th><th>Should be</th></tr></thead><tbody>${wrong.map((w) => `<tr><td>${w.lines.map((l) => `<b>${l.who === 'store' ? 'Store' : 'Customer'}:</b> ${esc(l.text)}`).join('<br>')}</td><td data-l="Got">${esc(w.got)}</td><td data-l="Should be">${esc(w.expect)}</td></tr>`).join('')}</tbody></table>` : ''}
  <p class="small gap"><a href="${REPO}/tree/main/evidence">Every chat and result</a>. English only. <a href="#own">Try it on your own chats</a></p>`;
}
/** Proof that sharing really happened in the saved run: the notes a person approved for every desk. */
function shared() {
  const l = D.next.lesson; const notes = [...D.memories.filter((m) => m.promoted), ...(l.shared ? [{ kind: 'lesson', id: l.id, day: 'after the change' }] : [])]; const name = { fact: 'Recall fact', withdrawn: 'Old range withdrawn', lesson: 'What to ask first' }; const box = document.createElement('div'); box.id = 'how-shared';
  box.innerHTML = `<h3 class="later">Shared with every desk, in the saved run</h3><p>Visitors do not share. What you save on the live desk is marked for your visit, so one visitor's what-if cannot reach another. In the saved run a person approved these, and ${code('promote', 'memory_promote')} gave them to all four agents. A script stood in for that person.</p>
  <table class="uses stacked"><thead><tr><th>Note</th><th>Approved by</th><th>Memory id</th></tr></thead><tbody>${notes.map((m) => `<tr><th scope="row">${name[m.kind] ?? m.kind}, ${m.day}${m.status === 'retired' ? ', since retired' : ''}</th><td>${esc(m.approved_by ?? 'Shift lead')}</td><td class="id">${esc(m.id)}</td></tr>`).join('')}</tbody></table>`;
  $('#how-meko > .in').append(box);
}
function limits(box) {
  box.innerHTML = `<ul class="plain-list"><li>We wrote the customers, the tests and the app. Real chats will be messier. <a href="#own">Try some of yours</a>.</li><li>Recall tables were typed in and turned into rules by hand.</li><li>A copy retyped by hand is found only if it gives the same models and codes in a form the app can read.</li><li>People told outside these conversations cannot be found.</li><li>The live desk takes a limited number of visits a day. After that the page says so and shows a recorded visit.</li></ul>`;
}
/** Real US recalls. Every number is counted from the file, and only the notices that state a number are added up. */
function real(box, R, all = false) {
  const short = (d) => `${+d.slice(8)} ${MONTHS[+d.slice(5, 7) - 1].slice(0, 3)} ${d.slice(0, 4)}`; const to = R.covers.to;
  const stated = R.recalls.filter((r) => r.units_basis === 'stated'); const sum = stated.reduce((n, r) => n + r.units_added, 0);
  const list = all ? [...R.recalls].sort((a, b) => b.date.localeCompare(a.date)) : [...stated].sort((a, b) => b.units_added - a.units_added).slice(0, 5);
  const row = (r, i) => `<tr><th scope="row"><button type="button" aria-expanded="false" aria-controls="g${i}"><span class="small">${short(r.date)}</span><span>${esc(r.title)}</span></button></th><td>${r.units_basis === 'stated' ? num(r.units_added) : '<span class="small">not stated</span>'}</td></tr>
    <tr id="g${i}" class="more" hidden><td colspan="2"><dl><dt>Before</dt><dd>${esc(r.before)}</dd><dt>After</dt><dd>${esc(r.after)}</dd></dl><p><a href="${esc(r.earlier.url)}">Earlier notice</a>, <a href="${esc(r.url)}">wider notice</a> at cpsc.gov</p></td></tr>`;
  box.innerHTML = `${both('Every notice below, the one in this demo too.', 'Nothing here. Before and after are in our words.')}<p>Of ${num(R.covers.recalls)} US recall notices from ${R.covers.from.slice(0, 4)} to ${+to.slice(8)} ${MONTHS[+to.slice(5, 7) - 1]} ${to.slice(0, 4)}, <b>${R.recalls.length} widened an earlier recall</b>. ${stated.length} of them say how many units they added, <b>about ${(sum / 1e6).toFixed(1)} million</b> together. The other ${R.recalls.length - stated.length} are not in that number.</p>
  <table class="grown"><thead><tr><th>Notice</th><th>Units added</th></tr></thead><tbody>${list.map(row).join('')}</tbody></table>
  <p class="small gap">${all ? 'Newest first.' : 'The five largest.'} <button type="button" class="linkish" data-all>${all ? 'Show the five largest' : `Show all ${R.recalls.length}`}</button> <a href="${REPO}/blob/main/docs/details.md#how-we-counted-the-recalls">How we counted</a>. The CPSC has not checked this list.</p>`;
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
    ['Shared memory', 'In the saved run a person promotes the recall fact, and later its replacement, to all agents.', 'promote'],
    ['Knowledge base', 'Recall notices, care rules, returns policy. The outdated notice leaves with the old fact.', 'document'],
    ['Resume', `We stopped the saved run on purpose after 10 checks. ${back} came back from Meko, ${10 - back} were checked again, nothing was stored twice.`, 'resume'],
    ['Withdrawn facts', 'A shared note stops any agent from saving the old range again.', 'withdrawn'],
    ['Learnings', 'What to ask first starts as a proposal. A person shares it. The app also reads Meko\'s own list.', 'lesson'],
  ];
  box.innerHTML = `<p>Meko holds what the agents know and what they said. A small table of links finds who heard it.</p>
  <div class="map"><div class="stack"><div class="box"><b>Four support agents</b><ul><li>Store chat</li><li>Phone notes</li><li>Returns desk</li><li>Parts and repair</li></ul></div><div class="box"><b>One person</b><p class="small">Approves the changed fact, each message, the lesson and the replacement.</p></div></div>${arrow}
    <div class="box"><h3>Meko Cloud, one datapack</h3><ul><li><b>Conversations</b><br>every answer, with its receipt</li><li><b>Memory and shared memory</b><br>the recall fact, the quick sheet, the lesson</li><li><b>Knowledge base</b><br>recall notices and store rules</li><li><b>Traces</b><br>Meko's own log of each search</li><li><b>Artifacts</b><br>quick sheet and filed notice</li></ul></div>${arrow}
    <div class="stack"><div class="box dark"><h3>Fixed rule, in code</h3><p>Works each answer out again without the old range, then with the new one.</p><p class="gap">A model reads whether the customer asks about safety. It never decides who is in the recall. Saved run: Qwen3-4B. Live desk: Llama 3.3 70B on Workers AI.</p></div><div class="box"><h3>Table of links</h3><p>Which answer rested on which note. Live desk: YugabyteDB AMP, serverless Postgres. Saved run: embedded Postgres.</p></div></div></div>
  <p class="small gap">The live desk uses a datapack of its own, with the store as it was before the recall grew.</p>
  <table class="uses stacked"><thead><tr><th>Meko</th><th>What the app does with it</th><th>Code</th></tr></thead><tbody>${rows.map(([a, b, k]) => `<tr><th scope="row">${a}</th><td>${b}</td><td>${code(k, D.code[k].replace('src/', '').replace('#L', ', line '))}</td></tr>`).join('')}</tbody></table>`;
}
function database(box) {
  box.innerHTML = `
  <p>When you approve a change, one query starts at the old fact, walks to every note written from it, and returns every answer that was shown one of them. The rule then runs on those rows.</p>
  <div class="cols"><div><ul class="plain-list"><li><b>Live desk:</b> YugabyteDB AMP, serverless Postgres. It holds the links, your answer and your change.</li><li><b>Visitors apart:</b> ${code('apart', 'row level security')} shows you the shared rows and your own. Nothing else.</li><li><b>Distributed YugabyteDB:</b> tested in CI only. <a href="${REPO}/actions/workflows/yugabytedb.yml">GitHub Actions</a> starts a server and runs the tables, the query, and a stop and resume on it. The live desk does not run on it.</li><li><b>Saved run:</b> embedded Postgres (PGlite), with ${code('lineage', 'the same idea')} in its query.</li></ul></div>
  <div><p><b>The live desk's query</b>, ${code('told', 'in the code')}</p><pre tabindex="0">${esc(D.told_sql.trim())}</pre></div></div>`;
}
