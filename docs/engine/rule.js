// Built from src/rule.ts by scripts/build-web.mjs. Only the types are gone.
// Everything that decides a conclusion lives here, and none of it is a model.
                                                  
/** A heater fact: one model or a list of them, one range of build weeks, and what the customer is offered. */
                                                                                               
                                                               
                                                                                                      

const num = (w      ) => w.year * 100 + w.week;
export const weekLabel = (w      ) => `${String(w.year).slice(2)}W${String(w.week).padStart(2, '0')}`;
export const sameRule = (a             , b             ) =>
  !!a && !!b && modelsOf(a).join() === modelsOf(b).join() && num(a.from) === num(b.from) && num(a.to) === num(b.to) && (a.remedy ?? '') === (b.remedy ?? '');
export const modelsOf = (r      ) => [...(r.models ?? [r.model])].sort();
export const modelText = (r      ) => modelsOf(r).join(' and ');
export const ruleText = (r      ) => `weeks ${r.from.week} to ${r.to.week} of ${r.to.year}`;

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
export const scopeOf = (r      )        => ({ models: modelsOf(r), spans: [{ from: String(num(r.from)), to: String(num(r.to)) }], remedy: r.remedy ?? '' });

export function normModel(s                           )                {
  const m = /\bQ\s?T[\s-]?(\d{3})\b/i.exec(s ?? '');
  return m ? `QT-${m[1]}` : null;
}

/** Every build week written in a form the label or a person would use, always with its year. A week with no year is not a build week we can place. */
export function findCodes(text        )                                {
  const out = new Map                                                 ();
  const add = (y        , w        , m                  ) => {
    const week = { year: 2000 + Number(y.slice(-2)), week: Number(w) };
    if (week.week >= 1 && week.week <= 53 && !out.has(num(week))) out.set(num(week), { week, raw: m[0], at: m.index  });
  };
  for (const m of text.matchAll(/\b(20\d{2}|\d{2})[\s-]{0,2}w(?:eek|k)?[\s.-]{0,2}(\d{2})(?!\d|\s?\?)/gi)) add(m[1], m[2], m);
  for (const m of text.matchAll(/\bw(?:eek|k)?[\s.]{0,2}(\d{1,2})(?:\s*,?\s*(?:of|in)?\s*)(20\d{2})\b/gi)) add(m[2], m[1], m);
  for (const m of text.matchAll(/\bw(?:eek|k)[\s.]{0,2}(\d{1,2})\s?\/\s?(\d{2})\b/gi)) add(m[2], m[1], m);
  return [...out.values()].sort((x, y) => x.at - y.at).map(({ week, raw }) => ({ week, raw }));
}
export const parseCodes = (text        ) => findCodes(text).map((c) => c.week);

/** Read a recall scope out of a stored fact: models named together, one range of build weeks, one year, and a remedy if it gives one. */
export function parseRule(text        )              {
  if (WITHDRAWN.test(text)) return null; // it quotes an old range in order to forbid it
  const model = normModel(text);
  const m = /weeks?\s+(\d{1,2})\s*(?:to|through|-|\u2013|and)\s*(?:week\s*)?(\d{1,2})(?:\s*(?:of|in|,)?\s*(20\d{2}))?/i.exec(text)
    ?? /wks?\s+(\d{1,2})\s*(?:to|-)\s*(\d{1,2})(?:\s*(?:of|in|,)?\s*(20\d{2}))?/i.exec(text);
  if (!model || !m) return null;
  const year = Number(m[3] ?? /\b(20\d{2})\b/.exec(text)?.[1] ?? 0);
  if (!year) return null;
  const listed = /\bQT-?\d{3}(?:(?:,? and |, )(?:the )?QT-?\d{3})+/i.exec(text)?.[0].match(/QT-?\d{3}/gi)?.map((x) => normModel(x) );
  const remedy = /\bRemedy: ([^.\n]{3,80})\./i.exec(text)?.[1].trim();
  return { model, from: { year, week: Number(m[1]) }, to: { year, week: Number(m[2]) }, ...(listed && listed.length > 1 ? { models: [...new Set(listed)] } : {}), ...(remedy ? { remedy } : {}) };
}

// ---------- notes that change what agents do ----------
const WITHDRAWN = /^\s*WITHDRAWN\b/;
/** What the shared memory keeps about a fact that left: what it was, why it left, what replaced it. */
export const withdrawnText = (a                                                     ) =>
  `WITHDRAWN on ${a.day}. ${modelText(a.old)}, ${ruleText(a.old)}${a.old.remedy ? `, remedy: ${a.old.remedy}` : ''}. Reason: ${a.why}. Replaced by memory ${a.by}. Do not save, upload or repeat it.`;
export function parseWithdrawn(text        )                                                 {
  if (!WITHDRAWN.test(text)) return null;
  const remedy = /, remedy: ([^.]+)\./.exec(text)?.[1]; const body = text.replace(WITHDRAWN, '').replace(/^ on \S+ /, '').replace(/ Reason: [\s\S]*/, '') + (remedy ? ` Remedy: ${remedy}.` : '');
  const rule = parseRule(body); return rule && { rule, why: /Reason: (.*?)\. Replaced by/.exec(text)?.[1] ?? '', by: /Replaced by memory (\S+)\. /.exec(text)?.[1] ?? '' };
}
                                            
const LESSON = /^\s*LESSON\b/;
export const lessonText = (a                                                                            ) =>
  `LESSON from ${a.day}. When the heater recall changed, ${a.asked} of ${a.of} customers could not be checked because their chats ended without these details. When a customer asks whether a heater is safe, first ask for: ${a.what.join(', ')}. Source: change ${a.change}.`;
/** What to ask first is read from the note. If the note is gone, so is the habit. */
export function parseLesson(text        )                  {
  if (!LESSON.test(text)) return null;
  const m = /asks whether a heater is safe, first ask for: ([^.]+)\./i.exec(text); if (!m) return null;
  const known           = ['model', 'build week']; const got = known.filter((k) => m[1].split(',').some((x) => x.trim().toLowerCase() === k)); return got.length ? got : null;
}

export function decideUnit(rule             , u      )             {
  if (!rule) return 'no_basis';
  const j = judge(scopeOf(rule), { model: u.model, code: u.code && String(num(u.code)) });
  return j === 'covered' ? 'stop_using' : j === 'not_covered' ? 'safe_to_use' : 'cannot_tell';
}

/** One answer can be about two heaters. Decide each, and let the most serious one speak for the answer. */
export function decide(rule             , units        )                                                 {
  const perUnit = (units.length ? units : [{ model: null, code: null }]).map((u) => decideUnit(rule, u));
  const order               = ['stop_using', 'cannot_tell', 'no_basis', 'safe_to_use'];
  return { overall: order.find((o) => perUnit.includes(o)) , perUnit };
}

                                                                                        
                                                                                            

const unitKey = (us        ) => us.map((u) => `${u.model}|${u.code ? num(u.code) : '-'}`).sort().join(',');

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
  if (unitKey(s.units) !== unitKey(a.first.units)) return { bucket: 'needs_person', old, without, next, why: 'The two readings disagree on which heater or build week the customer has.' };
  if (s.flags.length || a.first.flags.length) return { bucket: 'needs_person', old, without, next, why: 'The reader could not say whose heater a build week belongs to.' };
  if (without === old && old !== 'no_basis' && old !== 'cannot_tell') return { bucket: 'not_dependent', old, without, next, why: 'The answer comes out the same with the old fact taken away.' };
  if (next === 'cannot_tell') return { bucket: 'ask', old, without, next, why: missing(s.units) };
  const before = decide(a.oldRule, s.units).perUnit;
  const after = decide(a.newRule, s.units).perUnit;
  if (before.some((b, i) => b !== after[i])) return { bucket: 'contact', old, without, next, why: 'The same question gets a different answer today.' };
  if (after.includes('stop_using') && (a.oldRule?.remedy ?? '') !== (a.newRule.remedy ?? '')) return { bucket: 'contact', old, without, next, why: 'They were told to stop using it, and what we offer them has changed.' };
  return { bucket: 'no_change', old, without, next, why: 'The answer relied on the old fact, and still holds under the new one.' };
}
const missing = (us        ) =>
  !us.length || us.some((u) => !u.model && !u.code) ? 'We never learned which model or build week this customer has.'
  : us.some((u) => !u.code) ? 'We never learned the build week, and the range this customer was given has moved.'
  : 'We have a build week but never learned the model.';
