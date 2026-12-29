# API

Base: `http://127.0.0.1:7800/api`. JSON unless noted. GET is the same live and from a saved run. In a saved run every POST returns 409.

Every GET that returns an object of ours carries `mode` (`saved` or `live`) and `label` (`Saved run` or `Live`). Show the label on screen.

| Call | Returns |
|---|---|
| `GET /mode` | `mode, label, model, database, made_up`; a saved run adds `recorded_at, meko` |
| `GET /state?stage=` | The whole picture. Saved stages, in story order: `told`, `proposed`, `checked`, `replaced`, `returned` (the old range was tried again and refused), `second` (40 more customers, second change checked). Live ignores `stage` |
| `GET /answers/:id/story` | One decision on one page: `customer, conclusion, bucket, receipt_found, steps[{title, text, proof}]` |
| `GET /answers/:id/trace` | Meko's own log: `[{tool, agent, ok, memories, knowledge, steps, at}]` |
| `GET /changes/:id/report` | The filed notice, Markdown |
| `GET /run` | Saved run only: `restart` (stopped and resumed), `replaced`, `after` (the same question to four desks), `usage`, `leads` (answer ids of the three people the story follows: `contact`, `ask`, `leave`), `meko_extras` (Cloud only: `learnings_listed`, `search_todos[{id, state}]`, `token_records_on_traces`), `second` and `learning` (below) |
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
- `answers[]`: `id, session, turn, is_last, customer, name, reach, channel, agent, day, said, thread, reading{topic, units[{model, code{year, week}}], flags[]}, conclusion, per_unit[], reply, message_id, sources[{source, label, kind, shown, applied, text}]`. Count people with `is_last`.
- `changes[]`: `id, old_memory, new_memory, new_text, notice, day, status (proposed, confirmed, checked, replaced), approved_by, report`
- `verdicts[]`: `answer, bucket, old_conclusion, without_conclusion, new_conclusion, why, via, generation, second_reading, draft, draft_by (template, person), draft_status`
- `refusals[]`: `id, what (memory, document), text, agent, day, blocked_by (the withdrawn note), why, use_instead (memory id), conversation`
- `approvals[]`: `what, ref, who, decision, day, note`

`conclusion`: `safe_to_use, stop_using, cannot_tell, no_basis, not_applicable`. `bucket`: `contact, ask, no_change, not_dependent, needs_person`. An answer with no verdict was never shown the old fact. Do not show it as checked.

New memory kinds: `withdrawn` (says a range is gone, why, and which memory to use) and `lesson` (what to ask first). A turn that asked first has `receipt.asked_first: {missing[], because_of (lesson id)}` in its Meko metadata.

`second`: `change, lesson{id, ask, of, missing{model, build week}, askFor[], shared}, customers, left_something_out, asked_first, asked_first_for_nothing, wrote_back, results{bucket: n}, right, wrong[], rows[], old_fact_tries[{by, how, saved, refusal}]`.
`learning` (Cloud): `flagged_by_meko` (a count), `flagged_and_in_ask[]` (the questions), `lesson_listed_in_learnings, replayed_after_sharing`. Do not show Meko's scores or speed.

## Files for the static page

`npm run build` writes both. Neither needs a server.

- `docs/data.json`: as before, plus `withdrawn` (the note), `refusals[]`, `learning`, and `second` with `lesson_text, new_fact, people[{session, name, channel, day, asked_first, wrote_back, expected, bucket, why, draft, turns[{id, said, reply}]}]`. This run had the lesson on. The run without it is in `evidence/run_learn1/result.json` under `lesson_not_shared` (13 under Ask, against 3).
- `docs/recalls.json`: `headline{widened, units_stated_as_added, notices_that_state_it}, counts, covers, remedy_only[], recalls[{number, date, title, url, kinds[], before, after, units_text, units_added, units_basis, earlier{...}}], cases[]`. Say "about 7.6 million": some notices give rounded numbers. Say "in the 32 notices that state it". Never mix these names into the made-up chats.

The rule for any fact kind is `judge(scope, item)`, `changedKinds(before, after)` and `followUp(before, after, item)` in `src/rule.ts`, also in `docs/engine/rule.js`. `cases[]` can be passed straight in.

`day` is the date in the story. Times in traces are when the run really happened.
