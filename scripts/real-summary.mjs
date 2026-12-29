// Copies the measured results into one small file for the page: node scripts/real-summary.mjs ../evidence/run_real1/result.json
import { readFileSync, writeFileSync } from 'node:fs';
const r = JSON.parse(readFileSync(process.argv[2], 'utf8')); const set = JSON.parse(readFileSync(new URL('../data/real_set.json', import.meta.url), 'utf8'));
const short = ({ rows, new_calls, ...x }) => x; const got = (w) => new Map(w.rows.map((x) => [x.id, x])); const [a, b] = [got(r.ours), got(r.reread)];
writeFileSync(new URL('../data/real_measure.json', import.meta.url), JSON.stringify({ about: r.about, made_by: set.made_by, set_sha256: r.set, ours: short(r.ours), reread: short(r.reread),
  chats: set.chats.map((c) => ({ id: c.id, case: c.case, said: c.said, reply: c.reply, expected: c.expected, ours: a.get(c.id).got, ours_why: a.get(c.id).why, reread: b.get(c.id).got, reread_why: b.get(c.id).why })) }, null, 1));
