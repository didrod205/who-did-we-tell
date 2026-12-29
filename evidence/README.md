# Evidence

Claude wrote the customers, the right answers and the app. Each set was written and hashed before it was run (`sets/SHA256SUMS`, `sets/FIXED_AT.txt`). Running times are left out.

| Run | What it is | Should hear, not reached (of 32) | Contacted for nothing | Handed to a person | Matches the written answer |
|---|---|---:|---:|---:|---:|
| run_a1 | First run, with faults | 9 | 2 | 30 | 18 of 73 |
| run_b1 | After the fixes, on a set not seen before | 0 | 0 | 2 | 71 of 73 |
| run_c1 | After improving how rewritten notes are followed, on a set not seen before | 0 | 0 | 7 | 66 of 73 |
| run_a2, run_b2, run_c2 | The three sets again with the finished code. Saved model replies were used again | 0 / 0 / 0 | 0 / 0 / 0 | 2 / 2 / 7 | 71 / 71 / 66 |
| run_b3, run_c3 | Again after the Meko Cloud changes and the fixed message wording. Saved model replies were used again | 0 / 0 | 0 / 0 | 2 / 7 | 71 / 66 |

The table in the main README adds run_b2 and run_c2. run_b3 and run_c3 give the same numbers.

What went wrong in run_a1: the notice document still held the old range, so the old fact had not really been taken away. The model was also asked to copy build weeks, which it did badly. Code does that now.

Each folder has `result.json` (scores and the ids behind them) and `state.json` (every answer, receipt and result). The saved run in `../data` is a separate demo set of 74 people. It is not a score.
