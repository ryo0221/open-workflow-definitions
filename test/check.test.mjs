import { createHash } from 'node:crypto';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { check } from '../src/check.mjs';
const novel = JSON.parse(readFileSync(new URL('../definitions/fiction-novel.json', import.meta.url)));
const fixture = () => ({
  format: 1, id: 'manga-contract', version: '1.0.0', title: '漫画', purpose: '検証',
  phases: [{ id: 'make', name: '作る', purpose: '作る', after: [], deliverables: ['pages'], acceptance: ['read'] }],
  deliverables: [{ id: 'pages', name: 'ページ', form: '漫画', outline: [{ heading: 'ページ', describe: '内容', item: 'page' }] }],
  items: [{ id: 'page', name: 'ページ', idForm: 'P{nn}' }],
  rules: [{ id: 'links', type: 'cites', from: 'page', to: ['page'], min: 0 }],
  acceptance: [{ id: 'read', text: '読む', checkedBy: '人', target: 'pages' }],
});
test('published definitions pass the shared validator', () => {
  for (const file of readdirSync(new URL('../definitions/', import.meta.url))) {
    assert.deepEqual(check(JSON.parse(readFileSync(new URL('../definitions/' + file, import.meta.url)))), [], file);
  }
});
test('placements are optional; each names its own gates and the place of known deliverables', () => {
  const def = fixture();
  const d = def.deliverables[0].id;
  assert.deepEqual(check({ ...def, placements: [{ id: 'template', name: 'テンプレート' }, { id: 'other', name: 'ほか', gates: [{ name: '試験', run: 'npm test', phases: ['make'] }], paths: { [d]: 'packages/' } }] }), []);
  assert.deepEqual(
    check({ ...def, placements: [{ id: 'a', name: 'A', gates: [{ name: '試験', run: 'a' }, { name: '試験', run: 'b', phases: ['ship'] }], paths: { nothing: 'x/' } }, { id: 'a', name: 'B' }] }),
    ['置き場所の形 a: ゲートの名前が重なっている: 試験', '置き場所の形 a: ゲート 試験: 工程 ship が無い', '置き場所の形 a: 成果物 nothing が無い', '置き場所の形の ID が重なっている: a'],
  );
  assert.ok(check({ ...def, placements: [] }).length > 0);
  assert.ok(check({ ...def, placements: [{ id: 'a', name: 'A', paths: { [d]: '/abs' } }] }).length > 0);
  assert.ok(check({ ...def, placements: [{ id: 'a', name: 'A', paths: { [d]: '../up' } }] }).length > 0);
  // 改行の後ろの .. も、改行そのものも断る（Codex on #20）
  for (const at of ['safe\n/../../outside', 'safe\r\n..', 'a\u2028/../b', 'line\nbreak/'])
    assert.ok(check({ ...def, placements: [{ id: 'a', name: 'A', paths: { [d]: at } }] }).length > 0, JSON.stringify(at));
});

test('strictCites is optional, only true, and needs a cites rule', () => {
  assert.deepEqual(check({ ...fixture(), strictCites: true }), []);
  assert.ok(check({ ...fixture(), strictCites: false }).some((m) => m.includes('strictCites')));
  assert.ok(check({ ...fixture(), rules: [], strictCites: true }).some((m) => m.includes('strictCites には cites 規則が要る')));
});

test('default gates are optional, need a name and a command, and run only in known phases', () => {
  assert.deepEqual(check({ ...fixture(), gates: [{ name: '試験', run: 'npm test', limitSeconds: 60, phases: ['make'] }, { name: '型', run: 'npm run check' }] }), []);
  assert.ok(check({ ...fixture(), gates: [{ name: '試験' }] }).some((m) => m.includes("must have required property 'run'")));
  assert.ok(check({ ...fixture(), gates: [{ name: '試験', run: 'x', where: 'ci' }] }).some((m) => m.includes('(where)')));
  assert.deepEqual(check({ ...fixture(), gates: [{ name: '試験', run: 'a' }, { name: '試験', run: 'b', phases: ['ship'] }] }), ['ゲートの名前が重なっている: 試験', 'ゲート 試験: 工程 ship が無い']);
});

test('a gate may declare when it runs: work, integration or both (omitted means both)', () => {
  assert.deepEqual(check({ ...fixture(), gates: [{ name: '関連', run: 'a', when: 'both' }, { name: '全体', run: 'b', when: 'integration' }, { name: '下書き', run: 'c', when: 'work' }, { name: '型', run: 'd' }] }), []);
  assert.ok(check({ ...fixture(), gates: [{ name: '配備', run: 'a', when: 'deploy' }] }).some((m) => m.includes('when')));
  assert.ok(check({ ...fixture(), placements: [{ id: 'repo', name: 'リポジトリ', gates: [{ name: '全体', run: 'a', when: 'later' }] }] }).some((m) => m.includes('when')));
});
test('a gate may declare per-check results, baseline comparison, its test environment and baseline rules', () => {
  const full = { name: '関連', run: 'npm run test:some', limitSeconds: 600, heavy: true, results: { format: 'vitest-json', path: '.gate/related.json' }, compare: 'baseline', existing: 'decide', select: 'npm run test:affected -- --plan', allowSkip: true,
    environment: { history: 'full', tags: ['v1'], source: 'https://example.com/product.git', prepare: 'npm ci', check: 'node env-check.mjs', mark: 'required' }, shareBaseline: 'across-targets' };
  const counted = { name: '棚卸し', run: 'bash measure.sh', results: { format: 'checks-json', path: '.gate/inventory.json' } };
  const typed = { name: '型', run: 'npm run typecheck', environment: { history: 50 }, base: 'pass', shareBaseline: 'across-targets', when: 'both' };
  assert.deepEqual(check({ ...fixture(), gates: [full, counted, typed] }), []);
  assert.deepEqual(check({ ...fixture(), placements: [{ id: 'repo', name: 'リポジトリ', gates: [full, counted, typed] }] }), []);
  for (const bad of [
    { results: { format: 'junit', path: 'a.xml' } }, { results: { format: 'checks-json' } }, { results: { format: 'checks-json', path: '' } }, { results: { format: 'checks-json', path: 'a', extra: 1 } },
    { compare: 'previous' }, { existing: 'pass' }, { select: '' }, { allowSkip: false }, { heavy: 'yes' },
    { environment: { history: 0 } }, { environment: { history: 'some' } }, { environment: { mark: 'optional' } }, { environment: { root: 'product' } }, { environment: { tags: ['a', 'a'] } },
    { shareBaseline: 'always' }, { base: 'fail' },
  ]) assert.ok(check({ ...fixture(), gates: [{ name: '試験', run: 'x', ...bad }] }).length > 0, JSON.stringify(bad));
});
test('a checks-json gate may name rows that may stay unmeasured, each with reason and missing material', () => {
  const row = { check: 'M3.runner-refs', reason: '原典が無い', needs: 'RC 台帳', until: 'make' };
  const gate = (unmeasured, format = 'checks-json') => ({ name: '棚卸し', run: 'bash measure.sh', results: { format, path: '.gate/inventory.json', unmeasured } });
  assert.deepEqual(check({ ...fixture(), gates: [gate([row, { check: 'M4', reason: 'r', needs: 'n' }])] }), []);
  assert.deepEqual(check({ ...fixture(), placements: [{ id: 'repo', name: 'リポジトリ', gates: [gate([row])] }] }), []);
  for (const [bad, why] of [
    [gate([row], 'vitest-json'), 'checks-json'],
    [gate([row, { ...row }]), '重なっている'],
    [gate([{ ...row, until: 'absent' }]), 'absent'],
    [gate([]), ''], [gate([{ check: 'M*', reason: 'r', needs: 'n' }]), ''], [gate([{ check: 'M1', reason: '', needs: 'n' }]), ''],
    [gate([{ check: 'M1', reason: 'r' }]), ''], [gate([{ check: 'M1', reason: 'r', needs: 'n', allow: 'all' }]), ''],
  ]) {
    const problems = check({ ...fixture(), gates: [bad] });
    assert.ok(problems.length > 0 && problems.some((m) => m.includes(why)), JSON.stringify(bad));
  }
  const placed = check({ ...fixture(), placements: [{ id: 'repo', name: 'リポジトリ', gates: [gate([{ ...row, until: 'absent' }])] }] });
  assert.ok(placed.some((m) => m.includes('置き場所の形 repo') && m.includes('absent')));
});
test('archived definitions retain their pinned bytes, identity and version', () => {
  for (const [id, version, sha] of [
    ['japan-company-establishment', '1.0.0', 'bf5dfa49b83547b6d3277e78f621be7cdf4e084e97072d0e76cb80bbc63995f8'],
    ['fiction-novel', '1.1.0', 'bedb11ddc03df78174e42bd0a19804db590b48778a116208a3ab21425ac9d80e'],
    ['fiction-manga', '1.0.0', 'f5d6c93bdd22ac327ede713d69613f66a3ad30e1e4c2c4d9d48aeda06ea956ba'],
    ['new-business-planning', '1.0.0', 'b629666744f9b0f46a654eb5711a7097d192dbe3dca06c9c55e86b0d9bc85821'],
  ]) {
    const bytes = readFileSync(new URL(`../archive/${sha.slice(0, 8)}/definitions/${id}.json`, import.meta.url));
    assert.equal(createHash('sha256').update(bytes).digest('hex'), sha);
    const definition = JSON.parse(bytes);
    assert.deepEqual([definition.id, definition.version], [id, version]);
    assert.deepEqual(check(definition), []);
  }
});
test('eight declared views are independent of Host capabilities', () => {
  for (const view of [
    { as: 'graph', nodes: ['page'] }, { as: 'kanban', items: 'page', groupBy: 'state' },
    { as: 'timeline', items: 'page', start: 'start', end: 'end' }, { as: 'calendar', items: 'page', date: 'date' },
    { as: 'table', items: 'page' }, { as: 'form', items: 'page' }, { as: 'matrix', rows: 'page', columns: 'page' },
    { as: 'mindmap', items: 'page', parent: 'parent', layout: 'radial', colorBy: 'kind', colors: { '機会': '#0f766e' } },
  ]) {
    const d = fixture(); d.deliverables[0].view = view;
    assert.deepEqual(check(d), [], view.as);
  }
  assert.deepEqual(check(novel), []);
});
test('unknown editor fields and malformed nested input fail without mutation or exceptions', () => {
  for (const value of [null, [], 0, {}, { ...fixture(), phases: 'bad' }, { ...fixture(), deliverables: [null] }]) {
    assert.ok(check(value).length);
  }
  for (const key of ['editor', 'exports']) {
    const d = fixture(); d.deliverables[0][key] = key === 'editor' ? 'design' : ['pdf'];
    const before = JSON.stringify(d);
    assert.ok(check(d).some(message => message.includes(key)));
    assert.equal(JSON.stringify(d), before);
  }
});
test('native-free semantic checks reject missing references and cyclic prerequisites', () => {
  const missing = fixture(); missing.phases[0].deliverables = ['absent'];
  assert.ok(check(missing).some(m => m.includes('absent')));
  const cycle = fixture(); cycle.phases[0].after = ['make'];
  assert.ok(check(cycle).some(m => m.includes('循環')));
  const matrix = fixture(); matrix.deliverables[0].view = { as: 'matrix', rows: 'page', columns: 'page' }; matrix.rules = [];
  assert.ok(check(matrix).some(m => m.includes('引用')));
});
test('import does not scan files, print output, or exit the consuming process', () => {
  const run = spawnSync(process.execPath, ['--disallow-code-generation-from-strings', '--input-type=module', '-e', "import { check } from 'workflow-definitions'; console.log(check(null).length > 0 ? 'alive' : 'bad')"], { cwd: new URL('..', import.meta.url), encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr); assert.equal(run.stdout.trim(), 'alive');
});
test('human conditions may name approver roles and a count', () => {
  const d = fixture();
  d.roles = [{ id: 'board', name: '会議の構成員', text: '続けるかを決める' }];
  d.acceptance[0].approvers = { roles: ['board'], count: 2 };
  assert.deepEqual(check(d), []);
  const once = fixture(); once.roles = [{ id: 'board', name: '会議' }]; once.acceptance[0].approvers = { roles: ['board'] };
  assert.deepEqual(check(once), []);
});
test('approver roles are checked against the definition', () => {
  const ai = fixture(); ai.roles = [{ id: 'board', name: '会議' }]; ai.acceptance.push({ id: 'auto', text: '機械', checkedBy: 'AI', target: 'pages', approvers: { roles: ['board'] } });
  ai.phases[0].acceptance.push('auto');
  assert.ok(check(ai).some((m) => m.includes('人の条件にだけ')));
  const missing = fixture(); missing.acceptance[0].approvers = { roles: ['nobody'] };
  assert.ok(check(missing).some((m) => m.includes('nobody')));
  const zero = fixture(); zero.roles = [{ id: 'board', name: '会議' }]; zero.acceptance[0].approvers = { roles: ['board'], count: 0 };
  assert.ok(check(zero).length);
  const empty = fixture(); empty.roles = [{ id: 'board', name: '会議' }]; empty.acceptance[0].approvers = { roles: [] };
  assert.ok(check(empty).length);
  const unused = fixture(); unused.roles = [{ id: 'board', name: '会議' }];
  assert.ok(check(unused).some((m) => m.includes('使われていない')));
  const dup = fixture(); dup.roles = [{ id: 'board', name: '会議' }, { id: 'board', name: '会議2' }]; dup.acceptance[0].approvers = { roles: ['board'] };
  assert.ok(check(dup).some((m) => m.includes('重なっている')));
  const extra = fixture(); extra.roles = [{ id: 'board', name: '会議' }]; extra.acceptance[0].approvers = { roles: ['board'], people: ['石田'] };
  assert.ok(check(extra).length);
});

test('two cites rules may not allow the same from → to pair, since a citation keeps no rule id', () => {
  const def = fixture();
  assert.deepEqual(check({ ...def, rules: [...def.rules, { id: 'links-again', type: 'cites', from: 'page', to: ['page'], min: 1 }] }), ['規則 links と links-again: 同じ組 page → page の引用を許している（組ごとに規則は 1 つ）']);
  // 同じ規則の to に同じ種類が二度あっても、意味は一つなので重なりではない
  assert.deepEqual(check({ ...def, rules: [{ id: 'links', type: 'cites', from: 'page', to: ['page', 'page'], min: 0 }] }), []);
});

test('phases and sections may name an icon in kebab-case; other forms are refused', () => {
  const def = fixture();
  const ok = { ...def, phases: [{ ...def.phases[0], icon: 'file-text' }], sections: [{ id: 's', name: 'まとまり', phases: ['make'], icon: 'lightbulb' }] };
  assert.deepEqual(check(ok), []);
  for (const icon of ['', 'Lightbulb', 'file_text', 'file--text', '-x', 'x-', '1x', 'a b'])
    assert.ok(check({ ...def, phases: [{ ...def.phases[0], icon }] }).length > 0, JSON.stringify(icon));
  assert.ok(check({ ...def, sections: [{ id: 's', name: 'まとまり', phases: ['make'], icon: 3 }] }).length > 0);
});

test('per repeats a phase for each item of an upstream deliverable; work names the item fields a unit reads', () => {
  const base = () => {
    const def = fixture();
    def.phases.push({ id: 'ink', name: '描く', purpose: '描く', after: ['make'], deliverables: ['inked'], acceptance: ['look'], per: { item: 'page', from: 'pages' } });
    def.deliverables.push({ id: 'inked', name: '線画', form: '漫画', outline: [{ heading: '線画', describe: '内容' }] });
    def.acceptance.push({ id: 'look', text: '見る', checkedBy: '人', target: 'inked' });
    def.items[0].work = { needs: 'needs', scope: 'scope', stream: 'stream' };
    return def;
  };
  assert.deepEqual(check(base()), []);
  const wrong = (f) => { const d = base(); f(d); return check(d); };
  assert.ok(wrong((d) => { d.phases[1].per = { item: 'scene', from: 'pages' }; }).some((m) => m.includes('per の項目 scene が items に無い')));
  assert.ok(wrong((d) => { d.phases[1].per.from = 'nothing'; }).some((m) => m.includes('per の成果物 nothing が無い')));
  assert.ok(wrong((d) => { d.phases[1].per.from = 'inked'; }).some((m) => m.includes('上流の工程')));
  assert.ok(wrong((d) => { d.phases[1].after = []; }).some((m) => m.includes('上流の工程')));
  assert.ok(wrong((d) => { d.items.push({ id: 'panel', name: 'コマ', idForm: 'K{nn}' }); d.phases[1].per.item = 'panel'; }).some((m) => m.includes('見出しに無い')));
  assert.ok(wrong((d) => { d.items[0].work = { needs: 'x', scope: 'x' }; }).some((m) => m.includes('work の欄の名前が重なっている')));
  assert.ok(wrong((d) => { delete d.phases[1].per; }).some((m) => m.includes('繰り返す工程（per）が無い')));
  // 形の誤り：知らない欄、空の work、欠けた per
  assert.ok(wrong((d) => { d.items[0].work = {}; }).length > 0);
  assert.ok(wrong((d) => { d.items[0].work = { owner: 'owner' }; }).length > 0);
  assert.ok(wrong((d) => { d.phases[1].per = { item: 'page' }; }).length > 0);
});

test('mindmap views need a parent field of their own item kind, kept apart from identity, citations and colour', () => {
  for (const [view, word] of [
    [{ as: 'mindmap', items: 'page' }, 'parent'],
    [{ as: 'mindmap', items: 'page', parent: '' }, 'parent'],
    [{ as: 'mindmap', items: 'absent', parent: 'parent' }, 'absent'],
    [{ as: 'mindmap', items: 'page', parent: 'parent', layout: 'spiral' }, 'layout'],
    [{ as: 'mindmap', items: 'page', parent: 'parent', colors: { a: '#000000' } }, 'colors'],
    [{ as: 'mindmap', items: 'page', parent: 'parent', colorBy: 'kind', colors: { a: 'red' } }, 'colors'],
    [{ as: 'mindmap', items: 'page', parent: 'parent', at: [0, 0] }, 'at'],
    [{ as: 'mindmap', items: 'page', parent: 'cites' }, 'cites'],
    [{ as: 'mindmap', items: 'page', parent: 'id' }, 'id'],
    [{ as: 'mindmap', items: 'page', parent: 'kind', colorBy: 'kind' }, 'colorBy'],
  ]) {
    const d = fixture(); d.deliverables[0].view = view;
    assert.ok(check(d).some(m => m.includes(word)), `${JSON.stringify(view)} → ${word}`);
  }
  // 同じ項目を表とマインドマップの両方で見せてよい。同じ as は 2 つ置けない
  const both = fixture(); both.deliverables[0].view = [{ as: 'mindmap', items: 'page', parent: 'parent' }, { as: 'table', items: 'page' }, { as: 'form', items: 'page' }];
  assert.deepEqual(check(both), []);
  const twice = fixture(); twice.deliverables[0].view = [{ as: 'mindmap', items: 'page', parent: 'parent' }, { as: 'mindmap', items: 'page', parent: 'up' }];
  assert.ok(check(twice).some(m => m.includes('mindmap が 2 つ')));
});
