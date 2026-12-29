# API

Base: `http://127.0.0.1:7800/api`. JSON unless noted. GET is the same live and from a saved run. In a saved run every POST returns 409.

Every GET that returns an object of ours carries `mode` (`saved` or `live`) and `label` (`Saved run` or `Live`). Show the label on screen.

| Call | Returns |
|---|---|
| `GET /mode` | `mode, label, model, database, made_up`; a saved run adds `recorded_at, meko` |
| `GET /state?stage=` | The whole picture. Saved stages: `told`, `proposed`, `checked`, `replaced`. Live ignores `stage` |
| `GET /answers/:id/story` | One decision on one page: `customer, conclusion, bucket, receipt_found, steps[{title, text, proof}]` |
| `GET /answers/:id/trace` | Meko's own log: `[{tool, agent, ok, memories, knowledge, steps, at}]` |
| `GET /changes/:id/report` | The filed notice, Markdown |
| `GET /run` | Saved run only: `restart` (stopped and resumed), `replaced`, `after` (the same question to four desks), `usage`, `leads` (answer ids of the three people the story follows: `contact`, `ask`, `leave`), `meko_extras` (Cloud only: `learnings_listed`, `search_todos[{id, state}]`, `token_records_on_traces`) |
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
- `approvals[]`: `what, ref, who, decision, day, note`

`conclusion`: `safe_to_use, stop_using, cannot_tell, no_basis, not_applicable`. `bucket`: `contact, ask, no_change, not_dependent, needs_person`. An answer with no verdict was never shown the old fact. Do not show it as checked.

`day` is the date in the story. Times in traces are when the run really happened.
