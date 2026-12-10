import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const definition = JSON.parse(readFileSync(new URL('../definitions/software-refactoring.json', import.meta.url), 'utf8'));
const kinds = sections => sections.flatMap(section => [
  ...(section.item ? [section.item] : []),
  ...kinds(section.children ?? []),
]);
const ownerOf = kind => definition.deliverables.find(deliverable => kinds(deliverable.outline).includes(kind));
const allows = (from, to) => definition.rules.some(rule =>
  rule.type === 'cites' && rule.from === from && rule.to.includes(to));

// This checks the definition's declaration, not PaoBub's runtime or UI.
const phaseOf = id => definition.phases.find(p => p.id === id);
const producer = deliverable => definition.phases.find(p => (p.deliverables ?? []).includes(deliverable));
const upstreamOf = id => {
  const seen = new Set();
  const walk = p => { for (const a of phaseOf(p).after ?? []) if (!seen.has(a)) { seen.add(a); walk(a); } };
  walk(id);
  return seen;
};

test('2.0.0〜：工程は inventory → root-cause → contracts → architecture → plan → implement → verify → adopt', () => {
  assert.deepEqual(definition.phases.map(p => p.id), ['inventory', 'root-cause', 'contracts', 'architecture', 'plan', 'implement', 'verify', 'adopt']);
  assert.deepEqual(phaseOf('root-cause').after, ['inventory']);
  assert.deepEqual(phaseOf('contracts').after, ['root-cause']);
  assert.deepEqual(phaseOf('architecture').after, ['contracts']);
  assert.deepEqual(phaseOf('plan').after, ['architecture']);
  // 横断の工程：変更単位ごとに繰り返さない
  for (const id of ['root-cause', 'architecture']) assert.equal(phaseOf(id).per, undefined);
});

test('成果物の uses は、同じ工程か上流の工程（after をたどった工程）の成果物だけを指す', () => {
  for (const d of definition.deliverables) {
    const own = producer(d.id).id;
    const allowed = new Set([own, ...upstreamOf(own)]);
    for (const u of d.uses ?? []) assert.ok(allowed.has(producer(u).id), `${d.id} が下流の ${u} を使う`);
  }
});

const usesClosure = id => {
  const seen = new Set();
  const walk = x => { for (const u of definition.deliverables.find(d => d.id === x).uses ?? []) if (!seen.has(u)) { seen.add(u); walk(u); } };
  walk(id);
  return seen;
};

test('引用は下流の項目から、その成果物が uses でたどれる（か同じ成果物の）項目へ向く', () => {
  for (const r of definition.rules.filter(r => r.type === 'cites')) {
    const from = ownerOf(r.from);
    for (const to of r.to) {
      const up = ownerOf(to);
      assert.ok(from.id === up.id || usesClosure(from.id).has(up.id), `${r.id}: ${from.id} から ${up.id} を uses でたどれない`);
    }
  }
});

test('構成要素から変更単位への旧い引用（CP → RF）を残さず、変更単位から構成要素・保証へ引用する', () => {
  assert.equal(definition.rules.some(r => r.id === 'component-cites-change'), false);
  assert.equal(allows('component', 'change'), false, '上流の CP から下流の RF を引用しない');
  assert.ok(allows('change', 'component'));
  assert.ok(allows('change', 'assurance'));
  assert.equal(ownerOf('component').id, 'dependency-map');
  assert.equal(producer('dependency-map').id, 'architecture');
  assert.ok(ownerOf('change').uses.includes('dependency-map'));
  assert.ok(ownerOf('change').uses.includes('assurance-ledger'));
});

test('原因は指摘を引用し、原因に入らない指摘・保証の無い原因・変更単位の無い保証は理由で除ける', () => {
  assert.deepEqual(definition.rules.find(r => r.id === 'cause-cites-finding'), { id: 'cause-cites-finding', type: 'cites', from: 'cause', to: ['finding'], min: 1 });
  for (const [id, of, by] of [['finding-covered-by-cause', 'finding', 'cause'], ['cause-covered-by-assurance', 'cause', 'assurance'], ['assurance-covered-by-change', 'assurance', 'change']]) {
    const r = definition.rules.find(x => x.id === id);
    assert.deepEqual({ type: r.type, of: r.of, by: r.by, exempt: r.exempt }, { type: 'covered', of, by: [by], exempt: true }, id);
  }
  for (const [id, to] of [['assurance-cites-contract', 'contract'], ['assurance-cites-component', 'component']]) {
    assert.equal(definition.rules.find(r => r.id === id).min, 1, `保証の配置は ${to} を必ず引用する`);
  }
});

test('設計の判断を新旧の工程で二重に要求しない（plan の構成・設計承認の条件は architecture へ移す）', () => {
  const ids = definition.acceptance.map(a => a.id);
  for (const gone of ['plan.structure', 'plan.rationale', 'plan.design-approved']) assert.equal(ids.includes(gone), false, gone);
  assert.deepEqual(phaseOf('plan').acceptance, ['plan.traced', 'plan.sliced', 'plan.approved']);
  assert.deepEqual(phaseOf('plan').deliverables, ['change-plan']);
  assert.deepEqual(phaseOf('architecture').deliverables, ['dependency-map', 'assurance-ledger', 'design-review']);
  const humans = id => phaseOf(id).acceptance.filter(a => definition.acceptance.find(x => x.id === a).checkedBy === '人');
  // 人の承認は工程ごとに 1 つ。plan の 2 つ（変更単位・設計判断）を architecture と plan に分け、root-cause に 1 つ足す（RF ごとには増えない）
  for (const id of ['root-cause', 'architecture', 'plan']) assert.equal(humans(id).length, 1, id);
  for (const a of definition.acceptance) {
    for (const id of a.rules ?? []) assert.ok(definition.rules.some(rule => rule.id === id), `規則の参照切れ: ${id}`);
  }
});

test('契約に関わる依存から契約への引用が、成果物の uses と同じ上流を指す', () => {
  const rule = definition.rules.find(entry => entry.id === 'dependency-cites-contract');
  assert.deepEqual(rule, { id: 'dependency-cites-contract', type: 'cites', from: 'dependency', to: ['contract'], min: 0 });
  const downstream = ownerOf('dependency'), upstream = ownerOf('contract');
  assert.equal(downstream.id, 'dependency-map');
  assert.equal(upstream.id, 'contract-ledger');
  assert.ok(downstream.uses.includes(upstream.id));
  assert.equal(allows('contract', 'dependency'), false, '逆向きCTからDPの規則を置かない');
  assert.ok(definition.acceptance.find(entry => entry.id === 'architecture.structure').rules.includes(rule.id));
});

test('既存の必須網羅を弱めない', () => {
  for (const id of ['change-cites-finding', 'change-cites-contract']) {
    assert.equal(definition.rules.find(entry => entry.id === id).min, 1);
  }
  for (const id of ['change-covered-by-check', 'contract-covered-by-check']) {
    const coverage = definition.rules.find(entry => entry.id === id);
    assert.equal(coverage.type, 'covered');
    assert.deepEqual(coverage.by, ['check']);
    assert.notEqual(coverage.exempt, true);
  }
});

test('1.2.0 は archive に固定し、バイト列が変わらない', () => {
  const bytes = readFileSync(new URL('../archive/ecef1244/definitions/software-refactoring.json', import.meta.url));
  assert.equal(createHash('sha256').update(bytes).digest('hex'), 'ecef12444b9afdad2114d8a1bf796e416f2d78dc3dfa4ec319a98ec5e859f721');
  assert.equal(JSON.parse(bytes).version, '1.2.0');
});

test('1.2.0 から変えない：implement と verify は変更単位ごとに繰り返し、adopt は全単位を束ねる', () => {
  const phase = id => definition.phases.find(p => p.id === id);
  for (const id of ['implement', 'verify']) assert.deepEqual(phase(id).per, { item: 'change', from: 'change-plan' });
  for (const id of ['inventory', 'root-cause', 'contracts', 'architecture', 'plan', 'adopt']) assert.equal(phase(id).per, undefined);
  const change = definition.items.find(i => i.id === 'change');
  assert.deepEqual(change.work, { needs: '依存', mergeAfter: '取り込みの順', decisions: '要る判断', scope: '範囲', reads: '頼る道筋', shared: '共有資源', stream: '流れ' });
  // 欄の名前は change-plan の説明に同じ文字列で書く（計画を書く人と読む道具が同じ名前を使う）
  const describe = ownerOf('change').outline.find(o => o.item === 'change').describe;
  for (const name of Object.values(change.work)) assert.ok(describe.includes(`「${name}`), name);
});

test('見本：保証の所在（構成要素）が無い保証・指摘を引用しない原因・理由なく原因から外した指摘は通らない', async () => {
  const { checkFixture } = await import('../scripts/fixture.mjs');
  const base = JSON.parse(readFileSync(new URL('../fixtures/software-refactoring/approval-entrances.json', import.meta.url), 'utf8'));
  const has = (problems, text) => problems.some(p => p.includes(text));
  assert.deepEqual(checkFixture(definition, base), []);
  const noOwner = structuredClone(base);
  noOwner.deliverables['assurance-ledger'].items[0].cites = ['CT-001', 'RC-001'];
  assert.ok(has(checkFixture(definition, noOwner), 'AS-001'), '保証の所在が無い');
  const loose = structuredClone(base);
  loose.deliverables['cause-analysis'].items[1].cites = [];
  assert.ok(has(checkFixture(definition, loose), 'RC-002'), '指摘を引用しない原因');
  const silent = structuredClone(base);
  silent.exceptions = silent.exceptions.filter(x => x.rule !== 'finding-covered-by-cause');
  assert.ok(has(checkFixture(definition, silent), 'FD-004'), '理由なく原因から外した指摘');
  const upstream = structuredClone(base);
  upstream.deliverables['dependency-map'].items[0].cites = ['RF-001'];
  assert.ok(has(checkFixture(definition, upstream), 'CP-001'), '構成要素から変更単位への旧い向きの引用');
});

const archived200 = JSON.parse(readFileSync(new URL('../archive/74f8f217/definitions/software-refactoring.json', import.meta.url), 'utf8'));

test('2.0.0 は archive に固定し、バイト列が変わらない', () => {
  const bytes = readFileSync(new URL('../archive/74f8f217/definitions/software-refactoring.json', import.meta.url));
  assert.equal(createHash('sha256').update(bytes).digest('hex'), '74f8f217e692a926b3caeaea137db3dcaa4e317a1e0befc07c558bbff806722e');
  assert.equal(JSON.parse(bytes).version, '2.0.0');
});

test('2.1.0：8 工程と人の承認の数は 2.0.0 から変えない（足すのは AI が確かめる条件だけ）', () => {
  assert.equal(definition.version, '2.1.0');
  assert.deepEqual(definition.phases.map(p => [p.id, p.after, p.deliverables, p.per]), archived200.phases.map(p => [p.id, p.after, p.deliverables, p.per]));
  const humans = d => d.acceptance.filter(a => a.checkedBy === '人').map(a => a.id).sort();
  assert.deepEqual(humans(definition), humans(archived200));
  const added = definition.acceptance.filter(a => !archived200.acceptance.some(x => x.id === a.id));
  assert.deepEqual(added.map(a => a.id).sort(), ['adopt.measured', 'architecture.metrics', 'inventory.sources']);
  for (const a of added) assert.equal(a.checkedBy, 'AI', a.id);
  // 2.0.0 の規則は消さず、最低数も下げない
  for (const r of archived200.rules) assert.deepEqual(definition.rules.find(x => x.id === r.id), r, r.id);
});

test('2.1.0：調べた資料（SR）は inventory で記録し、指摘・原因から引用できる', () => {
  assert.equal(ownerOf('source').id, 'baseline-note');
  assert.equal(producer('baseline-note').id, 'inventory');
  for (const from of ['finding', 'cause']) assert.ok(allows(from, 'source'), from);
  const describe = ownerOf('source').outline.find(o => o.item === 'source').describe;
  for (const name of ['参照先', '対象版', '取得時点', '調査結果', '根拠', '反証', '未確認', '確かめの状態']) assert.ok(describe.includes(`「${name}`), name);
});

test('2.1.0：評価指標（MT）は実装の前（architecture）に決め、改善前の基準を引用し、測定は MT を引用する', () => {
  assert.equal(ownerOf('metric').id, 'design-review');
  assert.equal(producer('design-review').id, 'architecture');
  assert.equal(definition.rules.find(r => r.id === 'metric-cites-baseline').min, 1);
  assert.equal(definition.rules.find(r => r.id === 'measurement-cites-metric').min, 1);
  assert.ok(allows('metric', 'cause'));
  assert.ok(allows('change', 'metric'));
  assert.equal(allows('cause', 'metric'), false, '上流の原因から下流の評価指標を引用しない');
  // 各 MT は、最終結果（RE）を必ず持つ（測定不能・保留も RE に理由を書く）。変更単位と単位ごとの測定は、測るだけにする理由で除ける
  assert.equal(ownerOf('result').id, 'completion-record');
  const strict = definition.rules.find(r => r.id === 'metric-covered-by-result');
  assert.deepEqual({ type: strict.type, of: strict.of, by: strict.by, exempt: strict.exempt }, { type: 'covered', of: 'metric', by: ['result'], exempt: undefined });
  assert.equal(definition.rules.find(r => r.id === 'result-cites-metric').min, 1);
  assert.ok(definition.acceptance.find(a => a.id === 'adopt.measured').rules.includes('metric-covered-by-result'));
  // 単位の直前・直後と、開始時の基準からの累積を分ける。開始時の基準値と改訂の履歴を残す
  const me = ownerOf('measurement').outline.find(o => o.item === 'measurement').describe;
  for (const name of ['比較の種類', '直前の版', '直後の版']) assert.ok(me.includes(`「${name}`), name);
  const mt = ownerOf('metric').outline.find(o => o.item === 'metric').describe;
  for (const name of ['重要度', '開始時の基準値', '改訂の履歴']) assert.ok(mt.includes(`「${name}`), name);
  const re = ownerOf('result').outline.find(o => o.item === 'result').describe;
  for (const name of ['開始時の基準値', '最終の値', '判定']) assert.ok(re.includes(`「${name}`), name);
  assert.ok(re.includes('相殺しない'));
  for (const [id, of, by] of [['cause-covered-by-metric', 'cause', 'metric'], ['metric-covered-by-change', 'metric', 'change'], ['metric-covered-by-measurement', 'metric', 'measurement']]) {
    const r = definition.rules.find(x => x.id === id);
    assert.deepEqual({ type: r.type, of: r.of, by: r.by, exempt: r.exempt }, { type: 'covered', of, by: [by], exempt: true }, id);
  }
  // 特定の製品・サービスの名前を汎用の定義に書かない
  const text = JSON.stringify(definition);
  for (const name of ['GitHub', 'Claude', 'Codex', 'PaoBub', 'gpt-']) assert.equal(text.includes(name), false, name);
});

test('見本 2.1.0：評価指標を引用しない測定・指標の無い原因・基準の無い指標・最終結果の無い指標は通らない', async () => {
  const { checkFixture } = await import('../scripts/fixture.mjs');
  const base = JSON.parse(readFileSync(new URL('../fixtures/software-refactoring/approval-entrances.json', import.meta.url), 'utf8'));
  const has = (problems, text) => problems.some(p => p.includes(text));
  const noMetric = structuredClone(base);
  noMetric.deliverables['improvement-report'].items[0].cites = ['RF-001'];
  assert.ok(has(checkFixture(definition, noMetric), 'ME-01'), '評価指標を引用しない測定');
  const unobserved = structuredClone(base);
  unobserved.deliverables['design-review'].items[1].cites = ['BL-01'];
  assert.ok(has(checkFixture(definition, unobserved), 'RC-002'), '理由なく指標から外した原因');
  const noBaseline = structuredClone(base);
  noBaseline.deliverables['design-review'].items[2].cites = [];
  assert.ok(has(checkFixture(definition, noBaseline), 'MT-03'), '改善前の基準の無い指標');
  const noResult = structuredClone(base);
  noResult.deliverables['completion-record'].items = noResult.deliverables['completion-record'].items.filter(i => i.id !== 'RE-03');
  assert.ok(has(checkFixture(definition, noResult), 'MT-03'), '最終結果の無い指標');
  const excused = structuredClone(base);
  excused.deliverables['completion-record'].items = excused.deliverables['completion-record'].items.filter(i => i.id !== 'RE-03');
  excused.exceptions.push({ rule: 'metric-covered-by-result', item: 'MT-03', reason: '除けない' });
  assert.ok(has(checkFixture(definition, excused), 'MT-03'), '最終結果は理由で除けない');
});
