import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { check } from '../src/check.mjs';
import { checkFixture } from '../scripts/fixture.mjs';

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const definition = () => read('../definitions/business-process-improvement.json');
const fixture = () => read('../fixtures/business-process-improvement/expense-reimbursement.json');

test('業務改善の工程は比較、承認、測定の順を持ち、試行を承認する人の役割を指定する', () => {
  const def = definition();
  assert.deepEqual(check(def), []);
  assert.deepEqual(def.phases.map(({ id, after }) => [id, after]), [
    ['process', []],
    ['baseline', ['process']],
    ['compare', ['baseline']],
    ['authorize', ['compare']],
    ['measure', ['authorize']],
  ]);
  const approval = def.acceptance.find(({ id }) => id === 'authorize.approved');
  assert.equal(approval.checkedBy, '人');
  assert.deepEqual(approval.approvers, { roles: ['approver'], count: 1 });

  def.phases[0].after = ['measure'];
  assert.ok(check(def).some((issue) => issue.includes('循環')));
});

test('測定には基準と試行計画の固定版が要り、欠落・未知の版が検査に通らない', () => {
  const def = definition();
  const sample = fixture();
  assert.deepEqual(checkFixture(def, sample), []);
  const measurement = sample.deliverables['measurement-record'].items[0];
  measurement.cites = ['BT-01@1'];
  assert.ok(checkFixture(def, sample).some((issue) => issue.includes('measurement-cites-baseline')));

  measurement.cites = ['BI-01@2', 'BT-01@99'];
  assert.ok(checkFixture(def, sample).some((issue) => issue.includes('BT-01@99 の版が無い')));

  delete sample.deliverables['trial-plan'];
  assert.ok(checkFixture(def, sample).some((issue) => issue.includes('成果物 trial-plan が無い')));
});
