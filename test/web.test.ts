import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
// @ts-ignore
import { codeLinks, ENGINE, engineFile, indexPage, pageVersion, webData } from '../scripts/build-web.mjs';
// @ts-ignore
import { recheck, group } from '../docs/recheck.js';
const D = JSON.parse(readFileSync(new URL('../docs/data.json', import.meta.url), 'utf8'));
const V = new Map<string, any>(D.verdicts.map((v: any) => [v.answer, v])); const old = new Set(D.replaced.retired);
const at = (week: number) => { const n: Record<string, number> = {}; for (const p of D.people) { const g = group(recheck(p, V.get(p.id), D.texts, old, week)); n[g] = (n[g] ?? 0) + 1; } return n; };

test('the browser runs the same rule and message code as the app', () => {
  for (const f of ENGINE) assert.equal(readFileSync(new URL(`../docs/engine/${f}.js`, import.meta.url), 'utf8'), engineFile(f));
  assert.deepEqual(D, JSON.parse(JSON.stringify({ ...webData(), code: codeLinks() })));
});
test('at week 31 the browser gets every saved result and message again', () => {
  for (const p of D.people) {
    const v = V.get(p.id); const r = recheck(p, v, D.texts, old, 31);
    if (!v) { assert.equal(r, null); continue; }
    assert.deepEqual([r.bucket, r.old, r.without, r.next, r.why, r.draft], [v.bucket, v.old_conclusion, v.without_conclusion, v.new_conclusion, v.why, v.draft], p.id);
  }
  assert.deepEqual(at(31), { contact: 16, ask: 12, leave: 37, person: 7, never: 2 });
});
test('moving the last week moves people', () => {
  assert.equal(at(32).contact, 17);
  assert.equal(group(recheck(D.people.find((p: any) => p.id === D.leads.leave), V.get(D.leads.leave), D.texts, old, 32)), 'contact');
  assert.ok(at(24).contact < 16);
});
test('every file the page loads carries the version of this build', () => {
  const html = readFileSync(new URL('../docs/index.html', import.meta.url), 'utf8'); const v = pageVersion();
  assert.equal(html, indexPage(html, v)); assert.equal(html.split(`?v=${v}`).length - 1, 11);
});
