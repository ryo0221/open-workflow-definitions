import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { check } from '../src/check.mjs';

const read = path => readFileSync(new URL(path, import.meta.url));
const oldBytes = read('../archive/8a06b67d/definitions/software-product.json');
const old = JSON.parse(oldBytes);
const def = JSON.parse(read('../definitions/software-product.json'));
const humans = d => d.acceptance.filter(a => a.checkedBy === '人').map(a => [a.id, a.target, a.approvers]);

test('1.8.0 の固定版を保全し、今の版は既存の工程・成果物・引用・人の承認を増やさない', () => {
  assert.equal(createHash('sha256').update(oldBytes).digest('hex'), '8a06b67d1a033aadaf699a5b7effbb708463976858c080e35783731f44a5a4fc');
  assert.equal(old.version, '1.8.0');
  assert.equal(def.version, '1.12.0');
  assert.deepEqual(check(def), []);
  assert.deepEqual(def.phases.map(p => [p.id, p.after, p.deliverables, p.per]), old.phases.map(p => [p.id, p.after, p.deliverables, p.per]));
  assert.deepEqual(def.deliverables.map(d => [d.id, d.form, d.uses]), old.deliverables.map(d => [d.id, d.form, d.uses]));
  assert.deepEqual(humans(def), humans(old));
  assert.deepEqual(def.rules, old.rules);
  assert.deepEqual(def.items, old.items);
  for (const a of old.acceptance) assert.ok(def.acceptance.some(b => a.id === b.id && a.target === b.target && a.checkedBy === b.checkedBy));
});

test('重要な新設・変更は構成で必要性を、実装で上流の固定版との対応を AI が確認する', () => {
  const added = def.acceptance.filter(a => !old.acceptance.some(b => b.id === a.id));
  assert.deepEqual(added.map(a => [a.id, a.checkedBy, a.target]), [
    ['architecture.necessary', 'AI', 'architecture-map'],
    ['build-local.design-aligned', 'AI', 'code-local'],
  ]);
  for (const [phase, id, human] of [
    ['architecture', 'architecture.necessary', 'architecture.approved'],
    ['build-local', 'build-local.design-aligned', 'build-local.approved'],
  ]) {
    const p = def.phases.find(p => p.id === phase);
    assert.ok(p.acceptance.includes(id));
    assert.ok(p.acceptance.indexOf(id) < p.acceptance.indexOf(human));
  }
  const architecture = def.deliverables.find(d => d.id === 'architecture-map').outline;
  assert.ok(architecture.some(x => x.heading === '構成の判断と見直し' && /既存を再利用/.test(x.describe) && /見直す合図/.test(x.describe)));
  assert.match(added[0].text, /代替案の比較/);
  assert.match(added[1].text, /着手前/);
  assert.match(added[1].text, /小修正/);
  assert.match(added[1].text, /満たすとしない/);
  // dev / staging / release から先に実装する抜け道を、宣言上は認めない。
  for (const id of ['build-dev.flows', 'build-staging.flows', 'release.decision']) {
    const a = def.acceptance.find(a => a.id === id);
    assert.match(a.text, /着手前/);
    assert.match(a.text, /明示例外/);
    assert.match(a.text, /受入/);
  }
  // 宣言の検査であって、AI の意味判断や Host の起動前の強制は検査しない。
});

test('1.9.0 の固定版を保全し、1.10.0 は Local の検査の 2 条件の文だけを変える', () => {
  const def = JSON.parse(read('../archive/c3ff22eb/definitions/software-product.json'));
  assert.equal(def.version, '1.10.0');
  const bytes = read('../archive/134d8ecf/definitions/software-product.json');
  assert.equal(createHash('sha256').update(bytes).digest('hex'), '134d8ecf10e3d96211f26ac15121de1badc19641ce60b9ba0d26579e6e5ec80b');
  const prev = JSON.parse(bytes);
  assert.equal(prev.version, '1.9.0');
  const changed = def.acceptance.filter((a, i) => a.text !== prev.acceptance[i].text).map(a => a.id);
  assert.deepEqual(changed, ['build-local.tests', 'build-local.gates']);
  const restored = { ...def, version: prev.version, acceptance: def.acceptance.map((a, i) => ({ ...a, text: prev.acceptance[i].text })) };
  assert.deepEqual(restored, prev);
});

// ここから下は文言の検査。例ごとの意味の判断（AI）は検査しない。
const local = id => def.acceptance.find(a => a.id === id).text;
const guide = read('../docs/software-product.md').toString();

test('過去の合格を使うには、直近の実行の合格と、その版からの累積の差が影響しない根拠を求める', () => {
  for (const id of ['build-local.tests', 'build-local.gates']) {
    for (const must of [/直近の実行が合格/, /その実行の版から確かめる版までの累積の差/, /結果の有効性に影響しない根拠/]) assert.match(local(id), must, id);
  }
  for (const must of [/初回の受入と、影響範囲を特定できない変更では、すべてを通す/, /引用しただけの版を起点にしない/, /有効と説明できない検査は、確かめる版で流し直す/,
    /差があることだけを理由に、すべての検査を求めない/, /失敗・中断・未実施を合格に数えない/]) assert.match(local('build-local.gates'), must);
});

test('有効性を確かめる差の種類は、条件と利用ガイドでそろう', () => {
  for (const kind of ['検査対象', '試験コード・検証器', '受入条件・判定基準・工程定義', '依存', '実行環境・設定']) {
    assert.ok(local('build-local.gates').includes(kind), kind);
    assert.ok(guide.includes(`   - ${kind}`), kind);
  }
});

test('1.12.0 は構成の照合と各工程の判断を補い、旧版の条件と承認範囲を維持する', () => {
  const bytes = read('../archive/bbfdf9bf/definitions/software-product.json');
  assert.equal(createHash('sha256').update(bytes).digest('hex'), 'bbfdf9bfe4e87c1212ac499d3c26ce8f1aad1e237a8119fb29e8f09e9678e7a3');
  const prev = JSON.parse(bytes);
  const restored = structuredClone(def);
  restored.version = prev.version;
  const byId = new Map(restored.acceptance.map(a => [a.id, a]));
  function addition(id) {
    const a = byId.get(id);
    const original = prev.acceptance.find(x => x.id === id).text;
    assert.ok(a.text.startsWith(original), id);
    const extra = a.text.slice(original.length);
    a.text = original;
    return extra;
  }
  const scope = addition('process.complete');
  for (const term of ['参考資料', '原文', '逆に', '構成一覧・検証対象・受入対象', '追加・分割・統合・削除', '個別判断', '未承認・未達・未実施・後送り'])
    assert.ok(scope.includes(term), term);
  for (const p of restored.phases) {
    const id = p.id === 'release' ? 'release.decision' : p.acceptance.find(k => byId.get(k).checkedBy === '人');
    assert.ok(p.acceptance.includes(id), p.id);
    const text = addition(id);
    assert.match(text, /process\.complete/);
    assert.match(text, p.id === 'release' ? /公開を認めない/ : /受入依頼前.*種類・対象・版・範囲.*受入を依頼しない/);
  }
  assert.deepEqual(restored, prev);
});
