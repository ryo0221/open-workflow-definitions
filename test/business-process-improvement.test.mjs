import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { check } from '../src/check.mjs';
import { checkFixture } from '../scripts/fixture.mjs';

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const definition = () => read('../definitions/business-process-improvement.json');
const fixture = () => read('../fixtures/business-process-improvement/expense-reimbursement.json');

// この合成見本専用の検査。一般の cites は無版引用も許す。
// Host の真正な版・hash・権限・人の承認の証明とは別。
function assertFixedTrialChain(sample) {
  const items = new Map(Object.values(sample.deliverables).flatMap(entry =>
    (entry.items ?? []).map(item => [item.id, item])));
  function fixed(item, prefix) {
    assert.ok(item, 'required item');
    const matching = (item.cites ?? []).filter(ref => ref.startsWith(prefix));
    assert.equal(matching.length, 1, 'one fixed reference to ' + prefix);
    const ref = matching[0];
    const match = /^([A-Z]{2}-[0-9]{2})@([1-9][0-9]*)$/.exec(ref);
    assert.ok(match, 'explicit version required');
    const target = items.get(match[1]);
    assert.ok(target && Number(match[2]) === (target.version ?? 1), 'fixture exact version');
    return { ref, target };
  }
  const measured = items.get('BM-01');
  const {target: executed} = fixed(measured, 'BE-');
  const {ref: planRef, target: plan} = fixed(executed, 'BT-');
  assert.equal(fixed(measured, 'BT-').ref, planRef, 'same approved plan');
  const {target: comparison} = fixed(plan, 'BC-');
  assert.equal(fixed(measured, 'BI-').ref, fixed(comparison, 'BI-').ref, 'same baseline');
  assert.equal(executed.approvedPlan, planRef);
  assert.equal(executed.approvedBeforeStart, true);
  assert.ok(executed.configurationVersion && executed.observationLog);
  assert.equal(measured.trialOutcome, executed.status);
  assert.ok(['completed', 'stopped', 'not-started'].includes(executed.status));
  assert.ok(['continue', 'revise', 'stop'].includes(measured.decisionKind));
  if (executed.status !== 'completed') assert.notEqual(measured.decisionKind, 'continue');
}

test('業務改善は承認、試行実施、測定の順を持ち、実施と最終判断の責任を分ける', () => {
  const def = definition();
  assert.deepEqual(check(def), []);
  assert.deepEqual(def.phases.map(({ id, after }) => [id, after]), [
    ['process', []], ['baseline', ['process']], ['compare', ['baseline']],
    ['authorize', ['compare']], ['trial', ['authorize']], ['measure', ['trial']],
  ]);
  for (const [id, role] of [['authorize.approved','approver'], ['compare.approved','process-owner'], ['trial.approved','approver'], ['compare.prepared','improvement-lead'], ['trial.recorded','trial-owner'], ['decision.approved','process-owner']]) {
    const approval = def.acceptance.find(entry => entry.id === id);
    assert.equal(approval.checkedBy, '人');
    assert.deepEqual(approval.approvers, { roles: [role], count: 1 });
  }
  def.phases[0].after = ['measure'];
  assert.ok(check(def).some(issue => issue.includes('循環')));
});

test('合成見本では比較・計画・実施・測定の固定版の連鎖を確認する', () => {
  const def = definition();
  const sample = fixture();
  assert.deepEqual(checkFixture(def, sample), []);
  assertFixedTrialChain(sample);
  const measured = sample.deliverables['measurement-record'].items[0];
  measured.cites = ['BT-01@1','BE-01@1'];
  assert.ok(checkFixture(def, sample).some(issue => issue.includes('measurement-cites-baseline')));
  measured.cites = ['BI-01@2','BT-01@99','BE-01@1'];
  assert.ok(checkFixture(def, sample).some(issue => issue.includes('BT-01@99 の版が無い')));
  delete sample.deliverables['trial-plan'];
  assert.ok(checkFixture(def, sample).some(issue => issue.includes('成果物 trial-plan が無い')));
});

test('無版・異なる計画・実施記録なし・未承認の合成例を拒否する', () => {
  for (const change of [
    sample => { sample.deliverables['comparison-record'].items[0].cites = ['BI-01']; },
    sample => { sample.deliverables['measurement-record'].items[0].cites = ['BI-01@2','BT-01@1']; },
    sample => { sample.deliverables['trial-record'].items[0].cites = ['BT-01@2']; },
    sample => { sample.deliverables['trial-record'].items[0].approvedBeforeStart = false; },
    sample => { sample.deliverables['trial-record'].items[0].status = 'stopped'; },
    sample => {
      sample.deliverables['trial-record'].items[0].status = 'stopped';
      sample.deliverables['measurement-record'].items[0].trialOutcome = 'stopped';
    },
    sample => { sample.deliverables['trial-record'].items[0].observationLog = ''; },
  ]) {
    const sample = fixture();
    change(sample);
    assert.throws(() => assertFixedTrialChain(sample));
  }
});

test('計画と試行実施記録の網羅は一般 checker でも省略不可', () => {
  const def = definition();
  const sample = fixture();
  const plan = sample.deliverables['trial-plan'].items[0];
  sample.deliverables['trial-plan'].items.push({...plan, id:'BT-02'});
  assert.ok(checkFixture(def, sample).some(issue => issue.includes('BT-02') && issue.includes('trial-covered-by-execution')));
  sample.deliverables['trial-plan'].items.pop();
  const execution = sample.deliverables['trial-record'].items[0];
  sample.deliverables['trial-record'].items.push({...execution, id:'BE-02'});
  assert.ok(checkFixture(def, sample).some(issue => issue.includes('BE-02') && issue.includes('execution-covered-by-measurement')));
  assert.ok(def.acceptance.find(a => a.id === 'trial.traced').rules.includes('trial-covered-by-execution'));
  assert.ok(def.acceptance.find(a => a.id === 'measure.traced').rules.includes('execution-covered-by-measurement'));
  for (const id of ['trial-covered-by-execution','execution-covered-by-measurement']) {
    const rule = def.rules.find(r => r.id === id);
    assert.equal(rule.type, 'covered');
    assert.notEqual(rule.exempt, true);
  }
});

// 宣言上の最低人数と役割割当を確認する。Hostの本人性・承認証跡・追加統制の試験ではない。
test('個人利用では一人に全役割を割り当てても各人の達成条件を満たせる', () => {
  const def = definition();
  const personalRoles = new Set(def.roles.map(role => role.id));
  for (const condition of def.acceptance.filter(entry => entry.checkedBy === '人')) {
    assert.ok(condition.approvers, condition.id);
    assert.equal(condition.approvers.count ?? 1, 1, condition.id);
    assert.ok(condition.approvers.roles.some(role => personalRoles.has(role)), condition.id);
  }
  assert.deepEqual(check(def), []);
});
