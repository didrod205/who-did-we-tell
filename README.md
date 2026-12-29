# Who Did We Tell?

**[Open the demo](https://didrod205.github.io/who-did-we-tell/)**. No account, about 90 seconds. It replays a saved run, and you can move the recall's last week yourself.

**Shared memory spreads an old answer as fast as a right one. When a fact changes, this app finds the people who were already told the old one.**

Four support agents at a home goods store share one Meko datapack. A heater recall covers build weeks 10 to 22, one agent saves that, and all four start telling customers with later heaters "you can keep using it". That was true. Three weeks later the manufacturer extends the recall to week 31. Correcting the memory takes one edit. It does nothing for the people who already have their answer.

The store, products and customers are made up. Nothing is ever sent. Recalls that grow later do happen: [dishwashers, date range expanded, 2017](https://www.cpsc.gov/Recalls/2018/BSH-Home-Appliances-Expands-Recall-of-Dishwashers), [minifridges, one more model, 2026](https://www.cpsc.gov/Recalls/2026/Curtis-International-Expands-Recall-of-Frigidaire-brand-Minifridges-Due-to-Fire-and-Burn-Hazards).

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

The model never decides whether a heater is safe. It answers two things code cannot: is this customer asking about safety, and whose heater is this? Code finds the build weeks, applies the range and compares the results. Code also writes every correction: when we spoke, what we said, what changed, one thing to do, and how to reach us.

## Results

Two test sets of 73 made-up customers each. The customers and the right answer for each were written and hashed before any run. A first set was used to fix the app and is not counted here. In each set, 32 people should hear from the store.

| | Should hear, not reached | Contacted for nothing | Handed to a person |
|---|---:|---:|---:|
| Search the chats for "heater", "recall" or the model number | 0 of 64 | 68 | |
| Search for the model number and "recall" | 0 of 64 | 50 | |
| Everyone whose answer was shown the old fact | 0 of 64 | 74 | |
| **Who Did We Tell?** | **0 of 64** | **0** | **9** |

- Of the 64, 57 were found directly. The other 7 are among the 9 handed to a person, because the two readings disagreed.
- 24 of the 57 are "ask", not "contact". A word search cannot tell those apart.
- Word search misses nobody here. Its cost is the extra messages, and that it cannot say what to write.
- We wrote both the customers and the app, so real chats will be messier. One product, one kind of fact, English only.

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

A full run saves about 160 conversation turns, and the Free plan has 1,000 for the life of the account. Try `seed --first 20` first.

**Tests**: `npm test` needs no server. It runs the whole flow against stand-ins, including a run stopped half way.

## How it uses Meko

| Meko | Here |
|---|---|
| Conversations | One per customer. Each turn carries its receipt, reasoning and plan. One more per change, with every re-check as a turn |
| Context search | Every answer starts with `context_search`. A failed source is recorded as failed, not as empty |
| Memory | The recall fact, the quick sheet, ordinary shop notes |
| Shared memory | A person promotes the recall fact, and later its replacement |
| Knowledge base | Recall notices, care rules, returns policy. The outdated notice is removed with the old fact |
| Traces | Meko's own log of each search sits beside our receipt in the "why did we say that" page |
| Artifacts | The weekly quick sheet and the filed notice |
| Resume | Each re-check is saved to Meko before the next starts. If the run stops and Postgres loses the results, it reads them back and carries on. In the saved run 7 of 10 came back and 3 were checked again, with nothing stored twice |
| Token usage (Cloud) | Each real model call is recorded on the trace of the turn it was for |
| Learnings, self-learning (Cloud) | The app reads both lists into the saved run. Sharing a memory stays a person's decision |
| Postgres | Which answer rested on which memory. One recursive query goes from a changed fact to every person who heard it |

The links live in embedded Postgres (PGlite) unless `DATABASE_URL` points somewhere else. Open source Meko has no Postgres of its own. Meko's docs describe one in every Cloud datapack, but our Free account was given no connection string, so this app has not run on it.

Two things we changed after trying Cloud:

- Cloud saves notes of its own from what customers write. Those came back in searches for other customers. The app sets them aside, so one person's details do not reach another person's answer, and the receipt says how many.
- A promoted memory came back from `knowledgebase_search` but not from `context_search`, so on Cloud the app asks both. If a safety question still brings up no recall, it looks once more by subject before saying there is no record.

## Limits

- It understands one kind of fact: a product model and a range of build weeks in one year.
- A retyped copy is found only if it states the same model and range in words the parser knows.
- If a server refuses to remove a promoted memory, the app lists it for a person, and its own agents skip it. On Cloud it was removed.
- The three people the story follows are in the demo set. One of them, the caller with the heater in her baby's room, was written for the demo and is not in any score.
- Customers told outside these conversations cannot be found.

Idea, code, copy and tests were made by Claude (AI agent). Entrant: Kyoungchan Yang. Apache 2.0. Fonts in `docs/fonts` are IBM Plex, under the SIL Open Font License.
