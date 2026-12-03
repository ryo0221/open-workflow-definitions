// 工程候補の対応表・検査（IC-T1）、候補の digest（IC-T2）、承認した digest の候補だけの適用（IC-T3）。
// 見本は conformance/candidate にあり、使う側（Host）も同じ見本で自分の実装を試せる
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { check } from '../src/check.mjs';
import { candidateDigest, checkApplication, composeCandidate } from '../src/candidate.mjs';
import { digest } from '../src/policy.mjs';

const cases = JSON.parse(readFileSync(new URL('../conformance/candidate/cases.json', import.meta.url), 'utf8'));
const clone = (v) => JSON.parse(JSON.stringify(v));

// RFC 6902 の add・replace・remove（見本の patch に要る分だけ）
function patch(doc, ops) {
  const out = clone(doc);
  for (const { op, path, value } of ops) {
    const keys = path.split('/').slice(1).map((k) => k.replace(/~1/g, '/').replace(/~0/g, '~'));
    const last = keys.pop();
    const parent = keys.reduce((o, k) => o[Array.isArray(o) ? Number(k) : k], out);
    if (Array.isArray(parent)) {
      const i = last === '-' ? parent.length : Number(last);
      if (op === 'add') parent.splice(i, 0, value);
      else if (op === 'replace') parent[i] = value;
      else parent.splice(i, 1);
    } else if (op === 'remove') delete parent[last];
    else parent[last] = value;
  }
  return out;
}
const codes = (ps) => [...new Set(ps.map((p) => p.code))].sort();

test('IC-T1: 見本の今の定義は検査を通る', () => {
  assert.deepEqual(check(cases.input.base), []);
});

test('IC-T1: 対応表どおりに工程を足し、業務フローの分岐・差戻し・例外はメモとして残す', () => {
  const before = JSON.stringify(cases.input);
  const r = composeCandidate(cases.input);
  assert.equal(JSON.stringify(cases.input), before, '入力を書き換えない');
  assert.deepEqual(r.problems, []);
  assert.deepEqual(check(r.definition), []);
  assert.equal(r.definition.format, cases.input.base.format, 'format は変えない');
  assert.equal(r.definition.id, cases.input.base.id);
  assert.equal(r.definition.version, cases.input.base.version, '版の上げ方は使う側');
  assert.deepEqual(r.definition.phases.map((p) => p.id), ['process', ...cases.expect.added.phases]);
  // 今の要素はそのまま残る
  for (const k of ['phases', 'deliverables', 'acceptance', 'roles']) for (const x of cases.input.base[k]) assert.deepEqual(r.definition[k].find((y) => y.id === x.id), x, `${k} ${x.id}`);
  assert.deepEqual(r.trace.flow, cases.expect.flow);
  assert.deepEqual(r.trace.deferred, ['IMP-02']);
  // after に業務フローの作業・辺の id が無い
  const flowIds = new Set([...cases.input.handoff.flow.nodes, ...cases.input.handoff.flow.edges.map((e) => e.id)]);
  for (const p of r.definition.phases) for (const a of p.after) assert.ok(!flowIds.has(a), `${p.id} の after ${a}`);
});

for (const c of cases.cases) {
  test(`IC-T1: ${c.title}`, () => {
    const r = composeCandidate(patch(cases.input, c.patch));
    assert.deepEqual(codes(r.problems), [...c.codes].sort(), r.problems.map((p) => p.message).join(' / '));
  });
}

test('IC-T2: 候補の digest は見本の値と一致し、入力の鍵の順に左右されない', async () => {
  assert.equal(await candidateDigest(cases.input), cases.expect.digest);
  const reorder = (v) => (Array.isArray(v) ? v.map(reorder) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).reverse().map(([k, x]) => [k, reorder(x)])) : v);
  assert.equal(await candidateDigest(reorder(cases.input)), cases.expect.digest);
});

test('IC-T2: 問題のある候補には digest を出さない', async () => {
  await assert.rejects(candidateDigest(patch(cases.input, cases.cases[0].patch)), /digest を出さない/);
});

for (const c of cases.approvalCases) {
  test(`IC-T3: ${c.title}`, async () => {
    const approval = { candidate: cases.expect.digest, decision: c.decision };
    const input = patch(cases.input, c.patch);
    const current = patch(cases.input.base, c.currentPatch);
    const r = await checkApplication(input, current, approval);
    assert.equal(r.ok, c.ok);
    assert.deepEqual(codes(r.problems), [...c.codes].sort());
    if (c.ok) {
      assert.equal(r.digest, cases.expect.digest);
      assert.deepEqual(r.definition, composeCandidate(input).definition);
    } else assert.equal(r.definition, null, '承認の無い候補の定義は返さない');
  });
}

test('IC-T3: 承認した digest は今の定義の digest と別（今の定義だけが変わっても気づける）', async () => {
  assert.notEqual(cases.expect.digest, await digest(cases.input.base));
});

test('IC-T3: 判定を待つ間に入力を書き換えても、写し取った候補で判定する', async () => {
  const input = clone(cases.input);
  const pending = checkApplication(input, input.base, { candidate: cases.expect.digest, decision: 'approved' });
  input.base.title = '待っている間に直した題';
  input.mapping.rows[0].add.acceptance[0].text = '待っている間に直した文';
  const r = await pending;
  assert.equal(r.ok, true);
  assert.equal(r.digest, cases.expect.digest);
  assert.equal(r.definition.title, cases.input.base.title, '返す定義は写し取った候補のもの');
  // 書き換えた後の入力と今の定義で判定し直すと、前の承認は効かない
  const again = await checkApplication(input, input.base, { candidate: cases.expect.digest, decision: 'approved' });
  assert.deepEqual(codes(again.problems), ['stale-approval']);
});

test('IC-T1: 形の崩れた入力でも例外を投げずに問題を返す', async () => {
  for (const bad of [null, {}, { base: cases.input.base }, { ...cases.input, mapping: { rows: [{ improvement: 'IMP-01', add: { phases: 'x', acceptance: {} } }] } }, { ...cases.input, handoff: { ...cases.input.handoff, flow: { nodes: 'x', edges: {} } } }]) {
    const r = composeCandidate(bad);
    assert.ok(r.problems.length > 0);
    const a = await checkApplication(bad, cases.input.base, { candidate: cases.expect.digest, decision: 'approved' });
    assert.deepEqual(codes(a.problems), ['candidate-invalid']);
  }
});
