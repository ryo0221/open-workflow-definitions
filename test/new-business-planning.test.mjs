import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { check } from '../src/check.mjs';
import { checkFixture } from '../scripts/fixture.mjs';
const read = path => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
test('事業計画の定義は現行 schema で独立して使え、財務・リスク・経営の承認を分離する', () => {
  const d = read('../definitions/new-business-planning.json');
  assert.deepEqual(check(d), []);
  assert.equal(d.strictCites, true);
  assert.equal(d.version, '1.1.0');
  assert.deepEqual(d.deliverables.find(x => x.id === 'process-map').view, [
    {as:'mindmap',items:'need',parent:'parent',layout:'radial',colorBy:'by'},
    {as:'table',items:'need',columns:['name','parent','kind','by']},
  ]);
  assert.deepEqual(d.deliverables.find(x => x.id === 'opportunity-map').view, [
    {as:'table',items:'opportunity',columns:['name','状態','理由']},
    {as:'mindmap',items:'branch',parent:'parent',layout:'right',colorBy:'kind'},
    {as:'form',items:'branch',fields:['name','parent','kind']},
  ]);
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

// 1.0.0 は archive に固定し、1.1.0 は見せ方だけを足す。既存の Project が暗黙に 1.1.0 へ移らないよう、版とバイト列で選べる。
const V100 = 'b629666744f9b0f46a654eb5711a7097d192dbe3dca06c9c55e86b0d9bc85821';
const archived = () => {
  const bytes = readFileSync(new URL(`../archive/${V100.slice(0, 8)}/definitions/new-business-planning.json`, import.meta.url));
  assert.equal(createHash('sha256').update(bytes).digest('hex'), V100);
  return JSON.parse(bytes);
};
test('1.1.0 は 1.0.0 と版と二つの成果物の見せ方だけが違い、成果物・項目・引用・役割・達成条件・承認条件を保つ', () => {
  const old = archived(), cur = read('../definitions/new-business-planning.json');
  assert.deepEqual([old.id, old.version], ['new-business-planning', '1.0.0']);
  assert.deepEqual(check(old), []);
  const strip = (d) => ({ ...d, version: undefined, deliverables: d.deliverables.map(x => ({ ...x, view: ['process-map', 'opportunity-map'].includes(x.id) ? undefined : x.view })) });
  assert.deepEqual(strip(cur), strip(old));
  // 1.0.0 の見せ方は、1.1.0 の見せ方にそのまま残る（足すだけ）
  for (const id of ['process-map', 'opportunity-map']) {
    const before = [old.deliverables.find(x => x.id === id).view].flat(), after = cur.deliverables.find(x => x.id === id).view;
    for (const v of before) assert.ok(after.some(a => JSON.stringify(a) === JSON.stringify(v)), `${id} ${v.as}`);
  }
});
test('二つの見本は、項目を変えずに 1.0.0 でも 1.1.0 でも通り、版の違いは知らせる', () => {
  const old = archived(), cur = read('../definitions/new-business-planning.json');
  for (const name of ['ev-circular', 'subscription-service']) {
    const f = read('../fixtures/new-business-planning/' + name + '.json');
    assert.deepEqual(checkFixture(cur, f), [], name);
    assert.ok(checkFixture(old, f).some(m => m.includes('定義の版が違う')), name);
    assert.deepEqual(checkFixture(old, { ...f, definition: { ...f.definition, version: '1.0.0' } }), [], name);
  }
});
const ev = () => read('../fixtures/new-business-planning/ev-circular.json');
const all = (f) => Object.values(f.deliverables).flatMap(e => e.items ?? []);
const at = (f, id) => all(f).find(x => x.id === id);
test('マインドマップの親：無い・別の種類・自分・循環・版付き・文字でない値を断る', () => {
  const d = read('../definitions/new-business-planning.json');
  for (const [id, parent, text] of [
    ['ND-02', 'HY-01', '親は同じ need'], ['ND-02', 'ND-99', 'need の項目の ID でない'], ['ND-02', 'not-an-id', 'need の項目の ID でない'],
    ['ND-02', 'ND-02', '循環'], ['ND-02', 'ND-01@1', 'need の項目の ID でない'], ['ND-02', 3, 'need の項目の ID でない'], ['ND-02', null, 'need の項目の ID でない'],
    ['BR-005', 'OP-01', '親は同じ branch'], ['BR-005', 'BR-005', '循環'],
  ]) {
    const f = ev(); at(f, id).parent = parent;
    assert.ok(checkFixture(d, f).some(m => m.includes(text)), `${id} ← ${JSON.stringify(parent)}`);
  }
  const f = ev(); at(f, 'ND-01').parent = 'ND-07';   // ND-07 → ND-06 → ND-01 → ND-07
  assert.ok(checkFixture(d, f).some(m => m.includes('循環')));
  // 1.0.0 は mindmap を宣言しないので、親の欄は文章の欄として扱う（既存の見本の判定を変えない）
  const g = ev(); g.definition.version = '1.0.0'; at(g, 'ND-02').parent = 'ND-02';
  assert.deepEqual(checkFixture(archived(), g), []);
});
test('マインドマップの親子は引用と別：親を変えても引用は変わらず、親は引用・網羅に数えない', () => {
  const d = read('../definitions/new-business-planning.json');
  // 親だけを変える（引用はそのまま）
  const a = ev(); at(a, 'ND-05').parent = 'ND-01';
  assert.deepEqual(checkFixture(d, a), []);
  assert.deepEqual(at(a, 'ND-05').cites, ['ND-04']);
  // 引用を消しても親は残る
  const b = ev(); delete at(b, 'ND-07').cites;
  assert.deepEqual(checkFixture(d, b), []);
  // 親は網羅の規則（branch-covered）を満たさない：BR-001 を引用する項目が無くなれば抜けになる
  const c = ev(); at(c, 'BR-002').cites = [];
  assert.equal(at(c, 'BR-002').parent, 'BR-001');
  assert.ok(checkFixture(d, c).some(m => m.startsWith('BR-001:') && m.includes('branch-covered')));
});
test('枝の付け替え・追加・削除で、残る項目の ID と中身は変わらない', () => {
  const d = read('../definitions/new-business-planning.json');
  const before = ev(), f = ev();
  const ids = (x) => all(x).map(i => i.id);
  // 付け替え：ND-07 を ND-06 から ND-01 の下へ
  at(f, 'ND-07').parent = 'ND-01';
  // 追加：新しい枝を ND-04 の下へ（新しい ID）
  f.deliverables['process-map'].items.push({ id: 'ND-08', name: '為替の前提を置く', parent: 'ND-04', kind: '仕事', by: '財務' });
  // 削除：ND-05 を消す（子は無い）。消した ID は使い回さない
  f.deliverables['process-map'].items = f.deliverables['process-map'].items.filter(x => x.id !== 'ND-05');
  assert.deepEqual(checkFixture(d, f), []);
  assert.deepEqual(ids(f).filter(id => id !== 'ND-08'), ids(before).filter(id => id !== 'ND-05'));
  for (const it of all(f).filter(x => !['ND-07', 'ND-08'].includes(x.id))) assert.deepEqual(it, at(before, it.id), it.id);
  assert.deepEqual({ ...at(f, 'ND-07'), parent: 'ND-06' }, at(before, 'ND-07'));
  // 子のある枝を消すときは、子を付け替えずに残すと親の欠けになる
  const g = ev(); g.deliverables['process-map'].items = g.deliverables['process-map'].items.filter(x => x.id !== 'ND-06');
  assert.ok(checkFixture(d, g).some(m => m.startsWith('ND-07:') && m.includes('欄 parent')));
});
test('親の欄の名前が kind でも、見本の欄の値を読む（検査が求めた項目の種類と混ぜない）', () => {
  const d = read('../definitions/new-business-planning.json');
  const pm = d.deliverables.find(x => x.id === 'process-map');
  pm.view[0] = { ...pm.view[0], parent: 'kind' };
  assert.deepEqual(check(d), []);
  const f = ev();
  for (const it of f.deliverables['process-map'].items) {
    if (it.parent === undefined) delete it.kind; else it.kind = it.parent;
    delete it.parent;
  }
  assert.deepEqual(checkFixture(d, f), []);
  at(f, 'ND-02').kind = 'ND-02';
  assert.ok(checkFixture(d, f).some(m => m.startsWith('ND-02:') && m.includes('循環')));
  at(f, 'ND-02').kind = 'HY-01';
  assert.ok(checkFixture(d, f).some(m => m.includes('親は同じ need')));
});
