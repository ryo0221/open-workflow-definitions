import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { check } from '../src/check.mjs';
import { checkFixture } from '../scripts/fixture.mjs';

const read = path => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const def = read('../definitions/continuous-engineering-improvement.json');
const sample = read('../fixtures/continuous-engineering-improvement/check-queue.json');

test('改善案件では各工程に人の確認がある', () => {
  assert.deepEqual(check(def), []);
  assert.deepEqual(checkFixture(def, sample), []);
  for (const phase of def.phases) {
    assert.equal(def.acceptance.some(a => phase.acceptance.includes(a.id) && a.checkedBy === '人'), true);
  }
});

for (const [doc, ref] of [['finding-doc', 'PL-01@1'], ['finding-doc', 'TR-01@1'], ['decision-doc', 'CA-01@1'], ['decision-doc', 'EF-01@1']]) {
  test(doc + ' が ' + ref + ' を欠けば検出する', () => {
    const fx = structuredClone(sample);
    const item = fx.deliverables[doc].items[0];
    item.cites = item.cites.filter(c => c !== ref);
    assert.ok(checkFixture(def, fx).length > 0);
  });
}
