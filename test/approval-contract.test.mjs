// 完了・確認・承認・職務分離の共通契約（format 2）。設計 docs/approval-policy-contract.md。試験の番号は §8.1 の AP-T*
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { check } from '../src/check.mjs';
import { checkFixture } from '../scripts/fixture.mjs';
import { checkPolicyLayers, digest, resolvePolicy } from '../src/policy.mjs';

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const has = (problems, text) => problems.some((p) => p.includes(text));

// 小さな format 2 の定義：作る（AI 検証＋完了）→ 決める（確認＋2 つの承認）
const base = () => ({
  format: 2, id: 'approval-sample', version: '1.0.0', title: '見本', purpose: '検証',
  phases: [
    { id: 'make', name: '作る', purpose: '作る', after: [], deliverables: ['draft'], acceptance: ['make.verified', 'make.done'] },
    { id: 'decide', name: '決める', purpose: '決める', after: ['make'], deliverables: ['decision'], acceptance: ['decide.checked', 'decide.finance', 'decide.legal'] },
  ],
  deliverables: [
    { id: 'draft', name: '下書き', form: '文書', outline: [{ heading: '本文', describe: '内容' }] },
    { id: 'decision', name: '判断', form: '文書', outline: [{ heading: '判断', describe: '内容' }] },
  ],
  roles: [{ id: 'maker', name: '担当' }, { id: 'owner', name: '責任者' }, { id: 'finance', name: '財務' }, { id: 'legal', name: '法務' }],
  acceptance: [
    { id: 'make.verified', kind: 'verification', checkedBy: 'AI', target: 'draft', text: '形が合っている' },
    { id: 'make.done', kind: 'completion', checkedBy: '人', target: 'draft', text: '担当者が終えた', performers: { roles: ['maker'] } },
    { id: 'decide.checked', kind: 'confirmation', checkedBy: '人', target: 'decision', text: '確かめた', approvers: { roles: ['owner'] } },
    { id: 'decide.finance', kind: 'approval', checkedBy: '人', target: 'decision', text: '財務の承認', approvers: { roles: ['finance'] } },
    { id: 'decide.legal', kind: 'approval', checkedBy: '人', target: 'decision', text: '法務の承認', approvers: { roles: ['legal'] } },
  ],
  separations: [
    { id: 'decide.independent', type: 'distinct-persons', conditions: ['decide.finance', 'decide.legal'], applies: 'when-policy', text: '財務と法務を別人に' },
    { id: 'decide.not-maker', type: 'not-performer', conditions: ['decide.checked'], applies: 'always' },
  ],
});
const acc = (def, id) => def.acceptance.find((a) => a.id === id);

test('AP-T1: 公開した定義と見本は、今までどおり format 1 のまま通る', () => {
  for (const file of readdirSync(new URL('../definitions/', import.meta.url))) {
    const def = read(`../definitions/${file}`);
    assert.equal(def.format, 1, file);
    assert.deepEqual(check(def), [], file);
  }
});

test('AP-T2: format 1 の定義に kind・performers・separations は書けない', () => {
  const def = read('../definitions/new-business-planning.json');
  assert.ok(has(check({ ...def, acceptance: def.acceptance.map((a, i) => (i ? a : { ...a, kind: 'verification' })) }), 'kind は format 2 の欄'));
  assert.ok(has(check({ ...def, acceptance: def.acceptance.map((a) => (a.id === 'learning.approved' ? { ...a, performers: { roles: ['planning-owner'] } } : a)) }), 'performers は format 2 の欄'));
  assert.ok(has(check({ ...def, separations: [] }), 'separations は format 2 の欄'));
  assert.ok(has(check({ ...def, format: 3 }), 'format'));
});

test('AP-T3: format 2 では kind が要り、checkedBy と合う', () => {
  assert.deepEqual(check(base()), []);
  const noKind = base(); delete acc(noKind, 'decide.checked').kind;
  assert.ok(has(check(noKind), '達成条件 decide.checked: kind は'));
  const aiApproval = base(); acc(aiApproval, 'decide.finance').checkedBy = 'AI';
  assert.ok(has(check(aiApproval), 'kind approval の checkedBy は 人'));
  const humanVerification = base(); acc(humanVerification, 'make.verified').checkedBy = '人';
  assert.ok(has(check(humanVerification), 'kind verification の checkedBy は AI'));
});

test('AP-T4: approvers は confirmation・approval だけ、performers は completion だけ', () => {
  const a = base(); acc(a, 'make.done').approvers = { roles: ['maker'] };
  assert.ok(has(check(a), 'approvers は confirmation・approval にだけ書ける'));
  const b = base(); acc(b, 'make.verified').approvers = { roles: ['owner'] };
  assert.ok(has(check(b), 'approvers は confirmation・approval にだけ書ける'));
  const c = base(); acc(c, 'decide.checked').performers = { roles: ['maker'] };
  assert.ok(has(check(c), 'performers は completion にだけ書ける'));
  const d = base(); acc(d, 'make.done').performers = { roles: ['nobody'] };
  assert.ok(has(check(d), '役割 nobody が無い'));
  const e = base(); acc(e, 'make.done').performers = { roles: ['maker', 'maker'] };
  assert.ok(has(check(e), 'performers の roles が重なっている'));
});

test('AP-T5: AI 検証だけの工程と、完了が 2 つの工程は作れない', () => {
  const a = base(); a.phases[0].acceptance = ['make.verified']; a.acceptance = a.acceptance.filter((x) => x.id !== 'make.done'); a.roles = a.roles.filter((r) => r.id !== 'maker');
  assert.ok(has(check(a), '工程 make: completion・confirmation・approval のどれかが要る'));
  const b = base(); b.acceptance.push({ id: 'make.done2', kind: 'completion', checkedBy: '人', target: 'draft', text: 'もう一度' }); b.phases[0].acceptance.push('make.done2');
  assert.ok(has(check(b), '工程 make: completion は 1 つまで'));
});

test('AP-T6: 完了と AI 検証だけの工程（人の確認が要らない工程）を通す。performers だけに出る役割も使われている', () => {
  const def = base();
  assert.deepEqual(acc(def, 'make.done').approvers, undefined);
  assert.deepEqual(check(def), []);
  // performers を外すと maker はどこでも使われない
  const lost = base(); delete acc(lost, 'make.done').performers;
  assert.ok(has(check(lost), '役割 maker: どの達成条件でも使われていない'));
});

test('AP-T7: 職務分離の宣言を検査する', () => {
  const sep = (patch) => { const d = base(); d.separations = [{ ...d.separations[0], ...patch }]; return check(d); };
  assert.ok(has(sep({ conditions: ['nothing', 'decide.legal'] }), '達成条件 nothing が無い'));
  assert.ok(has(sep({ conditions: ['make.done', 'decide.legal'] }), 'make.done は confirmation か approval にする'));
  assert.ok(has(sep({ conditions: ['decide.finance'] }), 'distinct-persons には 2 つ以上の条件が要る'));
  assert.ok(has(sep({ conditions: ['decide.finance', 'decide.finance'] }), 'conditions が重なっている'));
  assert.ok(has(sep({ applies: 'sometimes' }), '/separations/0/applies'));
  assert.ok(has(sep({ id: 'decide.checked' }), '職務分離の id が違うか重なっている'));
  // 別の成果物を対象にする条件どうしの distinct-persons（同じ対象版で照らせない）
  const d = base(); d.acceptance.push({ id: 'make.reviewed', kind: 'approval', checkedBy: '人', target: 'draft', text: '下書きの承認', approvers: { roles: ['owner'] } }); d.phases[0].acceptance.push('make.reviewed');
  d.separations = [{ id: 'x', type: 'distinct-persons', conditions: ['make.reviewed', 'decide.finance'], applies: 'always' }];
  assert.ok(has(check(d), 'distinct-persons の条件は同じ成果物を対象にする'));
  // 作業単位：同じ成果物でも、条件を使う工程の per が違う・per の有無が混ざる組は断る。同じ per なら通す
  const units = (perA, perB) => {
    const u = base();
    u.items = [{ id: 'unit-a', name: 'A', idForm: 'A-{nn}' }, { id: 'unit-b', name: 'B', idForm: 'B-{nn}' }];
    u.deliverables[0].outline = [{ heading: 'A', describe: 'A', item: 'unit-a' }, { heading: 'B', describe: 'B', item: 'unit-b' }];
    u.phases = [
      u.phases[0],
      { id: 'review-a', name: 'A', purpose: 'A', after: ['make'], deliverables: ['decision'], acceptance: ['decide.checked', 'decide.finance'], ...(perA ? { per: perA } : {}) },
      { id: 'review-b', name: 'B', purpose: 'B', after: ['make'], deliverables: ['decision'], acceptance: ['decide.legal'], ...(perB ? { per: perB } : {}) },
    ];
    return check(u);
  };
  const perA = { item: 'unit-a', from: 'draft' }, perB = { item: 'unit-b', from: 'draft' };
  assert.ok(has(units(perA, perB), 'distinct-persons の条件は、作業単位（工程の per）がそろう工程で使う'));
  assert.ok(has(units(perA, undefined), 'distinct-persons の条件は、作業単位（工程の per）がそろう工程で使う'));
  assert.deepEqual(units(perA, perA), []);
  assert.deepEqual(units(undefined, undefined), []);
});

// §7 の移行表どおりに format 2 へ写す（定義の新版は S4。ここでは契約で書けることと、見本がそのまま通ることを確かめる）
const NBP_KIND = {
  'process.approved': 'confirmation', 'opportunity.approved': 'confirmation', 'hypothesis.gate': 'confirmation', 'market.approved': 'confirmation',
  'business-model.approved': 'confirmation', 'execution.approved': 'confirmation', 'business-case.approved': 'confirmation', 'risk.approved': 'confirmation',
  'investment.finance-approved': 'approval', 'investment.risk-approved': 'approval', 'plan-document.approved': 'confirmation', 'deck.approved': 'confirmation',
  'decision.approved': 'approval', 'learning.approved': 'confirmation',
};
const BPI_KIND = {
  'process.approved': 'confirmation', 'baseline.approved': 'confirmation', 'compare.prepared': 'completion', 'compare.approved': 'confirmation',
  'authorize.approved': 'approval', 'trial.recorded': 'completion', 'trial.approved': 'approval', 'measure.approved': 'confirmation', 'decision.approved': 'approval',
};
function migrate(def, kinds, retired, separations) {
  const acceptance = def.acceptance.filter((a) => !retired.includes(a.id)).map((a) => {
    if (a.checkedBy === 'AI') return { ...a, kind: 'verification' };
    const kind = kinds[a.id];
    assert.ok(kind, `移行表に無い人の条件: ${a.id}`);
    if (kind !== 'completion') return { ...a, kind };
    const { approvers, ...rest } = a;
    return { ...rest, kind, performers: { roles: approvers.roles } };
  });
  const phases = def.phases.map((p) => ({ ...p, acceptance: p.acceptance.filter((x) => !retired.includes(x)) }));
  return { ...def, format: 2, phases, acceptance, separations };
}
const nbp = () => migrate(read('../definitions/new-business-planning.json'), NBP_KIND, ['investment.committee'], [
  { id: 'investment.independent-reviews', type: 'distinct-persons', conditions: ['investment.finance-approved', 'investment.risk-approved'], applies: 'when-policy', text: '財務審査と法務・リスク審査を別の自然人が行う' },
]);
const bpi = () => migrate(read('../definitions/business-process-improvement.json'), BPI_KIND, [], [
  { id: 'compare.independent', type: 'not-performer', conditions: ['compare.approved'], applies: 'when-policy', text: '比較の作成者・提出者とは別の自然人が確かめる' },
  { id: 'trial.independent', type: 'not-performer', conditions: ['trial.approved'], applies: 'when-policy', text: '試行の実施者・記録者とは別の自然人が承認する' },
]);

test('AP-T8: 移行表どおりの新規事業計画・業務改善の format 2 版が通り、見本もそのまま通る', () => {
  for (const [def, id] of [[nbp(), 'new-business-planning'], [bpi(), 'business-process-improvement']]) {
    assert.deepEqual(check(def), [], id);
    for (const f of readdirSync(new URL(`../fixtures/${id}/`, import.meta.url)).filter((x) => x.endsWith('.json')))
      assert.deepEqual(checkFixture(def, read(`../fixtures/${id}/${f}`)), [], `${id}/${f}`);
  }
  // 全工程に人の手（完了・確認・承認）があり、正式承認は投資・経営判断・試行だけ
  assert.deepEqual(nbp().acceptance.filter((a) => a.kind === 'approval').map((a) => a.id).sort(), ['decision.approved', 'investment.finance-approved', 'investment.risk-approved']);
  assert.deepEqual(bpi().acceptance.filter((a) => a.kind === 'approval').map((a) => a.id).sort(), ['authorize.approved', 'decision.approved', 'trial.approved']);
  // 役割と人数は変えない（completion にした 2 条件は approvers を performers に移す）
  const before = read('../definitions/business-process-improvement.json');
  for (const a of bpi().acceptance) {
    const was = before.acceptance.find((x) => x.id === a.id);
    assert.deepEqual(a.approvers ?? a.performers ?? null, was.approvers ? (a.performers ? { roles: was.approvers.roles } : was.approvers) : null, a.id);
  }
});

test('AP-T11: 生成した validator は schema と同じく format 2 の欄を受け、知らない欄を断る', () => {
  const extra = base(); extra.separations[0].owner = 'x';
  assert.ok(has(check(extra), '/separations/0'));
  const kind = base(); acc(kind, 'make.done').kind = 'review';
  assert.ok(has(check(kind), '/acceptance/1/kind'));
});

// §5.1 工程の仕事の場（OWD #46）。not-performer の作業者の集合を Host が確定できるかを、定義の意味として分ける
const withWork = (def, work) => ({ ...def, phases: def.phases.map((p) => (work[p.id] ? { ...p, work: work[p.id] } : p)) });

test('AP-T12: 工程の仕事の場（work）は format 2 の欄で、host・external のどちらか。書かなければ未分類', () => {
  assert.deepEqual(check(withWork(base(), { make: 'host', decide: 'external' })), []);
  assert.deepEqual(check(base()), [], '書かなくてよい（未分類）');
  const f1 = read('../definitions/business-process-improvement.json');
  assert.ok(has(check(withWork(f1, { trial: 'external' })), '工程 trial: work は format 2 の欄'));
  assert.ok(has(check(withWork(base(), { make: 'inside' })), '/phases/0/work'), '知らない値は schema で落ちる');
  assert.ok(has(check(withWork(base(), { make: 'unclassified' })), '/phases/0/work'), '未分類は書かずに表す');
});

test('AP-T12: 受入例 D2 の正の例が通る業務改善の版：比較の作成は host、試行の実施は external と分ける', async () => {
  const def = withWork(bpi(), { process: 'host', baseline: 'host', compare: 'host', authorize: 'host', trial: 'external', measure: 'host' });
  assert.deepEqual(check(def), []);
  for (const f of readdirSync(new URL('../fixtures/business-process-improvement/', import.meta.url)).filter((x) => x.endsWith('.json')))
    assert.deepEqual(checkFixture(def, read(`../fixtures/business-process-improvement/${f}`)), [], f);
  // 独立確認を求める方針：分離が効き、分類は実効の工程にそのまま出る（Host は判定の時にここから読む）
  const r = resolvePolicy(def, [{ id: 'workspace', mandatory: [{ type: 'enable-separation', separation: 'compare.independent' }, { type: 'enable-separation', separation: 'trial.independent' }] }]);
  assert.deepEqual(r.problems, []);
  assert.deepEqual(r.separations.filter((s) => s.active).map((s) => s.id).sort(), ['compare.independent', 'trial.independent']);
  assert.equal(r.phases.find((p) => p.id === 'trial').work, 'external');
  assert.equal(r.phases.find((p) => p.id === 'compare').work, 'host');
  // 方針で host の工程を external にできる。逆はできない
  const raised = resolvePolicy(def, [{ id: 'workspace', mandatory: [{ type: 'classify-work', phase: 'compare', work: 'external' }] }]);
  assert.deepEqual([raised.phases.find((p) => p.id === 'compare').work, raised.phases.find((p) => p.id === 'compare').workOrigin], ['external', ['workspace']]);
  const lowered = resolvePolicy(def, [{ id: 'workspace', mandatory: [{ type: 'classify-work', phase: 'trial', work: 'host' }] }]);
  assert.equal(lowered.phases.find((p) => p.id === 'trial').work, 'external');
  assert.ok(lowered.problems.some((p) => p.includes('external へだけ')));
  // 分類を既定にして委任し、下の層が外して host に戻す道は無い（#47 の Ryo のレビュー P2）。分類は必須でだけ足せる
  const viaDefault = [{ id: 'workspace', defaults: [{ name: 'compare-external', requirement: { type: 'classify-work', phase: 'compare', work: 'external' } }], delegable: ['compare-external'] }, { id: 'project', overrides: [{ name: 'compare-external', with: null }] }];
  const undone = resolvePolicy(def, viaDefault);
  assert.equal(undone.phases.find((p) => p.id === 'compare').work, 'host', '既定の分類は効かせない（効かせてから外せる形にしない）');
  assert.ok(undone.problems.some((p) => p.includes('必須（mandatory）にだけ書ける')));
  assert.ok(checkPolicyLayers(viaDefault).every((p) => undone.problems.includes(p)), 'checkPolicyLayers と resolvePolicy の問題がそろう');
  // 分類は定義の digest と実効の方針に入る（変えれば証跡の鍵が変わる）
  assert.notEqual(await digest(def), await digest(withWork(def, { compare: 'external' })));
  assert.notEqual(await digest(r.phases), await digest(raised.phases));
});
