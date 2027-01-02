import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { check } from '../src/check.mjs';

const read = path => readFileSync(new URL('../' + path, import.meta.url));
// 両定義に要る保証の文。どれかを落とすと、版だけ上げた定義は通らない
const SHARED = ['共有する依存を記録', '同じ誤りで両側が一致し得るときは', '別の照合方法を決める'];
const DETECT = ['記録した出典・版と検査器をたどれ', '検査対象から独立した根拠', '正常例が通り', '欠落・置換・過剰追加',
  '復元後に再び通る', '共有する変換や比較元の誤りが両側に及ぶ場合も検出', '無関係な例外や未実施を検出成功に数えない'];
const EXPIRE = ['期待結果・比較元・生成器の変更で影響を受ける証拠は失効させ、再確認', '承認済みの変更根拠・差分と独立した照合結果',
  '模擬・実装経路・実環境の証拠を区別', '確認した範囲を超えて合格としない'];
for (const [name, digest, from, to, changed] of [
  ['software-product', 'c3ff22eb31c9f0e164ba6120aface6c51d87c0623fd442db893d8f543a10f4f9',
    '1.10.0', '1.11.0', {
      'stories.testable': ['期待結果の出典と版、観測する対象を記録', '実装から計算した結果を期待結果の出典にしない'],
      'environments.complete': ['実装の着手前に', ...SHARED],
      'build-local.tests': DETECT,
      'build-local.gates': EXPIRE,
      'build-dev.flows': ['前の環境の証拠も失効させ、再確認する', 'Local の検査の条件と同じ'],
      'build-staging.flows': ['前の環境の証拠も失効させ、再確認する', 'Local の検査の条件と同じ'],
    }],
  ['software-refactoring', '6dfe99f38c8a27e53ce272071502fff99090d91f50c5f32c356123dce7ebaa8f',
    '2.1.0', '2.2.0', {
      'contracts.classified': ['実装前に期待結果の出典と版、観測する対象', ...SHARED],
      'verify.covered': DETECT,
      'verify.assessed': EXPIRE,
      'adopt.integrated': ['受入済みの単位の証拠を失効させ', '合格とせず、残件にする'],
    }],
]) {
  test(name + ' 旧版を固定し、決めたAI条件だけを補う', () => {
    const path = 'definitions/' + name + '.json';
    const bytes = read('archive/' + digest.slice(0, 8) + '/' + path);
    assert.equal(createHash('sha256').update(bytes).digest('hex'), digest);
    const old = JSON.parse(bytes);
    const next = JSON.parse(read(name === 'software-product' ? 'archive/bbfdf9bf/definitions/software-product.json' : path));
    assert.deepEqual(check(next), []);
    assert.equal(old.version, from);
    assert.equal(next.version, to);
    for (const [id, phrases] of Object.entries(changed)) {
      const a = next.acceptance.find(x => x.id === id);
      const prev = old.acceptance.find(x => x.id === id);
      assert.equal(a.checkedBy, 'AI');
      assert.ok(a.text.startsWith(prev.text));
      const added = a.text.slice(prev.text.length);
      for (const phrase of phrases) assert.ok(added.includes(phrase), id + '：' + phrase);
      a.text = prev.text;
    }
    assert.deepEqual({ ...next, version: from }, old);
  });
}

// ガイド D-1 の固定例。実装役の表から期待値を作らない。
const required = ['仕事', '計画', '暦', 'カンバン', 'タイムライン', '集計', '依存先'];
function inspect(actual) {
  const missing = required.filter(x => !actual.includes(x)).length;
  const extra = actual.length - (required.length - missing);
  if (missing && extra) return 'D-1 置換';
  return missing ? 'D-1 欠落' : extra ? 'D-1 過剰' : '合格';
}
// 起動失敗などは、保証の失敗（検出）と分ける
function run(notify) {
  let actual;
  try { actual = notify(); } catch { return '検査不能'; }
  return inspect(actual);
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
    assert.equal(inspect(emit([...rest, '別案件'])), 'D-1 置換');
  }
  assert.equal(inspect(emit([...routes, '別案件'])), 'D-1 過剰');
  assert.equal(run(() => { throw new Error('起動失敗'); }), '検査不能');
  assert.equal(run(() => emit(broken)), 'D-1 欠落');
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

test('見本は、契約ごとに独立した照合を決め、検証に反例と復元の結果を残す', () => {
  const { deliverables } = JSON.parse(read('fixtures/software-refactoring/approval-entrances.json'));
  for (const contract of deliverables['contract-ledger'].items) {
    for (const part of ['出典と版：', '観測対象：', '共有依存：', '独立した照合：']) assert.ok(contract['検証方法']?.includes(part), contract.id + '：' + part);
  }
  for (const check of deliverables['verification-ledger'].items) {
    assert.match(check['条件'], /検査器 第\d+版/, check.id);
    assert.match(check['根拠'], /正常：.*反例：.*CT-\d{3}.*失敗.*復元後：/, check.id);
  }
});
