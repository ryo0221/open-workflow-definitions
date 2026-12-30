import { checkImprovementLinks } from '../scripts/continuous-improvement.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { check } from '../src/check.mjs';
import { checkFixture } from '../scripts/fixture.mjs';

const read = path => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const def = read('../definitions/continuous-improvement.json');
const sample = read('../fixtures/continuous-improvement/check-queue.json');

test('改善案件では各工程に人の確認がある', () => {
  assert.deepEqual(check(def), []);
  assert.deepEqual(checkFixture(def, sample), []);
  for (const phase of def.phases) {
    assert.equal(def.acceptance.some(a => phase.acceptance.includes(a.id) && a.checkedBy === '人'), true);
  }
});

for (const [doc, ref] of [['plan-doc', 'OB-01@1'], ['plan-doc', 'RC-01@1'], ['plan-doc', 'GO-01@1'], ['plan-doc', 'ME-01@1'], ['evaluate-doc', 'PL-01@1'], ['evaluate-doc', 'CH-01@1'], ['evaluate-doc', 'OB-01@1']]) {
  test(doc + ' が ' + ref + ' を欠けば検出する', () => {
    const fx = structuredClone(sample);
    const item = fx.deliverables[doc].items[0];
    item.cites = item.cites.filter(c => c !== ref);
    assert.ok(checkFixture(def, fx).length > 0);
  });
}

function defer(fx, item, reason) {
  fx.exceptions = [{ rule: 'detect-covered', item, reason }];
}

function deferred() {
  const fx = structuredClone(sample);
  defer(fx, 'IS-01', '優先対象なし。次週の集計後に再確認');
  for (const stage of ['analyze', 'plan', 'implement', 'evaluate']) {
    fx.deliverables[stage + '-doc'] = { skipped: '工程4で見送り' };
  }
  return fx;
}

test('全候補を理由付きで見送り、工程4で終了できる', () => {
  assert.deepEqual(checkFixture(def, deferred()), []);
});

test('改善と既存案件への集約を同時に扱える', () => {
  const fx = structuredClone(sample);
  fx.deliverables['detect-doc'].items.push({ id: 'IS-02', name: '別候補', cites: ['OB-01@1'] });
  defer(fx, 'IS-02', '既存案件Rに集約。次週の定例で確認');
  assert.deepEqual(checkFixture(def, fx), []);
});

test('除外の記録なし、理由なし、分析済みへの例外を拒否', () => {
  const fx = deferred();
  fx.exceptions[0].reason = '';
  assert.ok(checkFixture(def, fx).some(p => p.includes('理由')));
  delete fx.exceptions;
  assert.ok(checkFixture(def, fx).some(p => p.includes('detect-covered')));
  const active = structuredClone(sample);
  defer(active, 'IS-01', '不要な除外');
  assert.ok(checkFixture(def, active).length);
});

function pair() {
  const fx = structuredClone(sample);
  for (const { items } of Object.values(fx.deliverables)) {
    const second = structuredClone(items[0]);
    second.id = second.id.replace('-01', '-02');
    second.cites = second.cites.map(ref => ref.replace('-01', '-02'));
    items.push(second);
  }
  return fx;
}

test('見送りと独立した2案件は対応が一致する', () => {
  for (const fx of [deferred(), pair(), sample]) {
    assert.deepEqual(checkFixture(def, fx), []);
    assert.deepEqual(checkImprovementLinks(fx), []);
  }
});

for (const [plan, baseline] of [[2, 2], [1, 2], [2, 1]]) {
  test('案件1の実施に計画' + plan + '・観測' + baseline + 'を混ぜたら拒否', () => {
    const fx = pair();
    fx.deliverables['evaluate-doc'].items[0].cites = ['CH-01@1', 'PL-0' + plan + '@1', 'OB-0' + baseline + '@1'];
    assert.deepEqual(checkFixture(def, fx), []);
    const errors = checkImprovementLinks(fx);
    assert.equal(errors.some(e => e.includes('計画不一致')), plan !== 1);
    assert.equal(errors.some(e => e.includes('基準観測不一致')), baseline !== 1);
  });
}

test('同じ計画IDでも異なる版は一致しない', () => {
  const fx = structuredClone(sample);
  fx.deliverables['plan-doc'].items[0].version = 2;
  fx.deliverables['evaluate-doc'].items[0].cites = ['CH-01@1', 'PL-01@2', 'OB-01@1'];
  fx.keepOld = [{ item: 'CH-01', cite: 'PL-01@1', reason: '実施時の計画を固定' }];
  assert.deepEqual(checkFixture(def, fx), []);
  assert.ok(checkImprovementLinks(fx).some(e => e.includes('計画不一致')));
});

function noCandidates() {
  const fx = deferred();
  fx.deliverables['observe-doc'].items[0].name = '週1、100件の中央値50秒、漏れ0件、単価不変。欠測なし。';
  fx.deliverables['detect-doc'] = { items: [], note: '確認済み、候補0件。週2末に再確認。' };
  fx.exceptions = [{ rule: 'observe-covered', item: 'OB-01', reason: '全指標が基準内。週2末に再確認。' }];
  return fx;
}

test('観測完了・候補0件は観測ごとの理由を残して工程4で終了する', () => {
  const fx = noCandidates();
  assert.deepEqual(checkFixture(def, fx), []);
  assert.deepEqual(checkImprovementLinks(fx), []);
  delete fx.exceptions;
  assert.ok(checkFixture(def, fx).some(p => p.includes('observe-covered')));
});

test('候補0件と工程4の未実施を区別する', () => {
  const fx = noCandidates();
  fx.deliverables['detect-doc'] = { skipped: '未確認' };
  assert.ok(checkImprovementLinks(fx).some(p => p.includes('工程4')));
});

test('候補なしと見送りの理由が空白だけなら拒否する', () => {
  for (const fx of [noCandidates(), deferred()]) {
    fx.exceptions[0].reason = ' 　\t';
    assert.ok(checkFixture(def, fx).some(p => p.includes('理由')));
  }
});
