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

The table under "An earlier test" below adds run_b4 and run_c4. In the reading-again comparison, `reread` in each result lists every wrong case (42 and 40 of 73 matched the written answer), and `model_use` counts the calls and tokens.

**run_real1** uses the rules of 14 real recall changes with 84 made-up chats (`sets/set_real.json`). `ours` and `reread` list every chat with the result and the reason. It is the first and only full run. A trial of the first six chats came just before it, and nothing was changed after either.

**run_learn1** is the lesson test: set C, then the 40 customers of `sets/set_second.json`, once with the lesson shared and once without. `result.json` has both, with every wrong case. It is the first run of that set. A rehearsal and then the Meko Cloud run in `../data` used the same 40 after the demo set, with the lesson shared. Both left 3 under Ask, 10 under contact and 5 for a person, as here.

What went wrong in run_a1: the notice document still held the old range, so the old fact had not really been taken away. The model was also asked to copy build weeks, which it did badly. Code does that now.

Each folder has `result.json` (scores and the ids behind them) and `state.json` (every answer, receipt and result). All of the sets here are about a made-up heater or the 14 real cases, from before the demo moved to the real dishwasher recall. The saved run in `../data` is a separate set of 74 people about that recall, with its own answer key.

## Rough chats, for "Your own chats"

| Run | Set | Right | Should hear, left alone | Contacted for nothing | Handed to a person |
|---|---|---:|---:|---:|---:|
| run_own1 | `set_own_rough.json`, 30 chats by Claude, first run | 30 of 30 | 0 of 20 | 0 | 1, rightly |
| run_own2 | `set_own_written.json`, 20 chats by Mistral Small 3.1, first run | 15 of 20 | 0 of 12 | 0 | 3 |
| run_own2b | The same 20 after four fixes. Not a fresh test | 19 of 20 | 0 of 12 | 0 | 1 |

- Claude wrote the first set and also the code that reads it, so 30 of 30 says little. In the second set Claude wrote one line about each chat and the right result. Another model wrote every word, and none was changed or left out.
- In the first run of the second set, three chats went to a person who was not needed and two customers would have got a question in place of a message.
- One of the four fixes was a real fault: "not safe to use" was read as "safe to use". The others: 5 typed for S in a model, "on the 9th" without a month, and one store line about two models.
- The first set was started once before, while the new version was still spreading. It stopped with an error before any result was shown.
- Every result has the chat, the lines it rests on and what the model answered. Model: Llama 3.3 70B on Workers AI, one reading for each chat code was unsure about. `node scripts/measure-own.ts set_own_rough out.json` runs it again.

## An earlier test: a made-up heater, a small model

Two test sets of 73 made-up customers each. The customers and the right answer for each were written and hashed before any run. A first set was used to fix the app and is not counted here. In each set, 32 people should hear from the store.

| | Should hear, not reached | Contacted for nothing | Handed to a person |
|---|---:|---:|---:|
| Search the chats for "heater", "recall" or the model number | 0 of 64 | 68 | |
| Search for the model number and "recall" | 0 of 64 | 50 | |
| Everyone whose answer was shown the old fact | 0 of 64 | 74 | |
| The same model reads every chat again with both notices | 13 of 64 | 43 | |
| **Who Did We Tell?** | **0 of 64** | **0** | **9** |

- Of the 64, 57 were found directly. The other 7 are among the 9 handed to a person, because the two readings disagreed.
- 24 of the 57 are "ask", not "contact". A word search cannot tell those apart.
- Word search misses nobody here. Its cost is the extra messages, and that it cannot say what to write.
- Reading every chat again used the same small model (Qwen3-4B) and one prompt, written once and not tuned. For a large model, see [the test on real rules](../docs/details.md#14-real-recalls-as-rules). It took 146 model calls and 62,111 tokens over the two sets. Our second check took 138 calls and 41,936 tokens, after the receipts were already there.

**Does the lesson help?** After the first change, 40 more made-up customers write in, and then the range moves again. Same customers, with and without the shared lesson:

| At the second change | Lesson not shared | Lesson shared |
|---|---:|---:|
| Left under Ask | 13 | **3** |
| Contact | 6 | 10 |
| Leave alone | 16 | 22 |
| Handed to a person | 5 | 5 |

- 14 of the 40 left something out. We decided before the run that 10 of them would write back if asked, so the size of the drop rests on that assumption. What the run shows is that the desks asked 13 of those 14.
- It also asked 4 people for a build week they had already given. All four used the same sentence, "Checking for my aunt", and the model took the week for someone else's. The second reading disagreed, so all four went to a person.
- We wrote both the customers and the app, so real chats will be messier. One made-up product, English only.
