import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { check } from '../src/check.mjs';

const read = path => readFileSync(new URL('../' + path, import.meta.url));
for (const [name, digest, from, to, ids] of [
  ['software-product', 'c3ff22eb31c9f0e164ba6120aface6c51d87c0623fd442db893d8f543a10f4f9',
    '1.10.0', '1.11.0', ['stories.testable', 'build-local.tests', 'build-local.gates']],
  ['software-refactoring', '6dfe99f38c8a27e53ce272071502fff99090d91f50c5f32c356123dce7ebaa8f',
    '2.1.0', '2.2.0', ['contracts.classified', 'verify.covered', 'verify.assessed']],
]) {
  test(name + ' 旧版を固定し、既存のAI条件3件だけを補う', () => {
    const path = 'definitions/' + name + '.json';
    const bytes = read('archive/' + digest.slice(0, 8) + '/' + path);
    assert.equal(createHash('sha256').update(bytes).digest('hex'), digest);
    const old = JSON.parse(bytes);
    const next = JSON.parse(read(path));
    assert.deepEqual(check(next), []);
    assert.equal(old.version, from);
    assert.equal(next.version, to);
    const patterns = [/出典と版.*共有.*独立/, /独立.*欠落.*復元.*共有/, /失効.*承認.*模擬/];
    for (const [i, id] of ids.entries()) {
      const a = next.acceptance.find(x => x.id === id);
      const prev = old.acceptance.find(x => x.id === id);
      assert.equal(a.checkedBy, 'AI');
      assert.ok(a.text.startsWith(prev.text));
      assert.match(a.text.slice(prev.text.length), patterns[i]);
      a.text = prev.text;
    }
    assert.deepEqual({ ...next, version: from }, old);
  });
}

// ガイド D-1 の固定例。実装役の表から期待値を作らない。
const required = ['仕事', '計画', '暦', 'カンバン', 'タイムライン', '集計', '依存先'];
function inspect(actual) {
  if (required.some(x => !actual.includes(x))) return 'D-1 欠落';
  if (actual.length !== required.length) return 'D-1 過剰';
  return '合格';
}
test('D-1 共通の表が縮んでも独立例で検出する', () => {
  const routes = ['依存先', '集計', '計画', '暦', 'タイムライン', '仕事', 'カンバン'];
  const emit = table => table.map(target => ({ target })).map(e => e.target);
  assert.equal(inspect(emit(routes)), '合格');
  const broken = routes.slice(0, 1);
  assert.deepEqual(emit(broken), broken); // 同じ表を正解にすると通る
  assert.equal(inspect(emit(broken)), 'D-1 欠落');
  for (const key of routes) {
    const rest = routes.filter(k => k !== key);
    assert.equal(inspect(emit(rest)), 'D-1 欠落');
    assert.equal(inspect(emit([...rest, '別案件'])), 'D-1 欠落');
  }
  assert.equal(inspect(emit([...routes, '別案件'])), 'D-1 過剰');
  assert.equal(inspect(emit(routes)), '合格');
});

test('UI-1 両側の表示が一致しても初期展開の欠落を検出する', () => {
  const original = view => view === '一覧';
  const broken = () => false;
  const inspectUI = render => render('一覧') && !render('詳細') ? '合格' : 'UI-1 初期表示';
  assert.equal(inspectUI(original), '合格');
  const baseline = broken;
  const candidate = broken;
  assert.equal(baseline('一覧'), candidate('一覧'));
  assert.equal(inspectUI(baseline), 'UI-1 初期表示');
  assert.equal(inspectUI(candidate), 'UI-1 初期表示');
  assert.equal(inspectUI(original), '合格');
});
