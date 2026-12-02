import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { check } from '../src/check.mjs';
import { checkFixture } from '../scripts/fixture.mjs';
const read = path => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
test('事業計画の定義は現行 schema で独立して使え、財務・リスク・経営の承認を分離する', () => {
  const d = read('../definitions/new-business-planning.json');
  assert.deepEqual(check(d), []);
  assert.equal(d.strictCites, true);
  assert.deepEqual(d.deliverables.find(x => x.id === 'opportunity-map').view, [{as:'table',items:'opportunity',columns:['name','状態','理由']},{as:'form',items:'branch',fields:['name','parent','kind']}]);
  assert.equal(d.deliverables.flatMap(x => [x.view ?? []].flat()).some(v => v.as === 'mindmap'), false);
  for (const [id, roles, count] of [
    ['investment.finance-approved', ['finance-reviewer'], 1],
    ['investment.risk-approved', ['risk-reviewer'], 1],
    ['investment.committee', ['finance-reviewer','risk-reviewer'], 1],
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
  const rows = f.deliverables['business-case-model'].items;
  const scenario = rows.find(x => result.cites.includes(x.id + '@' + x.version));
  const assumptions = new Map(rows.filter(x => scenario.cites.includes(x.id + '@' + x.version)).map(x => [x.id,x]));
  function calculate() {
    const get = (id, unit) => {
      const row = assumptions.get(id);
      assert.ok(row, 'missing assumption ' + id);
      assert.equal(row.単位, unit);
      return BigInt(row.値);
    };
    const price = get('AS-01','JPY/社');
    const quantity = get('AS-02','社');
    const variableCost = get('AS-03','JPY/社');
    const fixedCost = get('AS-04','JPY/月');
    return price * quantity - variableCost * quantity - fixedCost;
  }
  assert.equal(BigInt(result.値), calculate());
  for (const id of ['AS-03','AS-04']) {
    assert.ok(assumptions.get(id).理由 && assumptions.get(id).幅);
  }
  const quantity = assumptions.get('AS-02');
  const prior = quantity.値;
  quantity.値 = (BigInt(prior) + 1n).toString();
  assert.notEqual(BigInt(result.値), calculate(), 'changed input must invalidate the expected result');
  quantity.値 = prior;
  const claim = f.deliverables['business-plan'].items[0];
  assert.ok(claim.cites.includes('CR-01@1'));
  assert.ok(f.deliverables['presentation-deck'].items[0].cites.includes('CL-01@1'));
  claim.cites = ['CR-01@99','EX-01@1','SG-01@1','RK-01@1'];
  assert.ok(checkFixture(d, f).some(issue => issue.includes('CR-01@99')));
});

// 宣言上の最低人数と役割割当を確認する。Hostの本人性・承認証跡・追加統制の試験ではない。
test('個人利用では一人に全役割を割り当てても各人の達成条件を満たせる', () => {
  const def = read('../definitions/new-business-planning.json');
  const personalRoles = new Set(def.roles.map(role => role.id));
  for (const condition of def.acceptance.filter(entry => entry.checkedBy === '人')) {
    assert.ok(condition.approvers, condition.id);
    assert.equal(condition.approvers.count ?? 1, 1, condition.id);
    assert.ok(condition.approvers.roles.some(role => personalRoles.has(role)), condition.id);
  }
  assert.deepEqual(check(def), []);
});
