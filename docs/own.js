// "Try it on your own chats". Everything a visitor puts in stays in this tab's memory: it is not written to storage, and only the chats code is unsure about go to the model, with phone numbers and mail addresses hidden.
import { $, $$, esc, day, mark, GROUPS } from './ui.js';
import { post } from './live.js';
import { chatsFrom, chatsFromText, checkReading, findNumbers, guessRoles, isStore, markAt, MAX_CHAT_CHARS, MAX_CHATS, MAX_LINES, readNotice, readPlain, readRows, readTable, resultsCsv, rowsText, settle } from './engine/own.js';
const V = new URL(import.meta.url).search; const get = (f) => fetch(`${f}${V}`).then((r) => r.json());
const blank = () => ({ text: '', name: '', table: null, roles: [], store: new Set(), dayFirst: false, kind: 'products', product: '', before: '', after: '', nb: '30', na: '60', from: 'delivery', changed: '', todo: '', filled: false, checked: false, local: false, sample: false, results: null, left: 0, note: '' });
let S = blank(), run = 0;
const ROLES = [['', 'Leave out'], ['customer', 'Customer'], ['day', 'Date'], ['who', 'Who said it'], ['text', 'What was said'], ['asked', "Customer's words"], ['answered', "Store's words"]];

function load(text, name = '') {
  Object.assign(S, { text, name, table: null, roles: [], store: new Set() }); if (!text.trim()) return;
  const first = text.split('\n').find((l) => l.trim()) ?? ''; const looks = /\.csv$|\.tsv$/i.test(name) || (/[,\t;]/.test(first) && !/^[^,;\t"]{1,30}:\s/.test(first) && (text.match(/^[^\n]*[,\t;][^\n]*$/gm) ?? []).length >= 2 && guessRoles(orNone(readTable(text))).filter(Boolean).length >= 2);
  if (!looks) return; const t = readTable(text); if (t.error) { S.table = t; return; }
  S.table = t; S.roles = guessRoles(t); stores();
}
const orNone = (t) => (t.error ? { head: null, rows: [['']] } : t);
const speakers = () => { const i = S.roles.indexOf('who'); return i < 0 ? [] : [...new Set(S.table.rows.map((r) => r[i].trim()))].filter(Boolean); };
const stores = () => { S.store = new Set(speakers().filter(isStore)); };
/** The chats as they will be read, or the reason they cannot be. */
function chats() {
  if (!S.text.trim()) return { error: 'Paste some chats first, or choose a file.' }; if (S.table?.error) return { error: S.table.error };
  const has = (r) => S.roles.includes(r); if (S.table && !has('text') && !(has('asked') && has('answered'))) return { error: 'Say which column holds the words: one column for "What was said", or one each for the customer and the store.' };
  const all = S.table ? chatsFrom(S.table, S.roles, has('who') ? (s) => S.store.has(s) : () => false, S.dayFirst) : chatsFromText(S.text, S.dayFirst);
  if (!all.length) return { error: 'We found no chats in this.' }; if (!all.some((c) => c.lines.some((l) => l.who === 'store'))) return { error: 'No line here is from the store, so nobody can see what customers were told. Mark who the store is.' };
  return { all };
}
function fact() {
  const base = { product: S.product.trim(), changed: S.changed, todo: S.todo.trim() }; if (!/^\d{4}-\d{2}-\d{2}$/.test(S.changed)) return { error: 'Give the day the fact changed.' };
  if (S.kind === 'days') { const [b, a] = [+S.nb, +S.na]; if (!(b > 0 && a > 0 && b < 1000 && a < 1000)) return { error: 'Give both limits in days.' }; return b === a ? { error: 'Both limits are the same, so nothing has changed.' } : { f: { kind: 'days', ...base, before: b, after: a, from: S.from } }; }
  const [b, a] = [readRows(S.before), readRows(S.after)]; const bad = [...b.bad, ...a.bad]; if (bad.length) return { error: `We cannot read "${bad[0].slice(0, 60)}". Write it like the example.` }; if (!b.rows.length || !a.rows.length) return { error: 'Fill in both ranges, the old one and the new one.' };
  return rowsText(b.rows) === rowsText(a.rows) ? { error: 'Both ranges are the same, so nothing has changed.' } : { f: { kind: 'products', ...base, before: b.rows, after: a.rows } };
}
const mine = (c, nums) => nums.filter((n) => c.lines[n.line].who === 'customer').filter((n, i, all) => all.findIndex((x) => x.raw === n.raw && x.line === n.line) === i);
const fits = (c, nums) => c.lines.length <= MAX_LINES && nums.length <= 8 && c.lines.reduce((n, l) => n + l.text.length, 0) <= MAX_CHAT_CHARS;

function preview() {
  const box = $('#seen'); if (!box) return; const { error, all } = chats(); if (!S.text.trim()) { box.innerHTML = ''; return; }
  const t = S.table; const who = t && !t.error ? speakers() : [];
  const cols = t && !t.error ? `<p class="small">Which column is which? Change it if we guessed wrong.</p><div class="score"><table class="cols4"><thead><tr>${S.roles.map((r, i) => `<th><label><span>${esc(t.head?.[i] || `Column ${i + 1}`)}</span><select data-c="${i}">${ROLES.map(([k, n]) => `<option value="${k}"${k === r ? ' selected' : ''}>${n}</option>`).join('')}</select></label></th>`).join('')}</tr></thead><tbody>${t.rows.slice(0, 3).map((r) => `<tr>${r.map((c) => `<td>${esc(c.slice(0, 90))}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
    ${who.length ? `<fieldset class="who2"><legend>Which of these is the store?</legend>${who.slice(0, 12).map((w, i) => `<label><input type="checkbox" data-w="${i}"${S.store.has(w) ? ' checked' : ''}> ${esc(w)}</label>`).join('')}</fieldset>` : ''}` : '';
  const odd = all?.filter((c) => c.lines.length > MAX_LINES).length;
  box.innerHTML = `${cols}<p class="${error ? 'bad' : 'ok'}" role="status">${error ? esc(error) : `<b>${all.length} ${all.length === 1 ? 'chat' : 'chats'}.</b> The first is ${esc(all[0].id)}${all[0].day ? `, ${day(all[0].day)}` : ', no date'}, with ${all[0].lines.filter((l) => l.who === 'customer').length} from the customer and ${all[0].lines.filter((l) => l.who === 'store').length} from the store.${all.length > MAX_CHATS ? ` One run reads ${MAX_CHATS}. The last ${all.length - MAX_CHATS} are left out, so run those after.` : ''}${odd ? ` ${odd} longer than ${MAX_LINES} lines.` : ''}`}</p>
    ${/\b\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}\b/.test(S.text) ? `<label class="chk"><input type="checkbox" id="df"${S.dayFirst ? ' checked' : ''}> Dates put the day first, as in 31/12/2026</label>` : ''}`;
  for (const s of $$('[data-c]', box)) s.addEventListener('change', () => { const c = +s.dataset.c, v = s.value; S.roles = S.roles.map((r, i) => (i === c ? v : v && r === v ? '' : r)); stores(); preview(); plan(); $(`[data-c="${c}"]`)?.focus(); });
  for (const s of $$('[data-w]', box)) s.addEventListener('change', () => { const w = who[+s.dataset.w]; S.store[s.checked ? 'add' : 'delete'](w); preview(); plan(); $(`[data-w="${s.dataset.w}"]`)?.focus(); });
  $('#df', box)?.addEventListener('change', (e) => { S.dayFirst = e.target.checked; preview(); plan(); $('#df')?.focus(); });
}
/** Says, before anything is sent, how many chats would go to the model. */
function plan() {
  const p = $('#plan'); if (!p) return; const c = chats(), f = fact(); if (c.error || f.error) { p.textContent = ''; return; }
  const all = c.all.slice(0, MAX_CHATS); const n = all.filter((x) => !readPlain(x, f.f)).length;
  p.innerHTML = S.local ? `Nothing will leave this browser. Code reads ${all.length - n}, and ${n} will wait for a person.` : n ? `Code can read ${all.length - n} of these ${all.length} here. The words of the other <b>${n}</b> go to the model.` : `Code can read all ${all.length} here. Nothing will be sent.`;
}
const field = (id, label, html, hint = '') => `<div class="f"><label for="${id}">${label}</label>${html}${hint ? `<p class="small">${hint}</p>` : ''}</div>`;
function form(main) {
  const p = S.kind === 'products';
  main.innerHTML = `<h1>Try it on your own chats</h1><p class="sub">Something you told customers has changed. Put in the chats and the change. You get a list of who to contact, with the line that shows why.</p>
  <div class="go top0"><button type="button" class="btn" id="sample">Show me an example</button><span class="small">A real power bank recall that grew by one model, with 12 made-up chats.</span></div>
  <form class="own" novalidate><section><h2>1. The chats</h2>
    <div class="f"><label for="chats">Paste them, or <span class="pick"><input type="file" id="file" accept=".csv,.tsv,.txt,text/csv,text/plain" aria-label="Choose a CSV or TXT file"><span class="linkish">choose a CSV or TXT file</span></span></label><textarea id="chats" rows="9" spellcheck="false" placeholder="Dana, 3 September 2025&#10;Customer: is my 2G505 in the recall?&#10;Agent: No, you can keep using it.&#10;&#10;Next chat after an empty line">${esc(S.text)}</textarea></div><div id="seen"></div></section>
  <section><h2>2. What changed</h2><fieldset class="kind"><legend class="vh">Kind of fact</legend><label><input type="radio" name="kind" value="products"${p ? ' checked' : ''}> Which units are recalled</label><label><input type="radio" name="kind" value="days"${p ? '' : ' checked'}> A limit of so many days</label></fieldset>
    <details class="fill"${S.filled ? ' open' : ''}><summary>Fill these in from two notices</summary>${field('n1', 'The old notice', '<textarea id="n1" rows="3"></textarea>')}${field('n2', 'The new notice', '<textarea id="n2" rows="3"></textarea>')}<button type="button" class="btn plain" id="fill">Read them</button><p class="small" id="filled" role="status"></p></details>
    ${p ? field('before', 'What it covered before', `<textarea id="before" rows="3" spellcheck="false" placeholder="EFMIS129: A2001 to A2308">${esc(S.before)}</textarea>`) + field('after', 'What it covers now, all of it', `<textarea id="after" rows="3" spellcheck="false">${esc(S.after)}</textarea>`, 'Models with commas between them. Add a range of codes or dates after a colon, one model to a line.')
      : `<div class="pairf">${field('nb', 'Days before', `<input id="nb" inputmode="numeric" maxlength="3" value="${esc(S.nb)}">`)}${field('na', 'Days now', `<input id="na" inputmode="numeric" maxlength="3" value="${esc(S.na)}">`)}${field('from', 'Counted from', `<select id="from"><option value="delivery">the day it arrived</option><option value="purchase"${S.from === 'purchase' ? ' selected' : ''}>the day it was bought</option></select>`)}</div>`}
    <div class="pairf">${field('changed', 'Changed on', `<input type="date" id="changed" value="${esc(S.changed)}">`)}${field('product', 'Product, in a few words', `<input id="product" maxlength="60" value="${esc(S.product)}" placeholder="magnetic power bank">`)}</div>
    ${field('todo', 'What customers should do now', `<textarea id="todo" rows="2" maxlength="300">${esc(S.todo)}</textarea>`, 'Goes into each message as you write it.')}
    ${S.filled ? `<label class="chk must"><input type="checkbox" id="checked"${S.checked ? ' checked' : ''}> I have checked these against the notices</label>` : ''}</section>
  <section class="last"><button class="btn" id="run">Find who to contact</button><label class="chk"><input type="checkbox" id="local"${S.local ? ' checked' : ''}> Send nothing. Read with code only</label><p id="plan" class="small"></p><p class="bad" id="err" role="alert"></p>
    <p class="small priv"><b>What leaves this browser.</b> Phone numbers and mail addresses are hidden first. Chats that code can settle stay here. The words of the others go to our Worker and to Llama 3.3 70B on Cloudflare Workers AI. Customer names in your file are not sent, but a name written inside a chat is. We save none of it, in Meko or in a database. Close the tab and it is gone.</p></section></form>`;
  const bind = (id, k, on = 'input') => $(`#${id}`)?.addEventListener(on, (e) => { S[k] = e.target.value; S.sample = false; plan(); }); for (const [id, k] of [['before', 'before'], ['after', 'after'], ['nb', 'nb'], ['na', 'na'], ['changed', 'changed'], ['product', 'product'], ['todo', 'todo']]) bind(id, k); bind('from', 'from', 'change');
  let wait; $('#chats').addEventListener('input', (e) => { clearTimeout(wait); const v = e.target.value; S.text = v; S.sample = false; wait = setTimeout(() => { load(v); preview(); plan(); }, 250); });
  $('#file').addEventListener('change', async (e) => { const f = e.target.files[0]; if (!f) return; if (f.size > 1_000_000) { $('#seen').innerHTML = '<p class="bad" role="status">This file is over 1 MB. Cut out the chats you need first.</p>'; return; } const text = await f.text(); S.sample = false; if (text.includes('\u0000')) { $('#seen').innerHTML = '<p class="bad" role="status">This is not a text file. Save the sheet as CSV first.</p>'; return; } load(text, f.name); $('#chats').value = text; preview(); plan(); });
  for (const r of $$('[name=kind]')) r.addEventListener('change', () => { S.kind = r.value; S.sample = false; form(main); $(`[name=kind][value=${r.value}]`).focus(); });
  $('#checked')?.addEventListener('change', (e) => { S.checked = e.target.checked; }); $('#local').addEventListener('change', (e) => { S.local = e.target.checked; plan(); });
  $('#fill').addEventListener('click', () => {
    const a = readNotice($('#n1').value), b = readNotice($('#n2').value); const ok = S.kind === 'days' ? a.days && b.days : a.rows.length && b.rows.length; if (!ok) { $('#filled').textContent = `We could not find ${S.kind === 'days' ? 'a number of days' : 'model numbers'} in ${S.kind === 'days' ? (a.days ? 'the new one' : 'the old one') : a.rows.length ? 'the new one' : 'the old one'}. Please type it in below.`; return; }
    if (S.kind === 'days') { S.nb = String(a.days); S.na = String(b.days); } else { S.before = rowsText(a.rows); S.after = rowsText(b.rows); }
    S.filled = true; S.checked = false; S.sample = false; const keep = [$('#n1').value, $('#n2').value]; form(main); [$('#n1').value, $('#n2').value] = keep; $('#filled').textContent = 'Filled in below. Code picked these out of the text and can be wrong. Check them before you go on.'; $('#before, #nb')?.focus();
  });
  $('#sample').addEventListener('click', () => sample(main));
  $('.own').addEventListener('submit', (e) => { e.preventDefault(); clearTimeout(wait); if ($('#chats').value !== S.text || (S.text && !S.table)) load($('#chats').value, S.name); preview(); start(main); });
  preview(); plan();
}
async function sample(main) { const s = await get('own_sample.json'); S = { ...blank(), ...s.fact, notices: s.notices, kept: s.kept }; load(s.csv, 'sample.csv'); S.sample = true; await start(main); }

/** Code first. Only what it is unsure about is sent, five chats at a time. */
async function start(main) {
  const c = chats(), f = fact(); const bad = c.error ?? f.error ?? (S.filled && !S.checked ? 'Please tick that you checked the ranges against the notices.' : ''); const err = $('#err'); if (bad) { if (err) { err.textContent = bad; err.scrollIntoView({ block: 'center' }); } return; }
  const id = ++run, F = f.f, all = c.all.slice(0, MAX_CHATS); S.left = c.all.length - all.length; const work = all.map((chat) => { const nums = mine(chat, findNumbers(chat, F)); return { chat, nums, plain: readPlain(chat, F, nums) }; });
  const show = () => { S.results = work.map((w) => settle(w.chat, F, w.plain ?? w.read ?? null, w.plain ? 'code' : w.read ? 'model' : 'nobody', w.why)); }; const todo = work.filter((w) => !w.plain); S.note = ''; S.fact = F;
  for (const w of todo) w.why = S.local ? 'Code was not sure, and you chose to send nothing.' : fits(w.chat, w.nums) ? '' : 'This chat is too long for the model.';
  const send = todo.filter((w) => !w.why); main.innerHTML = `<h1>Reading ${all.length} chats</h1><p class="result" role="status" id="going">Code has read ${all.length - todo.length}. ${send.length ? `The model is reading ${send.length}.` : ''}</p>`;
  let done = 0; const parts = []; for (let i = 0; i < send.length; i += 5) parts.push(send.slice(i, i + 5));
  await Promise.all(parts.map(async (part) => {
    const r = await post('/read', { kind: F.kind, from: F.from, product: F.product, chats: part.map((w) => ({ lines: w.chat.lines.map(({ who, text }) => ({ who, text })), numbers: w.nums })) }, 40000).catch(() => null); const b = r?.status === 200 ? await r.json().catch(() => null) : null;
    if (!b) { const why = r?.status === 429 ? (await r.json().catch(() => ({}))).why : 'error'; S.note = why === 'you' ? 'The model has read as many chats from your address today as it may.' : why === 'today' ? "The model's share for today is used up." : 'The model could not be reached.'; }
    part.forEach((w, i) => { const got = b?.readings[i]; if (got) w.read = checkReading(w.chat, F, got, w.nums); else { w.why = b ? 'The model could not read this chat.' : `${S.note} So a person reads it.`; const kept = S.sample && S.kept?.[w.chat.id]; if (kept) { w.read = checkReading(w.chat, F, kept, w.nums); S.usedKept = true; } } });
    done += part.length; const g = $('#going'); if (id === run && g) g.textContent = `Code has read ${all.length - todo.length}. The model has read ${done} of ${send.length}.`;
  }));
  if (id !== run || !location.hash.startsWith('#own')) return; if (S.usedKept) S.note = `${S.note} For this example the page used the model's answers from 29 December 2026.`; show(); page(main); scrollTo(0, 0); stampNow(); const h = $('h1', main); h.tabIndex = -1; h.style.outline = 'none'; h.focus({ preventScroll: true });
}
const quote = (q) => { const i = q.mark ? markAt(q.text, q.mark) : -1; return `<dt>${q.who === 'store' ? 'Store' : 'Customer'}</dt><dd>${i < 0 ? `<mark>${esc(q.text)}</mark>` : `${esc(q.text.slice(0, i))}<mark>${esc(q.mark)}</mark>${esc(q.text.slice(i + q.mark.length))}`}</dd>`; };
function person(r, n) {
  return `<li class="one ${r.group}"><header>${mark(r.group)}<h3>${esc(r.chat.id)}</h3><span class="small">${r.chat.day ? day(r.chat.day) : 'no date'}, read by ${r.by === 'nobody' ? 'nobody yet' : r.by === 'code' ? 'code' : 'the model'}</span></header>
    ${r.findings.map((f, i) => `<div class="find">${r.findings.length > 1 ? `<p class="small"><b>${GROUPS[f.group][0]}</b></p>` : ''}<dl class="says">${f.quotes.map(quote).join('')}</dl>
      ${f.told ? `<dl class="turn"><dt>Told then</dt><b>${esc(f.told)}</b><dt>Now</dt><b${f.group === 'contact' ? ' class="warn"' : ''}>${esc(f.now)}</b></dl>` : ''}<p>${esc(f.why)}</p>
      ${f.draft ? `<details class="dr"${n < 1 && !i ? ' open' : ''}><summary>The message, a draft</summary><p class="dtext">${esc(f.draft)}</p><button type="button" class="linkish" data-copy>Copy it</button></details>` : ''}</div>`).join('')}
    ${r.chat.lines.length > new Set(r.findings.flatMap((f) => f.quotes.map((q) => q.line))).size ? `<details class="dr"><summary>The whole chat</summary><dl class="says">${r.chat.lines.map((l) => `<dt>${l.who === 'store' ? 'Store' : 'Customer'}</dt><dd>${esc(l.text)}</dd>`).join('')}</dl></details>` : ''}</li>`;
}
function results(main) {
  const R = S.results, F = S.fact, of = (g) => R.filter((r) => r.group === g); const n = Object.fromEntries(Object.keys(GROUPS).map((g) => [g, of(g).length])); const by = (b) => R.filter((r) => r.by === b).length;
  const words = { contact: 'What they were told is different now.', ask: 'The chat leaves out what we need.', person: 'The words were not clear enough to decide.', leave: 'It still holds, or was about something else.' };
  main.innerHTML = `<h1>${n.contact ? `Contact ${n.contact} of ${R.length}` : `Nobody to contact among ${R.length}`}</h1><p class="sub">${F.kind === 'days' ? `The limit went from ${F.before} to ${F.after} days on ${day(F.changed)}.` : `The recall changed on ${day(F.changed)}.`}${S.sample ? ` ${S.notices.map((x, i) => `<a href="${esc(x.url)}">${i ? 'The wider notice' : 'The old notice'}, CPSC ${x.number}</a>`).join('. ')}. The chats are made up.` : ''}</p>
  <dl class="tally">${Object.entries(GROUPS).map(([g, [t]]) => `<div>${mark(g)}<dd><strong>${n[g]}</strong></dd><dt>${t}</dt></div>`).join('')}</dl>
  <p class="small sum">Code read ${by('code')}. The model read ${by('model')}.${by('nobody') ? ` ${by('nobody')} were not read, so a person has to.` : ''} A rule in code decided every result. ${esc(S.note)}${S.left ? ` ${S.left} more chats were not in this run.` : ''}</p>
  <div class="go"><button type="button" class="btn" id="csv">Download the list as CSV</button><button type="button" class="linkish" id="edit">${S.sample ? 'Use my own chats' : 'Change what I put in'}</button></div>
  ${['contact', 'ask', 'person', 'leave'].filter((g) => n[g]).map((g) => `<details class="grp" ${g === 'leave' && n.contact ? '' : 'open'}><summary><span>${n[g]}</span> ${GROUPS[g][0]}<em>${words[g]}</em></summary><ol class="ones">${of(g).map(person).join('')}</ol></details>`).join('')}
  <p class="small gap">Nothing was sent to a customer. ${S.sample ? '' : 'This list is only in this tab. Download it before you close the page.'} <a href="#how/own">How well this reads rough chats</a></p>`;
  $('#csv').addEventListener('click', () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff', resultsCsv(R)], { type: 'text/csv' })); a.download = 'who-to-contact.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); });
  $('#edit').addEventListener('click', () => { if (S.sample) S = blank(); S.results = null; stampNow(); form(main); scrollTo(0, 0); $('#chats').focus({ preventScroll: true }); });
  for (const b of $$('[data-copy]')) b.addEventListener('click', async () => { try { await navigator.clipboard.writeText($('.dtext', b.parentElement).textContent); b.textContent = 'Copied'; } catch { b.textContent = 'Select the text to copy it'; } });
}
const page = (main) => (S.results ? results(main) : form(main));
export const ownStamp = () => (S.results && S.sample ? '<b>Real recall, made-up chats</b><span>Both notices are real. The 12 customers and what they say are made up. Nothing is saved or sent to anyone.</span>' : '<b>Your own chats</b><span>We save nothing you put in here, and nothing is sent to your customers.</span>');
const stampNow = () => { $('.stamp').innerHTML = ownStamp(); };
export const ownPage = (main) => { run++; page(main); };
