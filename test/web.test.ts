import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
// @ts-ignore
import { codeLinks, ENGINE, engineFile, indexPage, pageVersion, webData } from '../scripts/build-web.mjs';
// @ts-ignore
import { recheck, group } from '../docs/recheck.js';
const D = JSON.parse(readFileSync(new URL('../docs/data.json', import.meta.url), 'utf8'));
const V = new Map<string, any>(D.verdicts.map((v: any) => [v.answer, v])); const old = new Set(D.replaced.retired);
const at = (to: string) => { const n: Record<string, number> = {}; for (const p of D.people) { const g = group(recheck(p, V.get(p.id), D.texts, old, to)); n[g] = (n[g] ?? 0) + 1; } return n; };

test('the browser runs the same rule and message code as the app', () => {
  for (const f of ENGINE) assert.equal(readFileSync(new URL(`../docs/engine/${f}.js`, import.meta.url), 'utf8'), engineFile(f));
  assert.deepEqual(D, JSON.parse(JSON.stringify({ ...webData(), code: codeLinks() })));
});
test('with the real notice the browser gets every saved result and message again', () => {
  for (const p of D.people) {
    const v = V.get(p.id); const r = recheck(p, v, D.texts, old, '9501');
    if (!v) { assert.equal(r, null); continue; }
    assert.deepEqual([r.bucket, r.old, r.without, r.next, r.why, r.draft], [v.bucket, v.old_conclusion, v.without_conclusion, v.new_conclusion, v.why, v.draft], p.id);
  }
  const n: Record<string, number> = { never: 0 }; for (const p of D.people) { const v = V.get(p.id); const g = v ? group(v) : 'never'; n[g] = (n[g] ?? 0) + 1; } if (!n.never) delete n.never; assert.deepEqual(at('9501'), n);
});
test('moving the last code moves people', () => {
  assert.equal(group(recheck(D.people.find((p: any) => p.id === D.leads.leave), V.get(D.leads.leave), D.texts, old, '9502')), 'contact');
  assert.ok(at('9402').contact < at('9501').contact);
});
test('the recorded visit is one real visit, complete, with nothing secret in it', () => {
  const r = JSON.parse(readFileSync(new URL('../docs/recorded_visit.json', import.meta.url), 'utf8')); for (const k of ['ask', 'change', 'approve', 'again', 'teach', 'next']) assert.equal(r[k].live, true, k);
  assert.equal(r.ask.key, undefined); assert.equal(r.change.to, '9501'); assert.equal(r.change.receipt.conversation, r.ask.conversation); assert.equal(r.approve.same_as_sent, true); assert.ok(r.approve.notice.includes(r.change.new_memory.id)); assert.match(r.recorded_at, /^2026-12-29T/);
});
test('every file the page loads carries the version of this build', () => {
  const html = readFileSync(new URL('../docs/index.html', import.meta.url), 'utf8'); const v = pageVersion();
  assert.equal(html, indexPage(html, v)); assert.equal(html.split(`?v=${v}`).length - 1, 12);
});
