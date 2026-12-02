import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { check } from '../src/check.mjs';
import { checkFixture } from '../scripts/fixture.mjs';
const read = path => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
test('事業計画の定義は現行 schema で独立して使え、財務・リスク・経営の承認を分離する', () => {
  const d = read('../definitions/new-business-planning.json');
  assert.deepEqual(check(d), []);
  assert.equal(d.deliverables.flatMap(x => [x.view ?? []].flat()).some(v => v.as === 'mindmap'), false);
  for (const [id, roles, count] of [
    ['investment.finance-approved', ['finance-reviewer'], 1],
    ['investment.risk-approved', ['risk-reviewer'], 1],
    ['investment.committee', ['finance-reviewer','risk-reviewer'], 2],
    ['decision.approved', ['executive'], 1],
  ]) {
    const a = d.acceptance.find(x => x.id === id);
    assert.equal(a.checkedBy, '人');
    assert.deepEqual(a.approvers, {roles, count});
  }
  for (const name of ['ev-circular','subscription-service']) {
    assert.deepEqual(checkFixture(d, read('../fixtures/new-business-planning/' + name + '.json')), []);
  }
});
test('サブスクの合成期待値と固定した結果の引用を検査する（Hostの承認・実runではない）', () => {
  const d = read('../definitions/new-business-planning.json');
  const f = read('../fixtures/new-business-planning/subscription-service.json');
  const result = f.deliverables['business-case-model'].items.find(x => x.id === 'CR-01');
  assert.equal(BigInt(result.値), 5000n * 100n - 1000n * 100n - 300000n);
  const claim = f.deliverables['business-plan'].items[0];
  assert.ok(claim.cites.includes('CR-01@1'));
  assert.ok(f.deliverables['presentation-deck'].items[0].cites.includes('CL-01@1'));
  claim.cites = ['CR-01@99','EX-01@1','SG-01@1','RK-01@1'];
  assert.ok(checkFixture(d, f).some(issue => issue.includes('CR-01@99')));
});
