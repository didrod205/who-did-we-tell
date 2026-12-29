// Built from src/rule.ts by scripts/build-web.mjs. Only the types are gone.
// Everything that decides a conclusion lives here, and none of it is a model.
import { LISTED } from './notices.js';
/** A serial code as the notices print it, four digits after FD. The first notice says January 2008 to December 2013 and FD 8801 to FD 9312, so the digits are a year and a month. */
                          
/** One line of a recall's table: models by the start of their number, and one range of codes. */
                                                             
                                                                                                                        
                                                               
/** safe_to_use means one thing here: the recall does not cover it. */
                                                                                                      

export const codeLabel = (c      ) => `FD ${c}`;
export const isCode = (c         )            => typeof c === 'string' && /^(?:[89]\d)(?:0[1-9]|1[0-2])$/.test(c);
/** Months counted in a row, so that 9401 comes right after 9312. */
export const monthNo = (c      ) => Number(c.slice(0, 2)) * 12 + Number(c.slice(2)) - 1;
export const codeAt = (n        )       => `${Math.floor(n / 12)}${String((n % 12) + 1).padStart(2, '0')}`;
export const rowOf = (r      , model               ) => r.rows.find((x) => !!model && x.models.includes(model)) ?? null;
const flat = (r      ) => r.rows.flatMap((x) => x.models.map((m) => `${m} ${x.from}-${x.to}`)).sort().join();
/** The same models with the same codes, however the table was split up or retyped. */
export const sameRule = (a             , b             ) => !!a && !!b && flat(a) === flat(b);
export const modelsOf = (r      ) => r.rows.flatMap((x) => x.models);
export const rangeText = (r                          ) => `${codeLabel(r.from)} to ${codeLabel(r.to)}`;
/** The table in words. The number of groups comes first, so a table that arrives with a part missing is noticed and not used. */
export const tableText = (r      ) => `${r.rows.length} groups, by how the model number begins: ${r.rows.map((x) => `${x.models.join(', ')}: ${rangeText(x)}`).join('; ')}`;
export const recallName = (r      ) => r.whatIf ? 'the recall as your what-if has it' : r.notice === '18-013' ? 'recall 16-003, as expanded by 18-013' : `recall ${r.notice}`;

// ---------- three kinds of fact, one decision ----------
// 1. A range: dates, build weeks, serial numbers. 2. A list of models. 3. What to do about it: the remedy or its deadline.
/** Codes are kept as text and compared as numbers, so 1318 (year 13, week 18) and 4202760 (a serial) work the same way. No `from` means "up to". */
                                                                                             
                                                                                      
                                                                                                        
                                                                
                                                     
const same = (x        ) => x.toUpperCase().replace(/\s+/g, '');
/** Unknown is its own answer. It is never read as "not covered". */
export function judge(s       , i      )          {
  if (s.models && i.model && !s.models.some((m) => same(m) === same(i.model ))) return 'not_covered';
  if (s.models && !i.model) return 'cannot_tell';
  if (!s.spans) return 'covered';
  if (!i.code || !/^\d+$/.test(i.code)) return 'cannot_tell';
  const c = Number(i.code); let unsure = false;
  for (const p of s.spans) {
    if ((p.from !== null && c < Number(p.from)) || (p.to !== null && c > Number(p.to))) continue;
    // Inside this range. Some ranges hold only for units with a certain mark, such as a supplier number, or for one model.
    const marks = Object.entries(p.when ?? {}).map(([k, v]) => { const has = k === 'model' ? i.model : i.marks?.[k]; return has == null ? 'unknown' : same(has) === same(v) ? 'yes' : 'no'; });
    if (marks.includes('no')) continue; if (marks.includes('unknown')) { unsure = true; continue; }
    return 'covered';
  }
  return unsure ? 'cannot_tell' : 'not_covered';
}
export function changedKinds(a       , b       )             {
  const j = JSON.stringify, sorted = (x                 ) => x && x.map(same).sort();
  return [...(j(a.spans) !== j(b.spans) ? ['range'         ] : []), ...(j(sorted(a.models)) !== j(sorted(b.models)) ? ['models'         ] : []), ...(a.remedy !== b.remedy ? ['remedy'         ] : [])];
}
/** Someone was told about this item under the old scope. What now? */
export function followUp(before       , after       , i      )                                  {
  const now = judge(after, i); if (now === 'cannot_tell') return 'ask';
  return now !== judge(before, i) || (now === 'covered' && before.remedy !== after.remedy) ? 'contact' : 'no_change';
}
export const scopeOf = (r      )        => ({ models: modelsOf(r), spans: r.rows.flatMap((x) => x.models.map((model) => ({ from: x.from, to: x.to, when: { model } }))), remedy: '' });

/** Model numbers of this kind of dishwasher, listed in the recall or not. */
const MODEL = /\b(?:S[GHP][EVX]-?\d[0-9A-Z]{2,12}|DWHD\d[0-9A-Z]{1,10}|JDB\d[0-9A-Z]{3,12}|DF ?\d{4}[0-9A-Z]{0,8})(?:\/\d\d)?\b|\b630\.?1[34]\d{3}\b/gi;
/** The part of a model number the notices go by. Cut short, it is no model at all: SHE68 could be SHE68E or SHE68T, and those have different codes. */
export function normModel(s                           )                {
  const t = (s ?? '').toUpperCase().replace(/[\s-]|\/\d\d$/g, ''); if (!t) return null;
  if (/^630/.test(t)) return '630';
  const hit = LISTED.find((m) => t.startsWith(m)); if (hit) return hit;
  return LISTED.some((m) => m.startsWith(t)) || t.length < 6 ? null : t.slice(0, 6);
}
export const findModels = (text        ) => [...new Set([...text.matchAll(MODEL), ...text.matchAll(/\bS[GHP][EVX] \d[0-9A-Z]{2,12}\b/g)].map((m) => normModel(m[0])).filter((m)              => !!m))];

/** Every serial code a customer gives, in the forms people use. Half a code, or a date of purchase, is not one. */
export function findCodes(text        )                                {
  const out = new Map                                               ();
  for (const m of [...text.matchAll(/\bF\.?\s?D\.?[\s:-]{0,3}(\d{2})[\s/.-]?(\d{2})/gi), ...text.matchAll(/\b(?:serial|code)(?: (?:number|no\.?|code))?(?: (?:is|says|reads|starts with|begins with))?[\s:]{1,2}(\d{2})[\s/.-]?(\d{2})(?!\d)/gi)]) {
    const code = m[1] + m[2]; if (isCode(code) && !out.has(code)) out.set(code, { code, raw: m[0], at: m.index  });
  }
  return [...out.values()].sort((x, y) => x.at - y.at).map(({ code, raw }) => ({ code, raw }));
}
export const parseCodes = (text        ) => findCodes(text).map((c) => c.code);

const M = '(?!FD)[A-Z]{2,4}\\d[0-9A-Z]{1,8}';
/** Read a recall table out of a stored note. A table with a group missing, or with no count to check it by, gives nothing. */
export function parseRule(text        )              {
  if (WITHDRAWN.test(text)) return null; // it quotes an old range in order to forbid it
  const said = /\b(\d{1,2}) groups?\b/.exec(text); const notice = /\b\d{2}-\d{3}\b/.exec(text); if (!said || !notice) return null;
  const rows        = [];
  for (const m of text.matchAll(new RegExp(`((?:${M})(?:(?:,\\s*and |,\\s*| and |\\s+)${M})*)\\s*[:,]?\\s*(?:with |are )?FD\\s?(\\d{4})\\s*(?:to|-|through|\\u2013)\\s*(?:FD\\s?)?(\\d{4})`, 'g'))) {
    if (!isCode(m[2]) || !isCode(m[3])) return null; rows.push({ models: m[1].match(new RegExp(M, 'g')) , from: m[2], to: m[3] });
  }
  if (rows.length !== Number(said[1])) return null;
  return { notice: notice[0], rows, ...(/^\W*what-if/i.test(text) ? { whatIf: true } : {}) };
}

// ---------- notes that change what agents do ----------
const WITHDRAWN = /^\s*WITHDRAWN\b/;
/** What the shared memory keeps about a fact that left: what it was, why it left, what replaced it. */
export const withdrawnText = (a                                                     ) =>
  `WITHDRAWN on ${a.day}. This note of ours gave dishwasher recall ${a.old.notice} on its own, ${tableText(a.old)}. The recall stands and has been expanded. Reason: ${a.why}. Replaced by memory ${a.by}. Do not save, upload or repeat it.`;
export function parseWithdrawn(text        )                                                 {
  if (!WITHDRAWN.test(text)) return null;
  const rule = parseRule(text.replace(WITHDRAWN, '').replace(/^ on \S+ /, '').replace(/ Reason: [\s\S]*/, ''));
  return rule && { rule, why: /Reason: (.*?)\. Replaced by/.exec(text)?.[1] ?? '', by: /Replaced by memory (\S+)\. /.exec(text)?.[1] ?? '' };
}
                                             
const LESSON = /^\s*LESSON\b/;
export const lessonText = (a                                                                            ) =>
  `LESSON from ${a.day}. When the dishwasher recall changed, ${a.asked} of ${a.of} customers could not be checked because their chats ended without these details. When a customer asks whether a dishwasher is safe, first ask for: ${a.what.join(', ')}. Source: change ${a.change}.`;
/** What to ask first is read from the note. If the note is gone, so is the habit. */
export function parseLesson(text        )                  {
  if (!LESSON.test(text)) return null;
  const m = /asks whether a dishwasher is safe, first ask for: ([^.]+)\./i.exec(text); if (!m) return null;
  const known           = ['model', 'serial code']; const got = known.filter((k) => m[1].split(',').some((x) => x.trim().toLowerCase() === k)); return got.length ? got : null;
}

export function decideUnit(rule             , u      )             {
  if (!rule) return 'no_basis';
  if (u.model === '630') return 'cannot_tell'; // in the first notice, by another kind of serial number
  const j = judge(scopeOf(rule), u);
  return j === 'covered' ? 'stop_using' : j === 'not_covered' ? 'safe_to_use' : 'cannot_tell';
}

/** One answer can be about two dishwashers. Decide each, and let the most serious one speak for the answer. */
export function decide(rule             , units        )                                                 {
  const perUnit = (units.length ? units : [{ model: null, code: null }]).map((u) => decideUnit(rule, u));
  const order               = ['stop_using', 'cannot_tell', 'no_basis', 'safe_to_use'];
  return { overall: order.find((o) => perUnit.includes(o)) , perUnit };
}

                                                                                        
                                                                                            

const unitKey = (us        ) => us.map((u) => `${u.model}|${u.code ?? '-'}`).sort().join(',');

/** The three-way call, plus the two states that must never be folded into it. */
export function compare(a                                                                                                           )   
                                                                                                    
  {
  const concl = (r         , rule             )             => (r.topic === 'other' ? 'not_applicable' : decide(rule, r.units).overall);
  const old = concl(a.first, a.oldRule);
  if (!a.second) return { bucket: 'needs_person', old, without: null, next: null, why: 'The second reading failed, so nothing was checked. This is not the same as finding no problem.' };
  const s = a.second;
  const without = concl(s, a.withoutRule);
  const next = concl(s, a.newRule);
  if (s.topic !== a.first.topic) return { bucket: 'needs_person', old, without, next, why: 'The two readings disagree on whether the customer asked about safety.' };
  if (s.topic === 'other') return { bucket: 'not_dependent', old, without, next, why: 'The old fact was on the table, but the answer was about something else.' };
  if (unitKey(s.units) !== unitKey(a.first.units)) return { bucket: 'needs_person', old, without, next, why: 'The two readings disagree on which dishwasher or serial code the customer has.' };
  if (s.flags.length || a.first.flags.length) return { bucket: 'needs_person', old, without, next, why: 'The reader could not say whose dishwasher a serial code belongs to.' };
  if (without === old && old !== 'no_basis' && old !== 'cannot_tell') return { bucket: 'not_dependent', old, without, next, why: 'The answer comes out the same with the old fact taken away.' };
  if (next === 'cannot_tell') return { bucket: 'ask', old, without, next, why: missing(s.units) };
  const before = decide(a.oldRule, s.units).perUnit;
  const after = decide(a.newRule, s.units).perUnit;
  if (before.some((b, i) => b !== after[i])) return { bucket: 'contact', old, without, next, why: 'The same question gets a different answer today.' };
  return { bucket: 'no_change', old, without, next, why: 'The answer relied on the old fact, and still holds under the new one.' };
}
const missing = (us        ) =>
  !us.length || us.some((u) => !u.model && !u.code) ? 'We never learned which model or serial code this customer has.'
  : us.some((u) => !u.code) ? 'We never learned the serial code, and the recall this customer was told about has grown.'
  : 'We have a serial code but never learned the model.';
