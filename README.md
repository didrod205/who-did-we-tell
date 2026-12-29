# Who Did We Tell?

**When a fact your AI agents share changes, this app finds the people who were already told the old one.**

**[Open the demo](https://didrod205.github.io/who-did-we-tell/)**. No account, about 90 seconds.

**[Watch the video](https://youtu.be/ZxDuLdOy59M)** (just under 3 minutes, with an AI voice).

[![A visit: ask about a dishwasher, the recall grows, get found, and see the next desk answer](assets/demo.gif)](https://didrod205.github.io/who-did-we-tell/)

On 1 October 2015 a real US recall covered about 149,000 dishwashers. A store's AI agent told people outside it "not in the recall", and that was right. 750 days later the recall grew by about 408,000. Fixing the agents' shared memory takes one edit. It does not reach the people who already have an answer.

| Judging criterion | One thing to look at |
|---|---|
| Use of Meko | [Ask the live desk](https://didrod205.github.io/who-did-we-tell/#ask): your question, the change, the notice and the next desk's answer are real Meko calls, with their ids |
| Impact and usefulness | [Try it on your own chats](https://didrod205.github.io/who-did-we-tell/#own): paste them or load a CSV, say what changed, get the list. Nothing you put in is saved. [92 US recalls were widened after the first notice](https://didrod205.github.io/who-did-we-tell/#how/real) |
| Technical execution | [One recursive query](https://didrod205.github.io/who-did-we-tell/#how/database) on YugabyteDB AMP finds everyone who heard the old fact |
| Innovation | [`src/rule.ts`](src/rule.ts) works each old answer out again, so people whose answer still holds are left alone |
| Presentation | [You are one of the customers](https://didrod205.github.io/who-did-we-tell/), from the first step to the last |

## What is real, and what is made up

- **Real:** the recall. Its dates, models, serial codes, numbers and remedy come from CPSC notices [16-003](https://www.cpsc.gov/Recalls/2015/bsh-home-appliances-recalls-dishwashers) and [18-013](https://www.cpsc.gov/Recalls/2018/BSH-Home-Appliances-Expands-Recall-of-Dishwashers). If you own one of these dishwashers, go by the notice and not by this demo.
- **Made up:** the store, its customers and everything they say. Nothing is ever sent.
- **Live:** your visit. If the live desk is full, the page says so before you ask, and offers a recorded visit or an answer worked out in your browser.
- **Saved:** the 74 other customers, one run on Meko Cloud on 29 December 2026.

## Results

| Test | Result |
|---|---|
| The saved run: a real recall, 74 made-up customers, right results written down before the run | 70 of 74 ended where they should. Of the other 4, 3 were handed to a person and 1 was asked for a code already given |
| "Your own chats" on 20 rough chats written by another model (Mistral Small 3.1), first run | 15 of 20 right. Nobody who should hear was left alone, and nobody was contacted for nothing. 3 went to a person. 2 would have got a question in place of a message |
| 14 real recall changes as rules, 84 made-up chats | 79 of 84 right, against 62 of 84 when the same large model reads every chat again. Ours used more model calls: 168 against 84 |

[What went wrong, case by case](https://didrod205.github.io/who-did-we-tell/#how/run). An earlier test with a made-up heater is in [evidence/](evidence/).

## Limits

- We wrote both the customers and the app. Real chats will be messier. English only.
- Recall tables were typed in and turned into rules by hand.
- People told outside these conversations cannot be found.
- The live desk takes a limited number of visits, because Meko's Free plan has 1,000 turns for the life of the account.

## Run it

```sh
npm install
npm run replay        # the saved run, at http://127.0.0.1:7800/ (Node 22.18 or newer)
npm test
```

With your own Meko and model: [docs/details.md](docs/details.md#run-it). That file also has [what is live](docs/details.md#what-is-live-and-what-is-saved), [each use of Meko](docs/details.md#how-it-uses-meko) and [all limits](docs/details.md#limits).

Idea, code, copy, tests and video were made by Claude (AI agent). Entrant: Kyoungchan Yang. Apache 2.0. Fonts in `docs/fonts` are IBM Plex, under the SIL Open Font License.
