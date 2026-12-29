# Evidence

Claude wrote the customers, the right answers and the app. Each set was written and hashed before it was run (`sets/SHA256SUMS`, `sets/FIXED_AT.txt`). Running times are left out.

| Run | What it is | Should hear, not reached (of 32) | Contacted for nothing | Handed to a person | Matches the written answer |
|---|---|---:|---:|---:|---:|
| run_a1 | First run, with faults | 9 | 2 | 30 | 18 of 73 |
| run_b1 | After the fixes, on a set not seen before | 0 | 0 | 2 | 71 of 73 |
| run_c1 | After improving how rewritten notes are followed, on a set not seen before | 0 | 0 | 7 | 66 of 73 |
| run_a2, run_b2, run_c2 | The three sets again with the finished code. Saved model replies were used again | 0 / 0 / 0 | 0 / 0 / 0 | 2 / 2 / 7 | 71 / 71 / 66 |
| run_b3, run_c3 | Again after the Meko Cloud changes and the fixed message wording. Saved model replies were used again | 0 / 0 | 0 / 0 | 2 / 7 | 71 / 66 |

| run_b4, run_c4 | Again with version 2. Our numbers did not move. Adds the comparison where the same model reads every chat again. Saved model replies were used again where the question was the same | 0 / 0 | 0 / 0 | 2 / 7 | 71 / 66 |

The table in the main README adds run_b4 and run_c4. In the reading-again comparison, `reread` in each result lists every wrong case (42 and 40 of 73 matched the written answer), and `model_use` counts the calls and tokens.

**run_real1** uses the rules of 14 real recall changes with 84 made-up chats (`sets/set_real.json`). `ours` and `reread` list every chat with the result and the reason. It is the first and only full run. A trial of the first six chats came just before it, and nothing was changed after either.

**run_learn1** is the lesson test: set C, then the 40 customers of `sets/set_second.json`, once with the lesson shared and once without. `result.json` has both, with every wrong case. It is the first run of that set. A rehearsal and then the Meko Cloud run in `../data` used the same 40 after the demo set, with the lesson shared. Both left 3 under Ask, 10 under contact and 5 for a person, as here.

What went wrong in run_a1: the notice document still held the old range, so the old fact had not really been taken away. The model was also asked to copy build weeks, which it did badly. Code does that now.

Each folder has `result.json` (scores and the ids behind them) and `state.json` (every answer, receipt and result). All of the sets here are about a made-up heater or the 14 real cases, from before the demo moved to the real dishwasher recall. The saved run in `../data` is a separate set of 74 people about that recall, with its own answer key.
