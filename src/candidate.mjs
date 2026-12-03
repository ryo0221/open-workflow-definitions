// 採用した改善案から工程候補を作り、候補の digest で承認を結ぶ（設計 docs/improvement-candidates.md）。
// OWD が持つのは、人が書いた対応表で今の定義に工程を足す規則・検査・digest・「承認した digest の候補だけ適用できる」の判定だけ。
// 誰が何人で承認するか（方針）、候補・承認の保存、権限、本人性、版の上げ方と適用の書き込みは使う側（Host）が持つ。
// 業務フローの順序・分岐・差戻し・例外の辺を工程の after に写さない。after は人が工程の id で書き、検査は業務フローの id を after に使った案を断る。
// 実行時依存なし。digest は policy.mjs の RFC 8785 + SHA-256 を使う。

import { check } from './check.mjs';
import { digest } from './policy.mjs';

const ID = /^[a-z][a-z0-9-]*(\.[a-z0-9-]+)*$/;
const STATES = ['adopted', 'deferred', 'rejected'];
const EDGE_KINDS = ['sequence', 'branch', 'rework', 'exception'];
// 工程候補で足せる定義の並び。format・id・version・title・purpose・strictCites・gates・placements・separations は足さない・変えない
const ADDABLE = ['phases', 'deliverables', 'acceptance', 'roles', 'items', 'rules', 'sections'];

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const nonEmpty = (v) => typeof v === 'string' && v.trim() !== '';
const clone = (v) => JSON.parse(JSON.stringify(v));
const tasksOf = (x) => (Array.isArray(x.tasks) ? x.tasks.filter(nonEmpty) : []);
const unknownKeys = (v, keys) => Object.keys(v).filter((k) => !keys.includes(k));

/**
 * 改善案の引き渡し・対応表・今の定義から工程候補を作る。入力は書き換えない。
 * input: { base: 定義, handoff: 改善案の引き渡し, mapping: 対応表 }
 * 返り値: { definition: 候補の定義（形が崩れていれば null）, trace: 改善案ごとの行と業務フローの辺の扱い, problems: [{ code, message }] }
 * problems が空でない候補は承認・適用しない。
 */
export function composeCandidate(input) {
  const problems = [];
  const bad = (code, message) => problems.push({ code, message });
  const { base, handoff, mapping } = isObj(input) ? input : {};

  // 1 今の定義（使う側の Project の実効の定義）
  if (!isObj(base)) { bad('base-invalid', '今の定義が定義の形ではない'); return { definition: null, trace: null, problems }; }
  let baseProblems;
  try { baseProblems = check(base); } catch (e) { baseProblems = [e.message]; }
  for (const p of baseProblems) bad('base-invalid', `今の定義の検査：${p}`);
  if (baseProblems.length) return { definition: null, trace: null, problems };

  // 2 改善案の引き渡し：固定した出典（版・hash）と比較（id・basis）が要る
  const improvements = new Map();
  const flowIds = new Set(), edges = new Map();
  if (!isObj(handoff) || handoff.kind !== 'improvement-handoff' || handoff.format !== 1) bad('handoff-shape', '改善案の引き渡しは kind improvement-handoff・format 1');
  else {
    for (const k of unknownKeys(handoff, ['kind', 'format', 'source', 'comparison', 'improvements', 'flow'])) bad('handoff-shape', `改善案の引き渡しの知らない欄: ${k}`);
    const s = handoff.source, c = handoff.comparison;
    if (!isObj(s) || !nonEmpty(s.artifact) || !(Number.isInteger(s.version) && s.version > 0) || !nonEmpty(s.hash)) bad('unpinned-source', '出典は artifact・version（1 以上の整数）・hash で固定する（無版・hash 無しの改善案から候補を作らない）');
    if (!isObj(c) || !nonEmpty(c.id) || !nonEmpty(c.basis)) bad('unpinned-source', '比較は id と basis で固定する');
    if (!Array.isArray(handoff.improvements) || !handoff.improvements.length) bad('handoff-shape', '改善案 improvements が無い');
    for (const [i, x] of (Array.isArray(handoff.improvements) ? handoff.improvements : []).entries()) {
      if (!isObj(x) || !nonEmpty(x.id) || !nonEmpty(x.title) || !STATES.includes(x.state)) { bad('handoff-shape', `改善案 [${i}] は id・title・state（${STATES.join('・')}）を持つ`); continue; }
      for (const k of unknownKeys(x, ['id', 'title', 'state', 'tasks'])) bad('handoff-shape', `改善案 ${x.id} の知らない欄: ${k}`);
      if (improvements.has(x.id)) bad('handoff-shape', `改善案 ${x.id} が 2 つある`);
      if (x.tasks !== undefined && !(Array.isArray(x.tasks) && x.tasks.every(nonEmpty))) bad('handoff-shape', `改善案 ${x.id} の tasks は業務の作業 id の配列`);
      improvements.set(x.id, x);
    }
    const f = handoff.flow;
    if (f !== undefined) {
      if (!isObj(f) || (f.nodes !== undefined && !Array.isArray(f.nodes)) || (f.edges !== undefined && !Array.isArray(f.edges))) bad('handoff-shape', '業務フロー flow は { nodes, edges }');
      else {
        for (const n of Array.isArray(f.nodes) ? f.nodes : []) { if (nonEmpty(n)) flowIds.add(n); else bad('handoff-shape', '業務フローの nodes は作業 id の配列'); }
        for (const [i, e] of (Array.isArray(f.edges) ? f.edges : []).entries()) {
          if (!isObj(e) || !nonEmpty(e.id) || !nonEmpty(e.from) || !nonEmpty(e.to) || !EDGE_KINDS.includes(e.kind)) { bad('handoff-shape', `業務フローの辺 [${i}] は id・from・to・kind（${EDGE_KINDS.join('・')}）を持つ`); continue; }
          if (edges.has(e.id)) bad('handoff-shape', `業務フローの辺 ${e.id} が 2 つある`);
          edges.set(e.id, e); flowIds.add(e.id); flowIds.add(e.from); flowIds.add(e.to); // nodes が無い・足りない引き渡しでも、辺の両端は業務の作業
        }
      }
    }
    for (const x of improvements.values()) for (const t of tasksOf(x)) flowIds.add(t);
  }

  // 3 対応表：採用した改善案ごとに 1 行以上、または見送りの理由
  if (!isObj(mapping) || !Array.isArray(mapping.rows)) { bad('mapping-shape', '対応表は { rows, deferred? }'); return { definition: null, trace: null, problems }; }
  for (const k of unknownKeys(mapping, ['rows', 'deferred'])) bad('mapping-shape', `対応表の知らない欄: ${k}`);
  const deferred = Array.isArray(mapping.deferred) ? mapping.deferred : mapping.deferred === undefined ? [] : (bad('mapping-shape', '対応表の deferred は配列'), []);
  const mapped = new Map(), held = new Set();
  const definition = clone(base);
  for (const k of ADDABLE) definition[k] = definition[k] ?? [];
  const baseIds = new Map(ADDABLE.map((k) => [k, new Set((base[k] ?? []).map((x) => x?.id))]));
  const addedIds = new Map(ADDABLE.map((k) => [k, new Set()]));
  const noted = new Set(); // 改善案 id + 辺 id（メモはその改善案の行に残す）
  const rows = [];
  for (const [i, row] of mapping.rows.entries()) {
    const at = `対応表の行 [${i}]`;
    if (!isObj(row) || !nonEmpty(row.improvement) || !isObj(row.add)) { bad('mapping-shape', `${at} は improvement・add を持つ`); continue; }
    for (const k of unknownKeys(row, ['improvement', 'add', 'flowNotes'])) bad('mapping-shape', `${at} の知らない欄: ${k}`);
    const imp = improvements.get(row.improvement);
    if (!imp) bad('unknown-improvement', `${at}：改善案 ${row.improvement} は引き渡しに無い`);
    else if (imp.state !== 'adopted') bad('not-adopted', `${at}：改善案 ${row.improvement} は採用されていない（${imp.state}）。採用した案だけを工程候補にする`);
    for (const k of unknownKeys(row.add, ADDABLE)) bad('mapping-shape', `${at}：add に ${k} は書けない（足せるのは ${ADDABLE.join('・')}。format・id・version などは変えない）`);
    const own = { phases: [], deliverables: [], acceptance: [], roles: [], items: [], rules: [], sections: [] };
    for (const k of ADDABLE) {
      const xs = row.add[k];
      if (xs === undefined) continue;
      if (!Array.isArray(xs)) { bad('mapping-shape', `${at}：add.${k} は配列`); continue; }
      for (const x of xs) {
        const id = x?.id;
        if (!isObj(x) || typeof id !== 'string') { bad('mapping-shape', `${at}：add.${k} の要素は id を持つ`); continue; }
        if (baseIds.get(k).has(id)) { bad('changes-base', `${at}：${k} の ${id} は今の定義にある。工程候補は今の要素を変えず、足すだけ`); continue; }
        if (addedIds.get(k).has(id)) { bad('changes-base', `${at}：${k} の ${id} はほかの行でも足している`); continue; }
        addedIds.get(k).add(id); own[k].push(id);
        definition[k].push(clone(x));
      }
    }
    if (!own.phases.length) bad('mapping-shape', `${at}：工程を 1 つ以上足す`);
    // after は人が工程の id で書く。業務フローの作業・辺の id（とその順）を after に使わない
    for (const p of Array.isArray(row.add.phases) ? row.add.phases : []) for (const a of Array.isArray(p?.after) ? p.after : []) {
      if (flowIds.has(a)) bad('flow-as-after', `${at}：工程 ${p.id} の after の ${a} は業務フローの作業・辺。業務フローの順・分岐・差戻しを工程の順に写さない（工程の id で人が書く）`);
    }
    const notes = row.flowNotes ?? [];
    if (!Array.isArray(notes)) bad('mapping-shape', `${at}：flowNotes は配列`);
    for (const [j, n] of (Array.isArray(notes) ? notes : []).entries()) {
      if (!isObj(n) || !nonEmpty(n.edge) || !nonEmpty(n.in) || !nonEmpty(n.text)) { bad('mapping-shape', `${at}：flowNotes [${j}] は edge・in・text を持つ`); continue; }
      for (const k of unknownKeys(n, ['edge', 'in', 'text'])) bad('mapping-shape', `${at}：flowNotes [${j}] の知らない欄: ${k}`);
      const e = edges.get(n.edge);
      if (!e) bad('unknown-flow-edge', `${at}：flowNotes の辺 ${n.edge} は業務フローに無い`);
      else if (e.kind === 'sequence') bad('unknown-flow-edge', `${at}：flowNotes の辺 ${n.edge} は順序の辺。メモに残すのは分岐・差戻し・例外の辺`);
      if (!own.acceptance.includes(n.in) && !own.deliverables.includes(n.in)) bad('note-target', `${at}：flowNotes の ${n.edge} は、この行で足した達成条件か成果物（in）に残す（${n.in} は足していない）`);
      if (e) noted.add(`${row.improvement}\u0000${n.edge}`);
    }
    if (imp) mapped.set(imp.id, (mapped.get(imp.id) ?? 0) + 1);
    rows.push({ improvement: row.improvement, added: Object.fromEntries(Object.entries(own).filter(([, v]) => v.length)), flowNotes: (Array.isArray(notes) ? notes : []).filter(isObj).map((n) => ({ edge: n.edge, in: n.in })) });
  }
  for (const [i, d] of deferred.entries()) {
    if (!isObj(d) || !nonEmpty(d.improvement)) { bad('mapping-shape', `deferred [${i}] は improvement・reason を持つ`); continue; }
    for (const k of unknownKeys(d, ['improvement', 'reason'])) bad('mapping-shape', `deferred [${i}] の知らない欄: ${k}`);
    if (!nonEmpty(d.reason)) bad('deferred-reason', `改善案 ${d.improvement} を見送る理由が無い`);
    if (!improvements.has(d.improvement)) bad('unknown-improvement', `deferred：改善案 ${d.improvement} は引き渡しに無い`);
    if (held.has(d.improvement)) bad('duplicate-mapping', `改善案 ${d.improvement} の見送りが 2 つある`);
    if (mapped.has(d.improvement)) bad('duplicate-mapping', `改善案 ${d.improvement} は行と見送りの両方にある`);
    held.add(d.improvement);
  }
  for (const x of improvements.values()) {
    if (x.state === 'adopted' && !mapped.has(x.id) && !held.has(x.id)) bad('unmapped-improvement', `採用した改善案 ${x.id} に対応表の行も見送りの理由も無い`);
  }
  // 採用した改善案の作業に触れる分岐・差戻し・例外の辺は、達成条件・成果物のメモとして明示的に残す（after にしない）
  // メモは、その辺が触れる改善案ごとに、その改善案の行に要る（ほかの改善案の行のメモでは足りない）
  const flowTrace = [];
  for (const e of edges.values()) {
    if (e.kind === 'sequence') continue;
    const touching = [...improvements.values()].filter((x) => x.state === 'adopted' && mapped.has(x.id) && (tasksOf(x).includes(e.from) || tasksOf(x).includes(e.to)));
    if (!touching.length) continue;
    const missing = touching.filter((x) => !noted.has(`${x.id}\u0000${e.id}`));
    for (const x of missing) bad('unnoted-flow-edge', `業務フローの ${e.kind} の辺 ${e.id}（${e.from} → ${e.to}）は採用した改善案 ${x.id} の作業に触れる。工程の順にせず、${x.id} の行の試行・達成条件のメモ（flowNotes）に残す`);
    if (!missing.length) flowTrace.push({ edge: e.id, kind: e.kind, as: 'note' });
  }

  // 4 候補の定義を共通の検査にかける（循環・知らない参照・人の確認の無い工程・format に無い欄など）
  for (const k of ADDABLE) if (!definition[k].length && base[k] === undefined) delete definition[k];
  let defProblems;
  try { defProblems = check(definition); } catch (e) { defProblems = [e.message]; }
  for (const p of defProblems) bad('definition', `候補の定義の検査：${p}`);
  return { definition, trace: { rows, deferred: deferred.filter(isObj).map((d) => d.improvement), flow: flowTrace }, problems };
}

/**
 * 工程候補の digest。今の定義・引き渡し・対応表・作った定義を一緒に RFC 8785 + SHA-256 で固定する。
 * どれか 1 つでも（文・メモ・見送りの理由も）変われば digest が変わり、前の digest への承認は数えない。
 * 問題のある候補には digest を出さない（承認させない）。
 */
export async function candidateDigest(input) {
  return (await pinned(input)).digest;
}

// 入力を待つ前に写し取り、その写しだけから候補と digest を作る（使う側が待っている間に入力を書き換えても、前の値と混ざらない）
async function pinned(input) {
  const snap = structuredClone(input);
  const r = composeCandidate(snap);
  if (r.problems.length) throw new Error('問題のある工程候補には digest を出さない：' + r.problems.map((p) => p.code).join(', '));
  const base = await digest(snap.base);
  return { r, base, digest: await digest({ kind: 'workflow-candidate', format: 1, base, handoff: snap.handoff, mapping: snap.mapping, definition: r.definition }) };
}

/**
 * 承認した digest の候補だけを適用できるかの判定。適用（版の上げ方・書き込み）は使う側。
 * input：候補を作った入力。current：適用するときの Project の実効の定義。approval：{ candidate: digest, decision: 'approved' | 'rejected' }。
 * 承認の人数・役割・職務分離は使う側の方針（resolvePolicy・Host の方針）で数え、ここでは digest の一致と決定だけを見る。
 * 返り値：{ ok, digest, definition, problems: [{ code, message }] }。ok のときだけ definition を返す。
 */
export async function checkApplication(input, current, approval) {
  const problems = [];
  let snap, now;
  try { snap = structuredClone(input); now = structuredClone(current); } catch { snap = undefined; }
  const checked = snap === undefined ? null : composeCandidate(snap);
  if (!checked || checked.problems.length) return { ok: false, digest: null, definition: null, problems: [{ code: 'candidate-invalid', message: '工程候補に問題がある：' + (checked ? checked.problems.map((p) => p.code).join(', ') : '写し取れない値') }] };
  const { r, base, digest: d } = await pinned(snap);
  let moved = !isObj(now);
  if (!moved) { try { moved = (await digest(now)) !== base; } catch { moved = true; } }
  if (moved) problems.push({ code: 'base-moved', message: '候補を作った後に Project の実効の定義が変わった。今の定義から候補を作り直し、承認し直す' });
  if (!isObj(approval) || approval.decision !== 'approved') problems.push({ code: 'not-approved', message: '工程候補は承認されていない' });
  else if (approval.candidate !== d) problems.push({ code: 'stale-approval', message: `承認は別の候補（${String(approval.candidate)}）に対するもの。今の候補は ${d}。差分を見て承認し直す` });
  return { ok: !problems.length, digest: d, definition: problems.length ? null : r.definition, problems };
}
