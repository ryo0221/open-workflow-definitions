// 方針の要求の合成（AP-T9）と正準化・digest（AP-T10）。見本は conformance/ にあり、使う側も同じ見本で自分の実装を試せる
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { check } from '../src/check.mjs';
import { canonicalJson, checkPolicyLayers, digest, resolvePolicy } from '../src/policy.mjs';

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const policy = read('../conformance/policy/cases.json');
const jcs = read('../conformance/jcs/cases.json');

test('AP-T9: 見本の定義は format 2 の定義として通る', () => {
  assert.deepEqual(check(policy.definition), []);
});

for (const c of policy.cases) {
  test(`AP-T9: ${c.title}`, () => {
    const before = JSON.stringify(policy.definition);
    const r = resolvePolicy(policy.definition, c.layers);
    assert.equal(JSON.stringify(policy.definition), before, '定義を書き換えない');
    const byId = new Map(r.acceptance.map((a) => [a.id, a]));
    for (const [id, kind] of Object.entries(c.expect.kinds)) assert.equal(byId.get(id)?.kind, kind, id);
    for (const [id, n] of Object.entries(c.expect.counts)) assert.equal(byId.get(id)?.approvers?.count, n, id);
    // 定義の条件はどれも残る（消す・弱める・役割を外すことはできない）
    for (const a of policy.definition.acceptance) {
      const e = byId.get(a.id);
      assert.ok(e, `${a.id} が残る`);
      assert.deepEqual(e.approvers?.roles ?? null, a.approvers?.roles ?? null, `${a.id} の役割`);
      assert.ok((e.approvers?.count ?? 1) >= (a.approvers?.count ?? 1), `${a.id} の人数`);
      const rank = { verification: 0, completion: 1, confirmation: 2, approval: 3 };
      assert.ok(rank[e.kind] >= rank[a.kind], `${a.id} の種類`);
    }
    assert.deepEqual(r.acceptance.filter((a) => !a.origin.includes('definition')).map((a) => a.id), c.expect.added);
    for (const id of c.expect.added) assert.ok(r.phases.some((p) => p.acceptance.includes(id)), `${id} がどれかの工程に入る`);
    assert.deepEqual(r.separations.filter((s) => s.active).map((s) => s.id).sort(), [...c.expect.activeSeparations].sort());
    assert.deepEqual(r.operations, c.expect.operations);
    // 仕事の場（§5.1）：分類のある工程だけが work を持つ。見本が work を挙げていなければ定義の分類のまま
    const defWork = Object.fromEntries(policy.definition.phases.filter((p) => p.work).map((p) => [p.id, p.work]));
    assert.deepEqual(Object.fromEntries(r.phases.filter((p) => p.work).map((p) => [p.id, p.work])), c.expect.work ?? defWork);
    for (const [id, origin] of Object.entries(c.expect.workOrigin ?? {})) assert.deepEqual(r.phases.find((p) => p.id === id)?.workOrigin, origin, id);
    // 定義の分類は弱まらない：external は external のまま、host は host か external、未分類は未分類か external
    for (const p of policy.definition.phases) {
      const w = r.phases.find((x) => x.id === p.id).work;
      if (p.work === 'external') assert.equal(w, 'external', p.id);
      else if (p.work === 'host') assert.ok(w === 'host' || w === 'external', p.id);
      else assert.ok(w === undefined || w === 'external', p.id);
    }
    assert.equal(r.problems.length, c.expect.problems.length, r.problems.join(' / '));
    for (const p of c.expect.problems) assert.ok(r.problems.some((x) => x.includes(p)), `問題「${p}」が無い：${r.problems.join(' / ')}`);
  });
}

test('AP-T9: format 1 の定義には方針を合わせない（今までどおり）', () => {
  const r = resolvePolicy({ ...policy.definition, format: 1 }, [{ id: 'w', mandatory: [{ type: 'raise-kind', condition: 'decide.checked', to: 'approval' }] }]);
  assert.ok(r.problems.some((p) => p.includes('format 2 の定義だけ')));
  assert.equal(r.acceptance.find((a) => a.id === 'decide.checked').kind, 'confirmation');
});

test('AP-T9: 同じ入力なら同じ結果（層の順だけで決まる）', async () => {
  const c = policy.cases.find((x) => x.layers.length > 1);
  assert.equal(await digest(resolvePolicy(policy.definition, c.layers)), await digest(resolvePolicy(structuredClone(policy.definition), structuredClone(c.layers))));
});

for (const c of jcs.cases) {
  test(`AP-T10: ${c.title}`, async () => {
    const value = JSON.parse(c.input);
    assert.equal(canonicalJson(value), c.canonical);
    assert.equal(c.digest, 'sha256:' + createHash('sha256').update(c.canonical, 'utf8').digest('hex'), '見本の digest');
    assert.equal(await digest(value), c.digest);
  });
}

test('AP-T10: JSON で表せない値は正準化しない', () => {
  for (const v of [NaN, Infinity, undefined, () => 1, new Date(0), 1n, Array(1), Array(2), [1, , 2]]) assert.throws(() => canonicalJson(v));
  assert.equal(canonicalJson({ a: undefined, b: 1 }), '{"b":1}');
  // RFC 8785 §3.2.2.2：対になっていないサロゲートは値でも鍵でも誤り
  for (const v of [JSON.parse('"\\ud800"'), JSON.parse('"a\\udc00"'), JSON.parse('{"\\ud800":1}')]) assert.throws(() => canonicalJson(v));
  assert.equal(canonicalJson(JSON.parse('"\\ud83d\\ude00"')), '"😀"');
});

test('AP-T9: 形の悪い既定でも落ちずに問題として返す', () => {
  const bad = [
    { type: 'add-separation', separation: { id: 'x.sep', type: 'not-performer', conditions: 42 } },
    { type: 'add-separation', separation: null },
    { type: 'count', condition: ['decide.finance'], count: 2 },
    { type: 'add-condition', id: ['x'], phase: 'decide' },
  ];
  for (const requirement of bad) {
    const r = resolvePolicy(policy.definition, [{ id: 'w', defaults: [{ name: 'd', requirement }] }]);
    assert.equal(r.problems.length, 1, JSON.stringify(requirement));
  }
});

// 定義を見ない層の確かめ（format 1 の定義を使う Project でも、方針を保存する前に使う）
for (const c of policy.layerCases) {
  test(`checkPolicyLayers: ${c.title}`, () => {
    const problems = checkPolicyLayers(c.layers);
    assert.equal(problems.length, c.problems.length, problems.join(' / '));
    for (const p of c.problems) assert.ok(problems.some((x) => x.includes(p)), `問題「${p}」が無い：${problems.join(' / ')}`);
  });
}

test('checkPolicyLayers: 合成の見本で出る問題は resolvePolicy も出す（定義を見ない分だけを先に確かめる）', () => {
  for (const c of policy.cases) {
    const r = resolvePolicy(policy.definition, c.layers);
    // 委任の問題は、戻った先によって持ち主の名前が変わることがあるので、層と既定の名前で突き合わせる
    for (const p of checkPolicyLayers(c.layers)) assert.ok(r.problems.includes(p) || r.problems.some((x) => x.startsWith(p.split(' は ')[0] + ' は ')), `${c.title}: ${p}`);
  }
});

test('checkPolicyLayers: 並びでなければ問題にする', () => {
  assert.deepEqual(checkPolicyLayers({}), ['層は並びで渡す']);
  assert.deepEqual(checkPolicyLayers([]), []);
});
