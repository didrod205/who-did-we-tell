# API

Base: `http://127.0.0.1:7800/api`. JSON unless noted. GET is the same live and from a saved run. In a saved run every POST returns 409.

Every GET that returns an object of ours carries `mode` (`saved` or `live`) and `label` (`Saved run` or `Live`). Show the label on screen.

| Call | Returns |
|---|---|
| `GET /mode` | `mode, label, model, database, made_up`; a saved run adds `recorded_at, meko` |
| `GET /state?stage=` | The whole picture. Saved stages, in story order: `told`, `proposed`, `checked`, `replaced`, `returned` (the old range was tried again and refused), `next` (six more customers, after the lesson). Live ignores `stage` |
| `GET /answers/:id/story` | One decision on one page: `customer, conclusion, bucket, receipt_found, steps[{title, text, proof}]` |
| `GET /answers/:id/trace` | Meko's own log: `[{tool, agent, ok, memories, knowledge, steps, at}]` |
| `GET /changes/:id/report` | The filed notice, Markdown |
| `GET /run` | Saved run only: `restart` (stopped and resumed), `replaced`, `after` (the same question to four desks), `usage`, `leads` (answer ids of the three people the story follows: `contact`, `ask`, `leave`), `meko_extras` (Cloud only: `learnings_listed`, `search_todos[{id, state}]`, `token_records_on_traces`), `against_key`, `next` and `learning` (below) |
| `POST /ask` | `{session, customer{id,name,reach}, agent, day, said}` gives `{id, conclusion, reply, reading, applied}` |
| `POST /changes` | `{id, oldMemory, text, notice, day}` gives `{before, after}` |
| `POST /changes/:id/confirm` | `{who}` |
| `POST /changes/:id/recheck` | `{candidates, checkedNow, alreadyDone, restored, copies}`. Can take minutes. Safe to call again |
| `POST /changes/:id/drafts/:answer` | `{who, decision: approved or rejected, text?}` |
| `POST /changes/:id/replace` | `{who}` gives `{newId, retired[], manual[], stillFound[], sheet, report}` |

A call that needs a person and has no `who` returns 403. Other errors are 400 with `error` in plain English.

## Shapes in `/state`

- `memories[]`: `id, kind (fact, derived, note, document), text, agent, promoted, status (active, retired), day, approved_by, superseded_by, artifact, retired_how`. `day` is `unknown` for a copy we only found later. `note` and `document` rows appear once they are retired.
- `links[]`: `parent, child, how`
- `answers[]`: `id, session, turn, is_last, customer, name, reach, channel, agent, day, said, thread, reading{topic, units[{model, code}], flags[]}, conclusion, per_unit[], reply, message_id, sources[{source, label, kind, shown, applied, text}]`. Count people with `is_last`.
- `changes[]`: `id, old_memory, new_memory, new_text, notice, day, status (proposed, confirmed, checked, replaced), approved_by, report`
- `verdicts[]`: `answer, bucket, old_conclusion, without_conclusion, new_conclusion, why, via, generation, second_reading, draft, draft_by (template, person), draft_status`
- `refusals[]`: `id, what (memory, document), text, agent, day, blocked_by (the withdrawn note), why, use_instead (memory id), conversation`
- `approvals[]`: `what, ref, who, decision, day, note`

`conclusion`: `safe_to_use, stop_using, cannot_tell, no_basis, not_applicable`. `bucket`: `contact, ask, no_change, not_dependent, needs_person`. An answer with no verdict was never shown the old fact. Do not show it as checked.

New memory kinds: `withdrawn` (says a range is gone, why, and which memory to use) and `lesson` (what to ask first). A turn that asked first has `receipt.asked_first: {missing[], because_of (lesson id)}` in its Meko metadata.

`code` is four digits, `9406` for FD 9406.

`against_key`: `customers, right, wrong[{session, group, expected, got}], to_a_person, set_sha256`.
`next`: `lesson{id, ask, of, missing{model, serial code}, askFor[], shared}, customers, left_something_out, asked_first, asked_first_for_nothing, wrote_back, right, people[], old_fact_tries[{by, how, saved, refusal}]`.
`learning` (Cloud): `flagged_by_meko` (a count), `flagged_and_in_ask[]` (the questions), `lesson_listed_in_learnings, replayed_after_sharing`. Do not show Meko's scores or speed.

## Files for the static page

`npm run build` writes both. Neither needs a server.

- `docs/data.json`: what the page needs from the saved run, with `against_key`, `next`, `learning` and `refusals[]`. `heater` holds the parts of an earlier test with a made-up heater that the page still shows.
- `docs/recorded_visit.json`: one real visit to the live desk, `recorded_at, label, ask, change, approve, again, teach, next`, each as the desk returned it, without the key. Show it as `Recorded live visit, 29 December 2026`.
- `docs/recalls.json`: `headline{widened, units_stated_as_added, notices_that_state_it}, counts, covers, remedy_only[], recalls[{number, date, title, url, kinds[], before, after, units_text, units_added, units_basis, earlier{...}}], cases[]`. Say "about 7.6 million": some notices give rounded numbers. Say "in the 32 notices that state it". Never mix these names into the made-up chats.

The rule for any fact kind is `judge(scope, item)`, `changedKinds(before, after)` and `followUp(before, after, item)` in `src/rule.ts`, also in `docs/engine/rule.js`. `cases[]` can be passed straight in.

`day` is the date in the story. Times in traces are when the run really happened.

## Live desk (the Worker)

`https://who-did-we-tell.gdode2080.workers.dev`. POST and JSON, only from the page's own origin. `key` comes back once, from `/ask`, and opens that conversation only. Resting is `429` or `503` with `{resting: true, why}`: `you`, `today`, `total` or `error`. Then use the saved run in the browser and say so.

| Call | Body | Returns |
|---|---|---|
| `/ask` | `{said, label{model, code}}` | As before: `live, day, said, reply, reading, second_reading, conclusion, if_you_own_one{listed, text, url}, notes[], set_aside, conversation, message, key, model, left`. Uses one turn and sets a second one aside |
| `/find` | `{conversation, key}` | As before: `message, said, reply, receipt, trace[]`. 404 means Meko cannot show the turn yet |
| `/change` | `{conversation, key, to, approved: true}` | `already, to, day, new_memory{id, text}, withdrawn{id, text}, old_memory{id, text}, no_longer_seen[], mark, receipt{conversation, message, read_from}, counts{contact, ask, no_change, not_dependent, needs_person}, told, you, people[], sql{text, params, rows, ran_on}`. No turn |
| `/teach` | `{conversation, key, approved: true}` | `lesson{id, text}, asked, of, missing{model, serial code}, waiting[{id, you, name, day, said, missing}], replayed{question, prompt, added}`. `replayed` is Meko's `selflearning_verify`, or null when it could not run. Saves what to ask first, for this visit. No turn. 409 when nobody is under Ask. Calling it twice gives the same lesson |
| `/again` | `{conversation, key}` | The returns desk: `agent, day, said, reply, conclusion, reading, notes[{s, id, kind, shown, applied, text}], withdrawn_for_you[{id, text}], set_aside, found_by, conversation, message`. One turn, the one set aside. Once per visit |
| `/next` | `{conversation, key}` | After `/teach`, the next customer: `said, without_lesson, reply, asked_first, lesson, lesson_from, saved: false`. A real search, a chat that is not saved. No turn |
| `/ready` | `{}` | `{open: true, left}` or `{open: false, why}`. Uses nothing |
| `/approve` | `{conversation, key, approved: true}` | `notice` (Markdown, read back from Meko), `artifact, same_as_sent, counts, told, you`. No turn |
| `/read` | `{kind: products or days, from, product, chats: [{lines[{who, text}], numbers[{kind, value, raw, line}]}]}`, up to six chats | For "Your own chats". `readings[]`, one for each chat or null: `about, asked, items[{model, code, told, toldLine}], doubt`. `saved: false`. Phone numbers and mail addresses are hidden again here. The call gets a model and a counter, not Meko and not the database, and it logs nothing. It has its own share of the model for a day, and 429 when that is gone |

- Order: `/ask`, `/change`, `/approve`, `/again`, with `/teach` before `/again` if you like. `/teach`, `/again` and `/approve` give 409 before `/change`. `/change` works for 12 hours after the question (410 later).
- `to` is a serial code from `9401` to `9612`. `9501` is the real notice, and anything else comes back with `what_if: true`. The first approved code stays. A second `/change` returns the first one with `already: true`, so read `to` from the response.
- No `approved: true` gives 403: a person has to approve.
- `people[]` and `you`: `id, you, name, channel, day, bucket, next, why, via, generation, draft`. `told` counts the visitor: the saved people who had been shown the old fact, and you.
- `notes[].kind` in `/again`: `fact` is the visitor's new fact, `withdrawn` the note about the old one.
- `receipt.read_from` is `Meko`, or `Postgres` when Meko could not show the new turn yet. Say which.
- `/change` with `stream: true` answers in lines of JSON (`application/x-ndjson`), one for each step when it is done: `receipt{read_from, conversation, message}`, `saved{id, text}`, `withdrawn{id, text}`, `found{rows, yours, sql, ran_on}`, and last `done{status, body}` with the whole response. A repeated change skips `saved` and `withdrawn`.
- After `/teach`, `/again` adds `asked_first{missing[], because_of}` when the desk asked before answering, and `lesson_from` (`Meko` or `Postgres`).
- `sql.ran_on` is `YugabyteDB AMP, serverless Postgres`. Show no times.
- `/approve` can be called when `you.draft` is null too. The visitor then has a line in the notice and no message.
- A visitor's facts are deleted after about a day. The chat and the notice stay.

`docs/recalls.json` has `measured`: `ours` and `reread` (`chats, needed_contact_or_question, right, missed, contacted_for_nothing, wrong_kind, to_a_person, calls, tokens`) and `chats[]` (`id, case, said, reply, expected, ours, ours_why, reread, reread_why`). `case` matches `cases[].id`. Label it "Rules from real notices, made-up customers", and name a maker only in a source link.
