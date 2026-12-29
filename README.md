# Who Did We Tell?

**[Open the demo](https://didrod205.github.io/who-did-we-tell/)**. No account, about 90 seconds. **You are the customer.** Ask the store about a heater, get an answer from a live agent on Meko Cloud, widen the recall, and watch the app find you.

**Shared memory spreads an old answer as fast as a right one. When a fact changes, this app finds the people who were already told the old one.**

Four support agents at a home goods store share one Meko datapack. A heater recall covers build weeks 10 to 22, one agent saves that, and all four start telling customers with later heaters "you can keep using it". That was true. Three weeks later the manufacturer extends the recall to week 31. Correcting the memory takes one edit. It does nothing for the people who already have their answer.

The store, products and customers are made up. Nothing is ever sent.

## What is live, and what is saved

- **Live:** your question. A small Worker (`worker/`) opens a Meko conversation, calls `context_search`, lets a model fill in a form about your message twice, applies the rule in code, and saves the answer with its receipt as one turn. When the recall grows, the receipt is read back from Meko, and the same rule places you.
- **Saved:** the 74 other people, recorded on Meko Cloud on 29 December 2026.
- **Limits:** three live questions a day for each visitor, and a daily total, because Meko's Free plan has 1,000 turns for the life of the account. When a limit is reached or something fails, the page says the live desk is resting and uses the saved memory in your browser. The whole path still works.
- **What is kept:** the label and your question, in our Meko account. Only the key handed to your browser opens your conversation. Notes that Meko makes from other visitors' messages are never used in your answer. Visitors are counted by a keyed hash of their address that changes daily. Old counts are deleted when the next day's first question comes in.
- **A message cannot talk the desk into an answer.** The model only fills in a form. If it says "not about safety" and the words say otherwise, a person reads the chat. `test/live.test.ts` has the attempts we tried.

## Recalls really do grow

We went through the US recall record (CPSC, 5,378 notices from January 2010 to 17 December 2026) and found **92 recalls that were widened later**. 32 of those notices say how many units were added: **about 7.6 million** together. The other 60 are not in that number. For example: [dishwashers, date range expanded, 2017](https://www.cpsc.gov/Recalls/2018/BSH-Home-Appliances-Expands-Recall-of-Dishwashers), [minifridges, one more model, 2026](https://www.cpsc.gov/Recalls/2026/Curtis-International-Expands-Recall-of-Frigidaire-brand-Minifridges-Due-to-Fire-and-Burn-Hazards).

How we counted: a script picked 234 notices by their words. Claude read the title, the unit line and the matching sentences of each, and kept a notice only if it says itself that an earlier recall got wider. Repeat announcements were left out. A second count, from titles alone, gives 94. The four notices where the two counts differ are explained in the file. Notices worded differently are missed, and nobody at CPSC has checked the list. Everything is in [data/real_expansions.json](data/real_expansions.json), and `node scripts/real-expansions.mjs` builds it again from the CPSC API.

## What it does

1. **Every answer leaves a receipt.** Which notes the agent got, which one the answer used, and what it told the customer.
2. **It follows the fact to its copies.** The weekly quick sheet an agent wrote from it, the notice document, and a note someone retyped by hand with no link.
3. **It works each answer out again** with the old fact taken away and the new one put in, and sorts people:
   - **Contact**: the answer is different now.
   - **Ask**: we never learned the build week, so we cannot know. One question settles it.
   - **Leave alone**: the answer still holds, or never depended on that fact.
   - **A person reads it**: the check failed or two readings disagree. Never counted as "no problem".
4. **A person approves** the changed fact, each message, and the replacement.
5. **The old fact leaves search, the record stays.** A notice of what changed, who had been told and who approved it is filed as a Meko artifact. The next customer gets the new answer from every desk.
6. **The old fact cannot come back.** A shared note says the range was withdrawn, why, and what replaced it. Before any memory or document is saved, the app compares it with those notes. An agent that retypes the old range, or uploads the old notice again, is stopped, and the try is kept. An agent with an empty database of its own is stopped too, because the note lives in Meko.
7. **The team learns what to ask.** The app counts why people ended up under Ask and proposes one lesson. A person shares it. From then on every desk reads it from shared memory and asks for the missing detail first.

A changed fact can be a range, a list of models, or what is offered. All three run through the same rule in code. [14 real cases from 13 notices](data/cpsc/rules.json) are written out as rules, each with the words it was read from, and 78 checks sit just inside and just outside their edges (`test/real.test.ts`). They are kept apart from the made-up customers.

The model never decides whether a heater is safe. It answers two things code cannot: is this customer asking about safety, and whose heater is this? Code finds the build weeks, applies the range and compares the results. Code also writes every correction: when we spoke, what we said, what changed, one thing to do, and how to reach us.

## Results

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
- Reading every chat again used the same small model (Qwen3-4B) and one prompt, written once and not tuned. A larger model may do better. It took 146 model calls and 62,111 tokens over the two sets. Our second check took 138 calls and 41,936 tokens, after the receipts were already there.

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

The test sets and raw results, with the first bad run included, are in [evidence/](evidence/).

## Run it

**Saved run, no account, no model** (Node 22.18 or newer):

```sh
npm install
npm run replay        # open http://127.0.0.1:7800/
```

The screen is in `docs/`, the same files GitHub Pages serves. Moving the last week runs `src/rule.ts` and `src/reader.ts` in your browser with only the types removed. The model does not run there, so its readings are the saved ones. A test checks that the browser gets every saved result again. After changing those files or the saved run, use `npm run build`.

**Live**, with [open source Meko](https://github.com/yugabyte/meko) and any OpenAI-compatible model:

```sh
export MEKO_URL=http://127.0.0.1:7777/mcp MEKO_TOKEN=$(meko token)
export MODEL_URL=http://127.0.0.1:8080/v1 MODEL_NAME=Qwen3-4B
node src/cli.ts seed --first 20
node src/cli.ts serve
```

**Meko Cloud**: set `MEKO_URL=https://mcp.mekodata.ai/mcp` and `MEKO_TOKEN` to an API key. The saved run was recorded this way, on the Free plan, on 29 December 2026. `src/meko.ts` is the only file that talks to Meko.

The recorded run, with both changes, saved 260 conversation turns, and the Free plan has 1,000 for the life of the account. Try `seed --first 20` first.

**Live desk**: `worker/desk.ts` is plain TypeScript and runs in the tests as it is. `worker/index.ts` adds Cloudflare: Workers AI (Llama 3.3 70B) and one Durable Object that counts. `scripts/seed-live.ts` fills its datapack with the store as it was before the recall grew. Without a desk, `npm run replay` shows the resting path.

**Tests**: `npm test` needs no server. It runs the whole flow against stand-ins, including a run stopped half way.

**YugabyteDB**: set `DATABASE_URL`. [Every push](https://github.com/didrod205/who-did-we-tell/actions/workflows/yugabytedb.yml) starts a YugabyteDB container in GitHub Actions and runs the tables, the recursive query, a stop and a resume on it with 73 customers. The results have to equal those from embedded Postgres. The first try failed: two equal links came back in another order, and we fixed the query. Meko and the model are stand-ins in that test.

## How it uses Meko

| Meko | Here |
|---|---|
| Conversations | One per customer. Each turn carries its receipt, reasoning and plan. One more per change, with every re-check as a turn |
| Context search | Every answer starts with `context_search`. A failed source is recorded as failed, not as empty |
| Memory | The recall fact, the quick sheet, ordinary shop notes |
| Shared memory | A person promotes the recall fact, later its replacement, and the lesson. The withdrawn note is shared with that same approval |
| Knowledge base | Recall notices, care rules, returns policy. The outdated notice is removed with the old fact, and a second upload of it is refused |
| Traces | Meko's own log of each search sits beside our receipt in the "why did we say that" page |
| Artifacts | The weekly quick sheet and the filed notice |
| Resume | Each re-check is saved to Meko before the next starts. If the run stops and Postgres loses the results, it reads them back and carries on. In the saved run 8 of 10 came back and 2 were checked again, with nothing stored twice |
| Token usage (Cloud) | Each real model call is recorded on the trace of the turn it was for |
| Learnings, self-learning (Cloud) | Our proposed lesson showed up in Meko's Learnings list before a person shared it. Self-learning had flagged 26 searches as short of context, and 5 of them were questions from our own Ask group. After sharing the lesson, the app replayed 3 of those 5 with `selflearning_verify` |
| Postgres | Which answer rested on which memory. One recursive query goes from a changed fact to every person who heard it |

The links live in embedded Postgres (PGlite) unless `DATABASE_URL` points somewhere else. Tested on YugabyteDB in CI. The hosted demo uses embedded Postgres: open source Meko has no Postgres of its own, and our Free Cloud account was given no connection string for the one its docs describe.

Two things we changed after trying Cloud:

- Cloud saves notes of its own from what customers write. Those came back in searches for other customers. The app sets them aside, so one person's details do not reach another person's answer, and the receipt says how many.
- A promoted memory came back from `knowledgebase_search` but not from `context_search`, so on Cloud the app asks both. If a safety question still brings up no recall, it looks once more by subject before saying there is no record.

## Limits

- The store's notes are read by a small parser: models, one range of build weeks in one year, and what is offered. The real notices, with other date codes, serial numbers and marks, were written out as rules by hand.
- A retyped copy is found, and an old range is refused, only if it states the same model and range in words the parser knows.
- If a server refuses to remove a promoted memory, the app lists it for a person, and its own agents skip it. On Cloud it was removed.
- The three people the story follows are in the demo set. One of them, the caller with the heater in her baby's room, was written for the demo and is not in any score.
- Customers told outside these conversations cannot be found.

Idea, code, copy and tests were made by Claude (AI agent). Entrant: Kyoungchan Yang. Apache 2.0. Fonts in `docs/fonts` are IBM Plex, under the SIL Open Font License.
