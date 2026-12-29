// Built from src/own.ts by scripts/build-web.mjs. Only the types are gone.
// "Try it on your own chats": the parts that need no server. Reading a file, hiding phone numbers and mail addresses, finding the lines that matter, and the rule.
// Code looks first. Chats it is not sure about go to a model (src/own-read.ts), which may only point at lines and numbers. The rule here decides, and without a line to point at it decides nothing.
import { judge,            } from './rule.js';

                                       
                                                                  
                                                                     
                                                                                      
/** What changed: which units a recall covers, or a number of days counted from a date. */
                                                                                                                                                                                                                                                      
                                                    
                                                                                                                                                                 
                                                                                                    
                                                                                              
                                                           
                                                                                  
                                                                                                                      
                                                                                                        
export const MAX_CHATS = 40, MAX_LINES = 40, MAX_CHAT_CHARS = 3000;

// ---------- what never leaves the browser ----------
const MAIL = /[\p{L}\p{N}._%+'-]+\s?@\s?[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+/gu;
const PHONES = [/(?<![\w.])\+\d[\d\s().-]{6,18}\d(?!\w)/g, /(?<![\w.-])\(?\d{2,4}\)?[\s.-]\d{3,4}[\s.-]\d{4}(?![\w-])/g, /(?<![\w.-])\d{3}[\s.-]\d{4}(?![\w-])/g, /(?<![\w.-])\d{3,5}[ ]\d{3}[ ]\d{3,4}(?![\w-])/g, /(?<![\w.-])\d{10,19}(?![\w-])/g, /(?<![\w.-])(?:\d{4}[ -]){3}\d{1,7}(?![\w-])/g];
export function hide(text        ) { let t = text.replace(MAIL, '[mail hidden]'); for (const p of PHONES) t = t.replace(p, (m) => (/^\d{4}[- ]\d{2}[- ]\d{2}/.test(m) ? m : '[number hidden]')); return t; }
/** Control characters and long runs of space go, the words stay. */
const clean = (s        ) => hide(String(s ?? '').replace(/[\u0000-\u0008\u000b-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, ' ').replace(/\s+/g, ' ').trim());

// ---------- dates ----------
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']; const MON = '(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\\.?';
const LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const two = (n                 ) => String(n).padStart(2, '0');
const real = (y        , m        , d        ) => { const t = new Date(Date.UTC(y, m - 1, d)); return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? `${y}-${two(m)}-${two(d)}` : null; };
export const plus = (day        , n        ) => new Date(Date.parse(day) + n * 864e5).toISOString().slice(0, 10);
export const inWords = (d               ) => (d ? `${+d.slice(8)} ${LONG[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}` : 'an unknown day');
/** The day of a chat, from a file. A day that can be read two ways follows `dayFirst`. */
export function readDay(s        , dayFirst = false)                {
  const iso = /(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(s); if (iso) return real(+iso[1], +iso[2], +iso[3]);
  const n = /\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})\b/.exec(s); if (n) { const y = +n[3] < 100 ? 2000 + +n[3] : +n[3]; const [a, b] = [+n[1], +n[2]]; return a > 12 || (dayFirst && b <= 12) ? real(y, b, a) : real(y, a, b); }
  const w = new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)? ${MON},? (\\d{4})`, 'i').exec(s); if (w) return real(+w[3], MONTHS.indexOf(w[2].toLowerCase().slice(0, 3)) + 1, +w[1]);
  const v = new RegExp(`\\b${MON} (\\d{1,2})(?:st|nd|rd|th)?,? (\\d{4})`, 'i').exec(s); return v ? real(+v[3], MONTHS.indexOf(v[1].toLowerCase().slice(0, 3)) + 1, +v[2]) : null;
}
const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']; const WORDS                         = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, ten: 10, thirty: 30, sixty: 60, ninety: 90 };
/** Dates as customers write them. Without a year it is the last one before the chat. `value` is empty when it can be read two ways. */
function findDates(text        , line        , day               )        {
  const out                           = []; const add = (m                  , value                           , guess         ) => { if (value != null && !out.some((x) => m.index  < x.at + x.raw.length && x.at < m.index  + m[0].length)) out.push({ kind: 'date', value, raw: m[0], line, at: m.index , ...(guess ? { guess } : {}) }); };
  const past = (m        , d        ) => { if (!day) return null; const y = +day.slice(0, 4); const now = real(y, m, d); return now && now <= day ? now : real(y - 1, m, d); }; const mon = (s        ) => MONTHS.indexOf(s.toLowerCase().slice(0, 3)) + 1;
  for (const m of text.matchAll(/\b\d{4}-\d{2}-\d{2}\b/g)) add(m, readDay(m[0]));
  for (const m of text.matchAll(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?(?: of)? ${MON}(?:,? (\\d{4}))?\\b`, 'gi'))) add(m, m[3] ? real(+m[3], mon(m[2]), +m[1]) : past(mon(m[2]), +m[1]));
  for (const m of text.matchAll(new RegExp(`\\b${MON} (\\d{1,2})(?:st|nd|rd|th)?(?:,? (\\d{4}))?\\b`, 'gi'))) add(m, m[3] ? real(+m[3], mon(m[1]), +m[2]) : past(mon(m[1]), +m[2]));
  for (const m of text.matchAll(/(?<![\d/])(\d{1,2})\/(\d{1,2})(?:\/(\d{4}|\d{2}))?(?![\d/])/g)) {
    const [a, b] = [+m[1], +m[2]]; const at = (mo        , d        ) => (m[3] ? real(+m[3] < 100 ? 2000 + +m[3] : +m[3], mo, d) : past(mo, d)); const one = at(a, b), other = at(b, a);
    if (one && other && one !== other) add(m, '', 'can be read two ways'); else add(m, one ?? other);
  }
  if (day) {
    // "it came on the 9th": the last 9th before the chat.
    for (const m of text.matchAll(/\b(?:on |the )+(\d{1,2})(?:st|nd|rd|th)\b/gi)) { const [y, mo] = day.split('-').map(Number); const now = real(y, mo, +m[1]); add(m, now && now <= day ? now : real(mo === 1 ? y - 1 : y, mo === 1 ? 12 : mo - 1, +m[1])); }
    for (const m of text.matchAll(/\b(today|this morning|yesterday)\b/gi)) add(m, plus(day, /yester/i.test(m[0]) ? -1 : 0));
    for (const m of text.matchAll(/\b(\d{1,3}|a|an|one|two|three|four|five|six|seven|ten) (day|week|wk)s? ago\b/gi)) add(m, plus(day, -(WORDS[m[1].toLowerCase()] ?? +m[1]) * (/^d/i.test(m[2]) ? 1 : 7)));
    for (const m of text.matchAll(/\b(?:last|on) (sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/gi)) { const back = (new Date(day).getUTCDay() - DAYS.indexOf(m[1].toLowerCase()) + 7) % 7 || 7; add(m, plus(day, -back)); }
  }
  return out.sort((a, b) => a.at - b.at).map(({ at, ...n }) => n);
}

// ---------- the two ranges ----------
const CODE = '(?:[A-Z]{0,3}\\d{3,10}|\\d{4}-\\d{2}-\\d{2})';
const same = (s        ) => s.toUpperCase().replace(/[\s.-]+/g, '');
const splitCode = (c        ) => { const d = /^\d{4}-\d{2}-\d{2}$/.test(c) ? ['', 'date', c.replace(/-/g, '')] : /^([A-Z]*)(\d+)$/.exec(same(c)); return d ? { prefix: d[1], digits: d[2] } : null; };
/** One line for each row: "EFMIS129: A2001 to A2308", or only models, or "any model: 1049 to 1318". */
export function readRows(text        )                                 {
  const rows        = [], bad           = []; const range = new RegExp(`^(?:from )?(${CODE})?\\s*(?:to|through|until|up to|\\.\\.|-)\\s*(${CODE})$`, 'i'), single = new RegExp(`^${CODE}$`, 'i');
  for (const raw of String(text ?? '').split(/[\n;]+/).map((x) => x.trim()).filter(Boolean)) {
    const k = raw.lastIndexOf(':'); const left = k >= 0 ? raw.slice(0, k).trim() : '', right = k >= 0 ? raw.slice(k + 1).trim() : raw; const m = range.exec(right);
    const names = (s        )                  => (/^(any|all)( models?)?$/i.test(s) || !s ? null : [...new Set(s.replace(/^models?\s+/i, '').split(/\s*,\s*(?:and\s+)?|\s+and\s+/).map((x) => x.trim()).filter(Boolean))]);
    if (m) { const [a, b] = [m[1] ? splitCode(m[1]) : null, splitCode(m[2])]; if (!b || (a && (a.prefix !== b.prefix || +a.digits > +b.digits))) { bad.push(raw); continue; } rows.push({ models: names(left), from: m[1]?.toUpperCase() ?? null, to: m[2].toUpperCase() }); }
    else if (k >= 0 && single.test(right)) rows.push({ models: names(left), from: right.toUpperCase(), to: right.toUpperCase() });
    else { const list = names(k >= 0 ? (right || left) : raw); if (!list || list.some((x) => x.length > 40 || !/\d/.test(x) || (k >= 0 && !!right))) bad.push(raw); else rows.push({ models: list, from: null, to: null }); }
  }
  return { rows, bad };
}
export const rowsText = (rows       ) => rows.map((r) => `${r.models ? r.models.join(', ') : 'any model'}${r.to ? `: ${r.from ? `${r.from} to ` : 'up to '}${r.to}` : ''}`).join('\n');
const has = (r     , model        ) => !r.models || r.models.some((m) => same(m) === same(model));
const scopeFor = (rows       , model               )        => { const mine = rows.filter((r) => !model || has(r, model)); return { models: rows.some((r) => !r.models) ? null : rows.flatMap((r) => r.models ), spans: mine.some((r) => !r.to) ? null : mine.map((r) => ({ from: r.from && splitCode(r.from) .digits, to: splitCode(r.to ) .digits })), remedy: '' }; };
/** The rule in src/rule.ts, for one model at a time. A code outside every range needs no model. */
export function covers(rows       , model               , code               ) {
  const s = scopeFor(rows, model); if (!model && code && s.spans && judge({ ...s, models: null }, { model: null, code }) === 'not_covered') return 'not_covered';
  if (!model && s.models === null && rows.some((r) => r.models)) return judge({ ...s, spans: rows.filter((r) => !r.models).some((r) => !r.to) ? null : s.spans }, { model, code }) === 'not_covered' ? 'not_covered' : 'cannot_tell';
  return judge(s, { model, code });
}
/** Reads models, ranges or a number of days out of a pasted notice. It only fills the boxes. A person checks them. */
export function readNotice(text        )                                       {
  const t = String(text ?? '').replace(/https?:\/\/\S+/g, ' ').replace(MAIL, ' '); const rows        = []; const isModel = (x        ) => /[A-Z]/.test(x) && (x.match(/\d/g) ?? []).length >= 2 && x.replace(/\W/g, '').length >= 4; const seen = new Set        ();
  const M = '[A-Z0-9][A-Z0-9-]*[A-Z0-9]';
  for (const m of t.matchAll(new RegExp(`\\b(${M})\\b[\\s:,()]*(?:serial numbers?|date codes?)?\\s*(?:[Bb]etween|[Ff]rom|with)?\\s*(${CODE})\\s*(?:to|and|through|-)\\s*(${CODE})\\b`, 'g'))) { const a = splitCode(m[2]), b = splitCode(m[3]); if (isModel(m[1]) && a && b && a.prefix === b.prefix && +a.digits <= +b.digits && a.digits.length === b.digits.length && !seen.has(m[1])) { seen.add(m[1]); rows.push({ models: [m[1]], from: m[2], to: m[3] }); } }
  if (!rows.length) { const list = [...new Set([...t.matchAll(new RegExp(`\\b${M}\\b`, 'g'))].map((m) => m[0]).filter((x) => isModel(x) && !/^\d+-\d+$/.test(x) && !/^\d+(?:MAH|W|V|HZ|LB|LBS|OZ|IN|CM|MM|PM|AM)$/.test(x)))]; if (list.length) rows.push({ models: list, from: null, to: null }); }
  const d = /\b(\d{1,3})[- ](?:calendar[- ]|business[- ])?days?\b/i.exec(t); return { rows, days: d ? +d[1] : null };
}

// ---------- a file or a paste into chats ----------
                                                                
                                                                                   
/** Comma, tab or semicolon, with quotes. A quote that never closes is an error and not a guess. */
export function readTable(text        )                            {
  const t = String(text ?? '').replace(/^\ufeff/, ''); const top = t.split(/\r?\n/, 1)[0].replace(/"[^"]*"/g, ''); const cut = [',', '\t', ';'].map((c) => [c, top.split(c).length]         ).sort((a, b) => b[1] - a[1])[0]; if (cut[1] < 2) return { error: 'This does not look like a table. Every row needs at least two columns.' };
  const rows             = []; let row           = [], cell = '', quoted = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (quoted) { if (c !== '"') cell += c; else if (t[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
    else if (c === '"' && !cell.trim()) { quoted = true; cell = ''; } else if (c === cut[0]) { row.push(cell); cell = ''; } else if (c === '\n') { row.push(cell.replace(/\r$/, '')); rows.push(row); row = []; cell = ''; } else cell += c;
  }
  if (quoted) return { error: 'A quote mark is opened and never closed, so the rows cannot be told apart.' };
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const full = rows.filter((r) => r.some((x) => x.trim())); if (!full.length) return { error: 'There is nothing in it.' };
  const wide = Math.max(...full.map((r) => r.length)); const names = full[0].map(guessName); const head = names.filter(Boolean).length >= 2 && !full[0].some((x) => readDay(x)) ? full[0].map((x) => x.trim()) : null;
  const body = full.slice(head ? 1 : 0).map((r) => [...r, ...Array(wide - r.length).fill('')]); return body.length ? { head, rows: body } : { error: 'There is a heading and no rows under it.' };
}
function guessName(h        )       {
  const s = h.trim().toLowerCase().replace(/[_-]+/g, ' '); if (s.length > 30) return '';
  if (/^(question|asked|customer (message|wrote|said|text)|inquiry|enquiry)$/.test(s)) return 'asked'; if (/^(answer|answered|reply|response|agent (message|wrote|said|reply)|store (wrote|reply))$/.test(s)) return 'answered';
  if (/date|time|day|created|sent at/.test(s)) return 'day'; if (/^(who|role|from|sender|speaker|author|by|direction|said by|type)( type)?$/.test(s)) return 'who'; if (/text|message|body|content|comment|words|transcript/.test(s)) return 'text';
  if (/customer|client|user|contact|ticket|conversation|chat|thread|session|name|^id$/.test(s)) return 'customer'; return '';
}
/** A first guess for each column, by its heading and then by what is in it. The page shows it and lets a person change it. */
export function guessRoles(t       )         {
  const n = t.rows[0].length; const roles         = Array(n).fill(''); const take = (i        , r      ) => { if (r && !roles.includes(r)) roles[i] = r; };
  t.head?.forEach((h, i) => take(i, guessName(h))); const col = (i        ) => t.rows.slice(0, 30).map((r) => r[i].trim()).filter(Boolean);
  for (let i = 0; i < n; i++) if (!roles[i] && col(i).length && col(i).every((x) => readDay(x))) take(i, 'day');
  for (let i = 0; i < n; i++) if (!roles[i] && col(i).length && col(i).some(isStore)) take(i, 'who');
  if (!roles.includes('text') && !roles.includes('asked')) { const len = (i        ) => col(i).join('').length; const free = roles.map((r, i) => i).filter((i) => !roles[i]).sort((a, b) => len(b) - len(a)); if (free.length) take(free[0], 'text'); }
  if (!roles.includes('customer')) { const i = roles.findIndex((r, j) => !r && !!t.rows[0][j]); if (i >= 0) take(i, 'customer'); } return roles;
}
export const isStore = (s        ) => /^\W*(the )?(store|shop|agent|ai|bot|assistant|support|rep|staff|us|we|help ?desk|service|advisor|adviser|operator|outbound|out|seller|merchant|admin|system)\b/i.test(s.trim());
const pack = (chats        ) => chats.map((c) => ({ ...c, id: c.id.slice(0, 80), lines: c.lines.filter((l) => l.text) })).filter((c) => c.lines.length);
export function chatsFrom(t       , roles        , store                         = isStore, dayFirst = false)         {
  const at = (r      ) => roles.indexOf(r), cell = (row          , r      ) => (at(r) < 0 ? '' : row[at(r)].trim()); const by = new Map              ();
  t.rows.forEach((row, i) => {
    const id = cell(row, 'customer') || `Row ${i + 1}`, day = readDay(cell(row, 'day'), dayFirst); let c = by.get(id); if (!c) by.set(id, (c = { id, day, lines: [] })); c.day = day ?? c.day;
    if (at('text') >= 0) c.lines.push({ who: store(cell(row, 'who')) ? 'store' : 'customer', text: clean(cell(row, 'text')), day });
    if (at('asked') >= 0) c.lines.push({ who: 'customer', text: clean(cell(row, 'asked')), day }); if (at('answered') >= 0) c.lines.push({ who: 'store', text: clean(cell(row, 'answered')), day });
  }); return pack([...by.values()]);
}
/** A table or a transcript? Two lines that begin with "Name:" make it a transcript. A heading with two known names makes it a table, even a broken one. */
export function isTable(text        , file = '')          {
  if (/\.(csv|tsv)$/i.test(file)) return true; const lines = String(text ?? '').replace(/^\ufeff/, '').split(/\r?\n/).filter((l) => l.trim()); if (!lines.length) return false;
  const heads = Math.max(...[',', '\t', ';'].map((c) => lines[0].split(c).filter((x) => guessName(x.replace(/"/g, ''))).length)); if (heads >= 2) return true;
  if (lines.filter((l) => /^(\[[^\]]{6,30}\]\s*|\d{4}-\d{2}-\d{2}[ T\d:]*[,\s]+)?[\p{L}][\p{L}\p{N} .'()-]{0,29}\s*:\s/u.test(l)).length >= 2) return false;
  const t = readTable(text); if ('error' in t) return false; const wide = lines.filter((l) => /[,;\t]/.test(l)).length; return wide >= 2 && wide >= lines.length * 0.8 && guessRoles(t).filter(Boolean).length >= 3;
}
/** Pasted text: chats are divided by an empty line or a line of dashes. A line without "Name:" at the top gives the customer and the day. */
export function chatsFromText(text        , dayFirst = false)         {
  const out         = [];
  for (const block of String(text ?? '').replace(/\r/g, '').split(/\n\s*(?:[-=_*]{3,}\s*)?\n|\n\s*[-=_*]{3,}\s*\n/)) {
    const c       = { id: '', day: null, lines: [] };
    for (const raw of block.split('\n').map((x) => x.trim()).filter((x) => x && !/^[-=_*]{3,}$/.test(x))) {
      const stamp = /^\[([^\]]{6,30})\]\s*|^(\d{4}-\d{2}-\d{2}(?:[ T]\d{1,2}:\d{2}(?::\d{2})?)?)[,\s]+(?=\S)/.exec(raw); const day = stamp ? readDay(stamp[0], dayFirst) : null; const rest = stamp ? raw.slice(stamp[0].length) : raw; const said = /^([\p{L}][\p{L}\p{N} .'()-]{0,29}?)\s*:\s+(.+)$/u.exec(rest);
      if (said) { const who      = isStore(said[1]) ? 'store' : 'customer'; if (who === 'customer' && !c.id && !/^(customer|client|user|caller|me|buyer)$/i.test(said[1])) c.id = said[1]; c.day = day ?? c.day; c.lines.push({ who, text: clean(said[2]), day: day ?? c.day }); }
      else if (!c.lines.length) { const d = readDay(raw, dayFirst); c.day = d ?? c.day; const name = raw.replace(/^#+\s*/, '').replace(/[,(]?\s*\(?(?:\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}|\d{1,2} [A-Za-z]+,? \d{4}|[A-Za-z]+ \d{1,2},? \d{4}).*$/, '').trim(); if (name && name.length <= 60 && (d || block.split('\n').length > 1)) c.id = name; else if (!d) c.lines.push({ who: 'customer', text: clean(raw), day: c.day }); }
      else { const l = c.lines.at(-1) ; l.text = `${l.text} ${clean(rest)}`; }
    }
    out.push({ ...c, id: c.id || `Chat ${out.length + 1}` });
  }
  return pack(out);
}

// ---------- what code can find by itself ----------
const LOOKS                         = { O: '[O0]', 0: '[0O]', 1: '[1IL]', I: '[I1L]', L: '[L1I]', 5: '[5S]', S: '[S5]' }; const safe = (s        ) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const near = (a        , b        ) => { if (a.length === b.length) { const d = [...a].map((c, i) => (c === b[i] ? -1 : i)).filter((i) => i >= 0); return d.length === 1 || (d.length === 2 && d[1] === d[0] + 1 && a[d[0]] === b[d[1]] && a[d[1]] === b[d[0]]); } const [s, l] = a.length < b.length ? [a, b] : [b, a]; return l.length - s.length === 1 && [...l].some((_, i) => l.slice(0, i) + l.slice(i + 1) === s); };
export function findNumbers(chat      , f      )        {
  const out        = [];
  chat.lines.forEach((l, line) => {
    if (f.kind === 'days') { if (l.who === 'customer') out.push(...findDates(l.text, line, l.day ?? chat.day)); return; }
    let t = l.text; const rows = [...f.before, ...f.after], known = [...new Set(rows.flatMap((r) => r.models ?? []))].sort((a, b) => b.length - a.length); const hit = (m                  , value        , guess         ) => { out.push({ kind: 'model', value, raw: m[0].trim(), line, ...(guess ? { guess } : {}) }); t = t.slice(0, m.index ) + '_'.repeat(m[0].length) + t.slice(m.index  + m[0].length); };
    for (const k of known) { const re = new RegExp(`(?<![\\w-])${[...same(k)].map((c) => LOOKS[c] ?? safe(c)).join('[\\s.-]?')}(?![\\w]|-\\d)`, 'gi'); for (let m; (m = re.exec(t)); ) hit(m, k); }
    // A model built like one on the list is another model, and not an unknown one. Swapped letters in the front part are a guess, and the digits have to match.
    for (const m of [...t.matchAll(/(?<![\w-])([A-Za-z0-9]*?[A-Za-z]{1,8})[ -]?(\d{2,8})([A-Za-z]{0,3})(?![\w-])/g)]) {
      const [, head, digits, tail] = m; const H = head.toUpperCase(); const like = known.map((k) => ({ k, p: /^([A-Z0-9]*?[A-Z]+)(\d{2,})([A-Z]*)$/.exec(same(k)) })).filter((x) => x.p);
      const typo = H.length >= 4 ? like.filter((x) => x.p [2] === digits && x.p [3] === tail.toUpperCase() && x.p [1] !== H && near(x.p [1], H)) : []; if (typo.length === 1) { hit(m, typo[0].k, `typed "${m[0].trim()}"`); continue; }
      if (like.some((x) => x.p [1] === H && x.p [2].length === digits.length)) hit(m, same(m[0]));
    }
    const codes = rows.flatMap((r) => [r.from, r.to]).filter((c)              => !!c).map((c) => splitCode(c) ); const forms = [...new Map(codes.map((c) => [`${c.prefix}|${c.digits.length}`, c])).values()];
    for (const c of forms) {
      if (c.prefix === 'DATE' || c.prefix === 'date') { for (const d of findDates(t, line, chat.day)) out.push({ ...d, kind: 'code', value: d.value.replace(/-/g, '') }); continue; }
      const n = c.digits.length; const res = c.prefix ? [new RegExp(`(?<![\\w-])${c.prefix}[ -]?(\\d{${n}})\\d*(?![A-Za-z])`, 'gi'), new RegExp(`\\b(?:serial|s/?n|code|date code)(?: (?:number|no\\.?|nr|is|starts|begins|with))*[:# ]+(\\d{${n}})\\d*\\b`, 'gi')] : [new RegExp(`(?<![\\w.#/-])(\\d{${n}})(?![\\w/-]|\\.\\d)`, 'g')];
      for (const re of res) for (const m of t.matchAll(re)) if (!out.some((x) => x.kind === 'code' && x.line === line && x.value === m[1])) out.push({ kind: 'code', value: m[1], raw: m[0], line, ...(!c.prefix && /^(19|20)\d\d$/.test(m[1]) && !/serial|code|stamp|label/i.test(t) ? { guess: 'may be a year' } : {}) });
    }
    if (l.who === 'customer') for (const m of t.matchAll(/(?<![\w-])\d{3,}(?![\w-])/g)) { const k = known.filter((x) => new RegExp(`(?<!\\d)${m[0]}(?!\\d)`).test(same(x))); if (k.length === 1 && !out.some((x) => x.line === line && x.raw.includes(m[0]))) out.push({ kind: 'model', value: k[0], raw: m[0], line, guess: `wrote only "${m[0]}"` }); }
  });
  return out;
}
/** What a line of the store says about the recall, by its words. More than one answer in a line is left to a reader. */
export function tells(text        )         {
  const out = new Set      ();
  for (const s of text.replace(/[\u2019`]/g, "'").split(/(?<=[.!?;])\s+|,\s+(?=stop|please|so |but |the other)/)) {
    if (/\b(can'?t|cannot|couldn'?t) (say|tell|confirm|be sure)|\b(what|which)('s| is| does)?\b.*\b(model|serial|number|code|label)\b|\bneed (the|your|to know)\b|\b(send|give|tell) (me|us)\b/i.test(s)) { out.add('unsure'); continue; }
    if (/\b(only|not) unless\b|^not unless|\bif (it|it's|its|yours|the)\b|\b(recall|recalled ones?|recall list) (is|are|was) (only )?for\b|\brecall (covers|includes)\b|\brecall [\d-]+ is for\b|\bones recalled are\b/i.test(s)) { out.add('unsure'); }
    if (/\b(not|isn'?t|no longer|never) (be )?safe\b|\bunsafe\b/i.test(s)) { out.add('in'); continue; }
    if (/\b(isn'?t|is not|aren'?t|are not|not|nothing|no|never)\b[^.!?]{0,40}\b(recall|recalled|affected|included|covered|list|part of|in it|one of them)\b|\b(you'?re|you are|ur|u r|it'?s|its|yours is|that'?s)\b[^.!?]{0,14}\b(fine|ok|okay|good|safe|all set|all right|clear)\b|\bsafe to (use|keep)\b|\bno need to worry\b|\bnothing to worry\b|\ball good\b|\b(keep|carry on) using\b/i.test(s)) out.add('out');
    else if (/\b(is|are|it'?s|its|that one|yes|yep|yeah|affected)\b[^.!?]{0,40}\b(recall|recalled|affected|covered|on the list|included)\b|\b(stop using|unplug|do not use|don'?t use|bin it)\b/i.test(s) && !/\b(recall|ones recalled) (is|are|covers|includes)\b|\brecall [\d-]+ is for\b|\bis for\b/i.test(s)) out.add('in');
  }
  return [...out];
}
const N_DAYS = (n        ) => new RegExp(`\\b(${[n, ...Object.keys(WORDS).filter((w) => w.length > 2 && WORDS[w] === n)].join('|')})[- ]days?\\b${n === 30 ? '|\\b(a|one|1) month\\b' : ''}`, 'i');
const OTHERS = /\b(friend|mate|neighbou?r|sister|brother|mum|mom|mother|dad|father|aunt|uncle|son|daughter|wife|husband|cousin|colleague|roommate|other|both|another|each|two|2|have \d)\b/i, DOUBT = /\b(i think|maybe|may be|prob|probably|not sure|sorry|wrong|typo|actually|or|used to|sold|old one|no longer)\b/i;
const SUBJECT = /\b(recall\w*|recal|safe|danger\w*|fires?|burn\w*|hot|smok\w*|affected|faulty|worr\w+|return\w*|refund\w*|send .{0,12}back|days?)\b/i;
const first = (c      ) => Math.max(0, c.lines.findIndex((l) => l.who === 'customer'));
/** Only the plain cases: one unit, one answer, nobody else's product, nothing taken back. Anything else is null and goes to a reader. */
export function readPlain(chat      , f      , nums = findNumbers(chat, f))                    {
  const mine = chat.lines.map((l, i) => ({ ...l, i })).filter((l) => l.who === 'customer'), theirs = chat.lines.map((l, i) => ({ ...l, i })).filter((l) => l.who === 'store'); const words = mine.map((l) => l.text).join('\n');
  if (!mine.length || !theirs.length || OTHERS.test(words) || DOUBT.test(words) || !SUBJECT.test(chat.lines.map((l) => l.text).join('\n'))) return null; const own = nums.filter((n) => chat.lines[n.line].who === 'customer');
  if (own.some((n) => n.guess) || new Set(own.filter((n) => n.kind === 'model').map((n) => n.value)).size > 1 || own.filter((n) => n.kind !== 'model').length > 1) return null;
  if (f.kind === 'days') {
    const said = theirs.filter((l) => N_DAYS(f.before).test(l.text)); const d = own[0]; if (said.length !== 1 || !d) return null; const t = chat.lines[d.line].text; const start = f.from === 'delivery' ? /\b(came|arrived|arrive|delivered|received|turned up|got)\b/i : /\b(bought|purchased|ordered|paid)\b/i;
    return start.test(t) && !(f.from === 'delivery' && /\b(bought|ordered|purchased|paid)\b/i.test(t)) ? { about: true, asked: first(chat), items: [{ model: null, code: d, told: 'unsure', toldLine: said[0].i }] } : null;
  }
  const told = theirs.map((l) => ({ i: l.i, t: tells(l.text) })).filter((x) => x.t.length); const model = own.find((n) => n.kind === 'model') ?? null, code = own.find((n) => n.kind === 'code') ?? null; if (!model && /\d/.test(words)) return null;
  const firm = told.filter((x) => x.t.includes('in') || x.t.includes('out')); const kinds = new Set(firm.flatMap((x) => x.t.filter((k) => k !== 'unsure'))); if (kinds.size > 1 || !told.length || (told.some((x) => x.t.includes('unsure')) && firm.length > 0 && !firm.some((x) => x.t.length === 1 || model))) return null;
  const pick = firm.at(-1) ?? told.at(-1) ; return { about: true, asked: first(chat), items: [{ model, code, told: firm.length ? [...kinds][0] : 'unsure', toldLine: pick.i }] };
}
/** Checks a model's reading against the words. Where they do not agree a person reads the chat. */
export function checkReading(chat      , f      , r            , nums       )             {
  if (r.doubt) return r; const heard = chat.lines.filter((l) => l.who === 'store').flatMap((l) => (f.kind === 'days' ? (N_DAYS(f.before).test(l.text) ? ['out'] : []) : tells(l.text).filter((t) => t !== 'unsure')));
  if (!r.about) return heard.length && (f.kind === 'days' || nums.length) ? { ...r, doubt: 'The model says this is about something else, but the store\'s words say otherwise.' } : r;
  for (const i of r.items) {
    if (i.toldLine !== null && chat.lines[i.toldLine]?.who !== 'store') return { ...r, doubt: 'The model pointed at a line the store did not write.' }; if (f.kind === 'days' || i.toldLine === null) continue;
    if (new Set(nums.concat(findNumbers(chat, f)).filter((n) => n.line === i.toldLine && n.kind === 'model').map((n) => n.value)).size > 1) continue; // the line speaks of two models
    const t = tells(chat.lines[i.toldLine].text).filter((x) => x !== 'unsure'); if (t.length === 1 && i.told !== t[0] && i.told !== 'unsure' && r.items.length === 1) return { ...r, doubt: 'The model and the store\'s own words do not agree on what the customer was told.' };
  }
  return r;
}

/** Where a number stands in a line. 2G505 is not the front of 2G505B. */
export function markAt(text        , mark        ) { const m = new RegExp(`(?<![\\w-])${safe(mark)}(?![\\w])`).exec(text); return m ? m.index : text.indexOf(mark); }

// ---------- the rule ----------
const TOLD                       = { in: 'It is in the recall', out: 'It is not in the recall', unsure: 'Which units are in it', none: '' };
const NOW = { covered: 'In the recall now', not_covered: 'Not in the recall', cannot_tell: 'Cannot be told from the chat' };
/** The visitor's own line already tells people to stop, so the draft does not say it twice. */
const SAYS_STOP = /^\s*(please )?(immediately )?stop using\b|[.,;] *(please )?stop using\b|(^|[.,;] *)(please )?(do not|don't) use it\s*([.,;]|and\b|$)/i;
function item(chat      , f      , i          )          {
  const quotes          = []; const quote = (line               , mark               ) => { if (line === null) return; const old = quotes.find((q) => q.line === line); if (old) { old.mark ??= mark; return; } const l = chat.lines[line]; quotes.push({ line, who: l.who, text: l.text, mark }); };
  quote(i.model?.line ?? null, i.model?.raw ?? null); if (i.code && !(i.model && i.code.line === i.model.line)) quote(i.code.line, i.code.raw); quote(i.toldLine, null); quotes.sort((a, b) => a.line - b.line);
  const done = (group       , now        , why        , draft                = null)          => ({ group, now, why, quotes, draft, told: f.kind === 'days' ? `${f.before} days` : TOLD[i.told] });
  if (i.toldLine === null || i.told === 'none') return done('person', 'Not worked out', 'No line in the chat shows what the store told them.');
  const when = inWords(chat.lines[i.toldLine].day ?? chat.day), hi = /^[\p{L}][\p{L} .'-]+$/u.test(chat.id) ? `Hello ${chat.id},` : 'Hello,'; const end = f.todo ? ` ${f.todo.replace(/\s*$/, '').replace(/([^.!?])$/, '$1.')}` : '';
  if (f.kind === 'days') {
    const word = f.from === 'delivery' ? 'arrived' : 'was bought';
    if (!i.code?.value) return done('ask', 'Cannot be told from the chat', i.code ? `The date "${i.code.raw}" ${i.code.guess}.` : `The chat does not say when it ${word}.`, `${hi} on ${when} we told you about a limit of ${f.before} days. It is now ${f.after} days, counted from the day it ${word}. ${i.code ? `You wrote "${i.code.raw}". Which day is that` : `Which day was that`}? With it we can give you the last day.${end}`);
    const [was, is] = [plus(i.code.value, f.before), plus(i.code.value, f.after)]; const open = (was > is ? was : is) >= f.changed && was !== is;
    return open ? done('contact', `Until ${inWords(is)}`, `It ${word} on ${inWords(i.code.value)}. ${f.before} days ended on ${inWords(was)}. ${f.after} days end on ${inWords(is)}.`, `${hi} on ${when} we told you about a limit of ${f.before} days. It is now ${f.after} days. Yours ${word} on ${inWords(i.code.value)}, so your last day is ${inWords(is)}, not ${inWords(was)}.${end}`)
      : done('leave', `Ended on ${inWords(is)}`, `It ${word} on ${inWords(i.code.value)}, so both limits were over before the change.`);
  }
  const m = i.model?.value ?? null, c = i.code?.value || null; const was = covers(f.before, m, c), is = covers(f.after, m, c); const row = (rows       ) => JSON.stringify(m ? rows.filter((r) => has(r, m)).map((r) => [r.from, r.to]) : rows), untouched = row(f.before) === row(f.after); const name = m ?? `the ${f.product || 'one'} you have`;
  const guess = i.model?.guess ? ` We read "${i.model.raw}" as ${m}. Please check the label.` : '', label = c ? `${m ?? 'it'} with the code ${i.code .raw}` : name; const yours = m ? `your ${label}` : label;
  if (is === 'cannot_tell') {
    const need = [!m && scopeFor(f.after, null).models !== null ? 'the model number' : '', !c && (!m || scopeFor(f.after, m).spans) && f.after.some((r) => r.to) ? 'the serial or date code' : ''].filter(Boolean).join(' and ') || 'the number on the label';
    if (untouched && m && i.told !== 'out') return done('leave', NOW[is], `Nothing changed for ${m}. What the store said still stands.`);
    return done('ask', NOW[is], `The chat does not give ${need}${m ? `, and ${m} is ${was === is ? 'only partly' : 'now'} in the recall` : ''}.`, `${hi} on ${when} you asked us about a recall. It has changed since then, so we want to check yours again. Please send us ${need} from the label. Until then, please do not use it.`);
  }
  if (is === 'covered') {
    if (i.told === 'in') return done('leave', NOW[is], 'They were told so, and it still holds.'); if (i.told === 'unsure' && was === 'covered') return done('person', NOW[is], 'It was in the recall all along, but no line shows that the store told them to stop.');
    return done('contact', NOW[is], was === 'covered' ? `${label} was in the recall already. The store's answer was wrong then, too.` : `${label} was not in the old range. It is in the new one.`, `${hi} on ${when} we ${i.told === 'out' ? `told you that ${yours} was not in the recall` : 'told you which ones were in the recall'}. ${was === 'covered' ? 'That was wrong. It is in the recall.' : `The recall has grown since then, and ${yours} is now in it.`}${SAYS_STOP.test(f.todo) ? '' : ' Please stop using it.'}${end}${guess}`);
  }
  if (i.told === 'in' || (i.told === 'unsure' && was !== is)) return done('contact', NOW[is], was === 'covered' ? `${label} was in the old range and is not in the new one.` : 'The store said it was in the recall. By neither range is it.', `${hi} on ${when} we told you about a recall. By the list as it is now, ${yours} is not in it.${guess}`);
  return done('leave', NOW[is], `${label} is outside the ${was === is ? 'old range and the new one' : 'new range'}. The answer still holds.`);
}
const ORDER          = ['contact', 'person', 'ask', 'leave'];
export function settle(chat      , f      , r                   , by              , why = '')         {
  const line = (n        )          => (chat.lines[n] ? [{ line: n, who: chat.lines[n].who, text: chat.lines[n].text, mark: null }] : []); const person = (w        , quotes         )         => ({ chat, group: 'person', by, findings: [{ group: 'person', now: 'Not worked out', why: w, quotes, draft: null, told: '' }] });
  if (!r) return person(why || 'Nobody has read this chat yet.', line(first(chat))); if (r.doubt) return person(r.doubt, [...line(r.asked), ...r.items.flatMap((i) => (i.toldLine === null || i.toldLine === r.asked ? [] : line(i.toldLine)))]);
  if (!r.about) return { chat, group: 'leave', by, findings: [{ group: 'leave', now: 'Nothing to work out', why: 'They asked about something else.', quotes: line(r.asked), draft: null, told: '' }] };
  const findings = (r.items.length ? r.items : [{ model: null, code: null, told: 'none', toldLine: null }            ]).map((i) => item(chat, f, i)).sort((a, b) => ORDER.indexOf(a.group) - ORDER.indexOf(b.group)); for (const x of findings) if (!x.quotes.length) x.quotes = line(r.asked);
  return { chat, by, findings, group: ORDER.find((g) => findings.some((x) => x.group === g))  };
}
/** For a spreadsheet. A cell that a spreadsheet would run as a formula is made plain text. */
export function resultsCsv(rs          ) {
  const cell = (s        ) => `"${(/^[=+\-@\t\r]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`; const name = { contact: 'Contact', ask: 'Ask', leave: 'Leave', person: 'A person reads it' };
  return ['customer,date,result,the lines it rests on,told then,now,why,draft,read by', ...rs.map((r) => { const j = (g                        ) => cell(r.findings.map(g).filter(Boolean).join(' / ')); return [cell(r.chat.id), cell(r.chat.day ?? ''), cell(name[r.group]), j((x) => x.quotes.map((q) => `${q.who}: ${q.text}`).join(' | ')), j((x) => x.told), j((x) => x.now), j((x) => x.why), j((x) => x.draft ?? ''), cell(r.by === 'nobody' ? 'not read' : r.by)].join(','); })].join('\r\n') + '\r\n';
}
