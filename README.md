# Who Did We Tell?

**When a fact your AI agents share changes, this app finds the people who were already told the old one.**

**[Open the demo](https://didrod205.github.io/who-did-we-tell/)**. No account, about 90 seconds. You are the customer: ask, see the recall expand, get found, approve your own message, and ask another desk.

| Judging criterion | What to look at |
|---|---|
| Use of Meko | Your question, your change, your notice and the second desk's answer are real Meko calls. [Ask something](https://didrod205.github.io/who-did-we-tell/#ask), then open the ids on each step. Then [what Meko does here](https://didrod205.github.io/who-did-we-tell/#how/meko) and [`worker/desk.ts`](worker/desk.ts) |
| Impact and usefulness | The recall in the demo is real, and so is its expansion two years later. [92 US recalls were widened after the first notice](https://didrod205.github.io/who-did-we-tell/#how/real). Fixing the shared memory does not reach the people who already have an answer |
| Technical execution | [The saved run against answers fixed before it, and two earlier tests](https://didrod205.github.io/who-did-we-tell/#how/measured), with the numbers that go against us. [One recursive query](https://didrod205.github.io/who-did-we-tell/#how/database) on YugabyteDB AMP finds everyone |
| Innovation | It does not message everyone who heard the old fact. It works each answer out again and sorts people into contact, ask, leave alone, and a person reads it ([`src/rule.ts`](src/rule.ts)) |
| Presentation | [The demo](https://didrod205.github.io/who-did-we-tell/) has four steps, and you are in it from the first to the last |

**What is real and what is made up.** The recall is real: its dates, models, serial codes, numbers and remedy come from CPSC notices [16-003](https://www.cpsc.gov/Recalls/2015/bsh-home-appliances-recalls-dishwashers) and [18-013](https://www.cpsc.gov/Recalls/2018/BSH-Home-Appliances-Expands-Recall-of-Dishwashers). The store (Quaymont Home), its four support agents, its customers and everything they say are made up, and nothing is ever sent. If you own one of these dishwashers, go by the CPSC notice and not by this demo.

**The story.** In October 2015 a recall covers about 149,000 dishwashers in the US. One agent saves its models and serial codes in a shared Meko datapack, and all four desks answer from it. Customers whose code is later are told "not in recall 16-003". That is what the notice says, so it is right. In October 2017 the recall is expanded by about 408,000 dishwashers: some models that were already in it now run to serial code FD 9501, and more models are added. Correcting the memory takes one edit. It does nothing for the people who already have their answer.

## What is live, and what is saved

- **Live, your question.** A small Worker (`worker/`) opens a Meko conversation, calls `context_search`, lets a model fill in a form about your message twice, applies the rule in code, and saves the answer with its receipt as one turn. 
- **Live, your change.** You approve the real new range, or move its end to try a what-if, which is labelled as yours. The Worker saves your new fact in Meko and a note that the old one is withdrawn, for you only. One recursive query on YugabyteDB AMP finds every answer that rested on the old fact, yours included, and the rule runs again for each. Each step shows up on the page when it is done, with the SQL and the ids.
- **Live, your approval.** You approve the message written for you, and the notice is filed as a Meko artifact with your line in it, then read back.
- **Live, another desk.** The returns agent gets your question again. It runs its own `context_search`, leaves out what was withdrawn for you, and answers from the fact you saved.
- **Live, your lesson.** If your chat ended without a label, you see why nobody could tell you, and you can share one lesson: ask for the model and the serial code first. The returns agent reads it and asks before it answers. What it says after you give the label is worked out in your browser by the same rule, to save turns, and the page says so.
- **Live, for everyone.** Some of the other customers never gave a label. Approve the lesson, Meko's `selflearning_verify` runs a saved question again, and the next customer is asked first. That last chat is a real search and is not saved, to spare turns.
- **Saved:** the 74 other people, recorded on Meko Cloud on 29 December 2026.
- **Limits:** in judging week, three visits a day for each address and 40 a day in all, 125 over the week. A visit can use two of the 1,000 turns Meko's Free plan has for the life of the account, and both are set aside when it starts (`worker/limits.ts`). When a limit is reached or something fails, the page says so and carries on with the saved memory in your browser. You can also watch a recorded live visit: one real visit from 29 December 2026, kept as the desk returned it, ids and SQL included (`docs/recorded_visit.json`).
- **What is kept:** the label and your question, in our Meko account. Only the key handed to your browser opens your conversation. The facts and the lesson you save are deleted from Meko and Postgres about a day later, the chat and the filed notice stay. Notes that Meko makes from other visitors' messages, and facts other visitors saved, are never used in your answer. Visitors are counted by a keyed hash of their address that changes daily. Old counts are deleted when the next day's first question comes in.
- **A message cannot talk the desk into an answer.** The model only fills in a form. If it says "not about safety" and the words say otherwise, a person reads the chat. `test/live.test.ts` has the attempts we tried.

## Recalls really do grow

We went through the US recall record (CPSC, 5,378 notices from January 2010 to 17 December 2026) and found **92 recalls that were widened later**. 32 of those notices say how many units were added: **about 7.6 million** together. The other 60 are not in that number. The one in this demo is among them. Another: [minifridges, one more model, 2026](https://www.cpsc.gov/Recalls/2026/Curtis-International-Expands-Recall-of-Frigidaire-brand-Minifridges-Due-to-Fire-and-Burn-Hazards).

How we counted: a script picked 234 notices by their words. Claude read the title, the unit line and the matching sentences of each, and kept a notice only if it says itself that an earlier recall got wider. Repeat announcements were left out. A second count, from titles alone, gives 94. The four notices where the two counts differ are explained in the file. Notices worded differently are missed, and nobody at CPSC has checked the list. Everything is in [data/real_expansions.json](data/real_expansions.json), and `node scripts/real-expansions.mjs` builds it again from the CPSC API.

## What it does

1. **Every answer leaves a receipt.** Which notes the agent got, which one the answer used, and what it told the customer.
2. **It follows the fact to its copies.** The quick sheet an agent wrote from it, the notice document, and a note someone retyped by hand with no link.
3. **It works each answer out again** with the old fact taken away and the new one put in, and sorts people:
   - **Contact**: the answer is different now.
   - **Ask**: we never learned the model or the serial code, so we cannot know. One question settles it.
   - **Leave alone**: the answer still holds, or never depended on that fact.
   - **A person reads it**: the check failed or two readings disagree. Never counted as "no problem".
4. **A person approves** the changed fact, each message, and the replacement.
5. **The old fact leaves search, the record stays.** A notice of what changed, who had been told and who approved it is filed as a Meko artifact. The next customer gets the new answer from every desk.
6. **The old fact cannot come back.** A shared note says the range was withdrawn, why, and what replaced it. Before any memory or document is saved, the app compares it with those notes. An agent that retypes the old range, or uploads the old notice again, is stopped, and the try is kept. An agent with an empty database of its own is stopped too, because the note lives in Meko.
7. **The team learns what to ask.** The app counts why people ended up under Ask and proposes one lesson. A person shares it. From then on every desk reads it from shared memory and asks for the missing detail first.

A changed fact can be a range, a list of models, or what is offered. All three run through the same rule in code. [14 real cases from 13 notices](data/cpsc/rules.json) are written out as rules, each with the words it was read from, and 78 checks sit just inside and just outside their edges (`test/real.test.ts`). They are kept apart from the made-up customers.

The model never decides who is in the recall. It answers two things code cannot: is this customer asking about safety, and whose dishwasher is this? Code finds the models and serial codes, applies the range and compares the results. Code also writes every correction: when we spoke, what we said, what changed, one thing to do, and how to reach us.

## Results

### The saved run, against answers fixed before it

74 made-up customers and the real recall, run once on Meko Cloud on 29 December 2026 with a small model (Qwen3-4B). The customers and the right result for each were written and hashed first (`data/demo_set.json`).

| | |
|---|---:|
| Ended where the answer key said | 70 of 74 |
| Handed to a person, because the two readings disagreed | 3 |
| Asked for a serial code she had already given | 1 |
| The six customers after the lesson, as expected | 6 of 6 |

- One of the 3 should have been contacted: a customer with two dishwashers, one of them newly in the recall. That chat waits for a person.
- In another of the 3, the small model took a recall question for a returns question, and its reply said the dishwasher "is affected" because of the day it was bought. No notice says that. It is why such a chat goes to a person.
- The one who was asked again is Rosa Birch, who had FD 9502 on the label of her daughter's dishwasher. The page was going to follow her as the person to leave alone. After the run we changed that to Dov Dunmore, who has the same code and was read correctly. The customers, the key and the results were not touched.
- We ran the same set once on a local Meko before this, with the same 70 of 74.
- Four of the six late customers left something out. All four were asked for it first, and we had decided before the run that three would write back.

The two tests below came earlier. The second used a made-up heater, before the demo moved to a real recall. We kept both as results and did not run them again.

### Rules from real recalls, made-up customers

The 14 real cases above, six invented chats for each: just inside the part that was added, outside it, something missing, off topic, and one that names someone else's product. 84 chats, 43 of which need a message or a question. The right results came from the rule and were fixed before any model read a chat. Both ways use the same large model (Llama 3.3 70B).

| | Needs a message, left alone | Contacted for nothing | Wrong kind of message | Handed to a person | Right | Model calls | Tokens |
|---|---:|---:|---:|---:|---:|---:|---:|
| The large model reads every chat again with both notices | 3 of 43 | 16 | 3 | 0 | 62 of 84 | 84 | 28,526 |
| **Who Did We Tell? Read twice, then the rule** | **0 of 43** | **2** | 0 | 3 | **79 of 84** | 168 | 41,855 |

- Our way costs more calls and tokens here, because it reads each chat twice. What it buys is the rule in code. The large model, going by the reasons it wrote, often had the right number and then placed it on the wrong side of a range.
- Our two needless questions have one cause. In "a friend rides one ending in 4202000, mine ends in 4200000" the reader gave the shared model name to the friend. We left it as it is, because changing the reader after seeing the result would be fitting it to the test.
- This was one run, with one prompt for the large model, not tuned. Claude wrote the chats, the reader and the prompt. The makers' names are left out of the chats, and the notices are linked from [data/real_expansions.json](data/real_expansions.json). Every chat and both results are in [data/real_measure.json](data/real_measure.json).

### An earlier test: a made-up heater, a small model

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
- Reading every chat again used the same small model (Qwen3-4B) and one prompt, written once and not tuned. For a large model, see the table above. It took 146 model calls and 62,111 tokens over the two sets. Our second check took 138 calls and 41,936 tokens, after the receipts were already there.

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

The screen is in `docs/`, the same files GitHub Pages serves. Moving the end of the range runs `src/rule.ts` and `src/reader.ts` in your browser with only the types removed. The model does not run there, so its readings are the saved ones. A test checks that the browser gets every saved result again. After changing those files or the saved run, use `npm run build`.

**Live**, with [open source Meko](https://github.com/yugabyte/meko) and any OpenAI-compatible model:

```sh
export MEKO_URL=http://127.0.0.1:7777/mcp MEKO_TOKEN=$(meko token)
export MODEL_URL=http://127.0.0.1:8080/v1 MODEL_NAME=Qwen3-4B
node src/cli.ts seed --first 20
node src/cli.ts serve
```

**Meko Cloud**: set `MEKO_URL=https://mcp.mekodata.ai/mcp` and `MEKO_TOKEN` to an API key. The saved run was recorded this way, on the Free plan, on 29 December 2026. `src/meko.ts` is the only file that talks to Meko.

The recorded run saved 176 conversation turns, and the Free plan has 1,000 for the life of the account. Try `seed --first 20` first.

**Live desk**: `worker/desk.ts` is plain TypeScript and runs in the tests as it is. `worker/index.ts` adds Cloudflare: Workers AI (Llama 3.3 70B), one Durable Object that counts, the database, and an hourly job. `scripts/seed-live.ts` fills its datapack with the store as it was before the recall grew, `scripts/seed-desk-db.ts` makes its tables, and `npm run worker` bundles it. Without a desk, `npm run replay` shows the resting path.

**Tests**: `npm test` needs no server. It runs the whole flow against stand-ins, including a run stopped half way.

**YugabyteDB**: set `DATABASE_URL`. [Every push](https://github.com/didrod205/who-did-we-tell/actions/workflows/yugabytedb.yml) starts a YugabyteDB container in GitHub Actions and runs the tables, the recursive query, a stop and a resume on it with the 74 customers of the demo. The results have to equal those from embedded Postgres. The first try failed: two equal links came back in another order, and we fixed the query. Meko and the model are stand-ins in that test. The live desk's own tables, query and access rules run there too.

**YugabyteDB AMP**: the live desk uses a free serverless Postgres cluster there (PostgreSQL 19). Its certificate is signed by the service's own authority, which Workers' built-in TLS does not accept, so `worker/pgsocket.ts` runs the handshake in JavaScript with [subtls](https://github.com/jawj/subtls), which its author calls a proof of concept. It accepts that one authority and that host name. We checked that a wrong authority and a wrong name are both refused. The cluster takes connections from any address, because Workers have no fixed one. It holds only made-up customers, visitors' questions, and a login that can touch five tables and one function.

## How it uses Meko

| Meko | Here |
|---|---|
| Conversations | One per customer. Each turn carries its receipt, reasoning and plan. One more per change, with every re-check as a turn |
| Context search | Every answer starts with `context_search`. A failed source is recorded as failed, not as empty |
| Memory | The recall fact, the quick sheet, ordinary shop notes |
| Shared memory | A person promotes the recall fact, later its replacement, and the lesson. The withdrawn note is shared with that same approval |
| Knowledge base | Recall notices, care rules, returns policy. The outdated notice is removed with the old fact, and a second upload of it is refused |
| Traces | Meko's own log of each search sits beside our receipt in the "why did we say that" page |
| Artifacts | The quick sheet and the filed notice |
| Resume | Each re-check is saved to Meko before the next starts. If the run stops and Postgres loses the results, it reads them back and carries on. This run stopped after 10 on purpose. 5 came back from Meko, and the rest were checked again |
| Token usage (Cloud) | Each real model call is recorded on the trace of the turn it was for |
| Learnings, self-learning (Cloud) | Our proposed lesson showed up in Meko's Learnings list before a person shared it. Self-learning had flagged 57 searches as short of context, and 13 of them were questions from our own Ask group. After sharing the lesson, the app replayed 3 of those 13 with `selflearning_verify`. On the live desk, sharing the lesson replays one saved question with `selflearning_verify` |
| Postgres (YugabyteDB AMP on the live desk) | Which answer rested on which memory. One recursive query goes from a changed fact to every person who heard it. Row level security shows a visitor the shared rows and their own |

The live desk keeps its links on YugabyteDB AMP. The saved run and `npm test` use embedded Postgres (PGlite) unless `DATABASE_URL` points somewhere else. We made our own AMP cluster because our Free Meko account was given no connection string for the database its docs describe.

**Keeping visitors apart.** Meko's docs say a search covers all agents under one key, and `agent_id` only records who wrote a memory. So a visitor's facts are saved under an agent name made for that visitor, and the desk uses a hit only if the name matches and Postgres lists its id for that visitor. If the new fact does not come back from `context_search`, the desk asks `memory_search` with `run_id`, which Meko limits to that conversation. In version 3 we ran two visitors at the same time on the live desk with different ranges. Neither the other's fact, range nor id showed up in the second one's three responses.

Two things we changed after trying Cloud:

- Cloud saves notes of its own from what customers write. Those came back in searches for other customers. The app sets them aside, so one person's details do not reach another person's answer, and the receipt says how many.
- A promoted memory came back from `knowledgebase_search` but not from `context_search`, so on Cloud the app asks both. If a safety question still brings up no recall, it looks once more by subject before saying there is no record.

## Limits

- The store's notes are read by a small parser: groups of models, each with one run of serial codes. The two CPSC tables were typed in by hand and shortened to the start of each model number. A model that begins with 630 uses another kind of serial number, so those customers are sent to the notice. For other real notices, `src/items.ts` reads dates, months, serial numbers, VIN endings, marks and lists of models from what a customer writes. Those too were turned into rules by hand.
- A retyped copy is found, and an old range is refused, only if it states the same models and codes in a form the parser knows.
- If a server refuses to remove a promoted memory, the app lists it for a person, and its own agents skip it. On Cloud it was removed.
- The three people the story follows were written for the demo. They are among the 74.
- CPSC does not say how to read a serial code as a date. That FD 9406 means June 2014 is our reading, from the manufacturing dates and the codes in the first notice. The rule compares codes and does not depend on it.
- The live desk depends on a free database cluster. On 29 December connections from the Worker to it timed out for about 40 seconds, and we do not know why. The Worker now tries to connect three times. If that fails, the page uses the saved memory and says so.
- Customers told outside these conversations cannot be found.

Idea, code, copy and tests were made by Claude (AI agent). Entrant: Kyoungchan Yang. Apache 2.0. Fonts in `docs/fonts` are IBM Plex, under the SIL Open Font License.
