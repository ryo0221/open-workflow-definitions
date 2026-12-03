// 方針の要求の合成と、正準化・digest（設計 docs/approval-policy-contract.md §4.1・§6.4）。
// OWD は要求の語彙と「強めることしかできない」合成の規則だけを持つ。層の名前（Workspace・Project など）・保存・権限・本人性は使う側が持つ。
// 実行時依存なし。digest は Web Crypto（globalThis.crypto.subtle）を使う。

const ID = /^[a-z][a-z0-9-]*(\.[a-z0-9-]+)*$/;
const HUMAN_DECISION = ['confirmation', 'approval'];
const TYPES = ['raise-kind', 'count', 'add-condition', 'enable-separation', 'add-separation', 'operation'];

// ==== RFC 8785（JSON Canonicalization Scheme）====

/** JSON の値を RFC 8785 の正準の文字列にする。鍵は UTF-16 の符号単位の順、数は ECMAScript の数の表記。JSON で表せない値は断る。Unicode の正規化はしない。 */
export function canonicalJson(value) {
  if (value === null || typeof value === 'boolean') return JSON.stringify(value);
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new TypeError('正準化できない数: ' + value);
    return JSON.stringify(value); // -0 は 0
  }
  if (typeof value === 'string') return JSON.stringify(value);
  if (Array.isArray(value)) return '[' + value.map((v) => canonicalJson(v)).join(',') + ']';
  const proto = typeof value === 'object' ? Object.getPrototypeOf(value) : undefined;
  if (proto === Object.prototype || proto === null) {
    const keys = Object.keys(value).filter((k) => value[k] !== undefined).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    return '{' + keys.map((k) => JSON.stringify(k) + ':' + canonicalJson(value[k])).join(',') + '}';
  }
  throw new TypeError('正準化できない値: ' + typeof value);
}

/** 正準化した UTF-8 の SHA-256 を `sha256:<小文字 16 進>` で返す。 */
export async function digest(value) {
  const bytes = new TextEncoder().encode(canonicalJson(value));
  const hash = new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', bytes));
  return 'sha256:' + [...hash].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// ==== 方針の要求の合成 ====

/**
 * 層（上から下の順）の要求を定義に合わせ、実効の条件を返す。
 * 層：{ id, version?, mandatory?: 要求[], defaults?: 名前付きの要求[], delegable?: 既定の名前[], overrides?: [{ id, with: 名前の無い要求 | null }] }
 * - mandatory：すべての層の分を論理積で足す。下の層は外せない。
 * - defaults：{ id, ...要求 }。持ち主の層が delegable に名前を挙げたものだけ、下の層が overrides で置き換え・外し（null）できる。
 * 定義の条件と必須は、既定をどう変えても下回らない（既定は上に足すだけなので、外しても下限は残る）。
 * 問題のある要求は効かせず problems に出す。使う側は problems のある方針の保存を断り、効かせられない必須があればその条件を保留にする。
 */
export function resolvePolicy(def, layers = []) {
  const problems = [];
  if (def?.format !== 2) problems.push('方針を合わせられるのは format 2 の定義だけ（format 1 は今までどおり）');
  const acceptance = (def.acceptance ?? []).map((a) => ({ ...a, ...(a.approvers ? { approvers: { roles: [...a.approvers.roles], count: a.approvers.count ?? 1 } } : {}), origin: ['definition'] }));
  const separations = (def.separations ?? []).map((s) => ({ ...s, conditions: [...s.conditions], active: s.applies === 'always', origin: ['definition'] }));
  const phases = (def.phases ?? []).map((p) => ({ ...p, acceptance: [...(p.acceptance ?? [])] }));
  const operations = [];
  const ids = new Set([...(def.phases ?? []), ...(def.sections ?? []), ...(def.deliverables ?? []), ...acceptance, ...separations].map((x) => x.id));

  if (def?.format !== 2) return { acceptance, phases: phases.map((p) => ({ id: p.id, acceptance: p.acceptance })), separations, operations, problems };

  // 既定：名前 → { owner, delegable, req }
  const defaults = new Map();
  const applied = []; // [layerId, req, mandatory]
  layers.forEach((layer, li) => {
    const lid = layer?.id ?? `#${li}`;
    for (const r of layer?.mandatory ?? []) applied.push([lid, r, true]);
    for (const o of layer?.overrides ?? []) {
      const had = defaults.get(o?.id);
      if (!had) { problems.push(`層 ${lid}: 変える既定 ${o?.id} が上の層に無い`); continue; }
      if (!had.delegable) { problems.push(`層 ${lid}: 既定 ${o.id} は ${had.owner} が委任していないので変えられない`); continue; }
      defaults.set(o.id, { owner: lid, delegable: (layer.delegable ?? []).includes(o.id), req: o.with === null ? null : o.with });
    }
    for (const d of layer?.defaults ?? []) {
      if (typeof d?.id !== 'string' || !d.id) { problems.push(`層 ${lid}: 既定に id が無い`); continue; }
      if (defaults.has(d.id)) { problems.push(`層 ${lid}: 既定 ${d.id} はもうある（変えるときは overrides）`); continue; }
      const { id, ...req } = d;
      defaults.set(id, { owner: lid, delegable: (layer.delegable ?? []).includes(id), req });
    }
    for (const n of layer?.delegable ?? []) if (!defaults.has(n)) problems.push(`層 ${lid}: 委任する既定 ${n} が無い`);
  });
  for (const [, d] of defaults) if (d.req) applied.push([d.owner, d.req, false]);

  const condition = (id) => acceptance.find((a) => a.id === id);
  const addOrigin = (x, lid) => { if (!x.origin.includes(lid)) x.origin.push(lid); };
  // 足す条件と分離を先に、強める要求を後に（足した条件にも人数・引き上げを効かせる）
  const order = (r) => (r?.type === 'add-condition' ? 0 : r?.type === 'add-separation' ? 2 : 1);
  for (const [lid, r] of [...applied].sort((a, b) => order(a[1]) - order(b[1]))) {
    const bad = (m) => problems.push(`層 ${lid}: ${m}`);
    if (!r || !TYPES.includes(r.type)) { bad(`要求の type は ${TYPES.join('・')} のどれか`); continue; }
    if (r.type === 'raise-kind') {
      const a = condition(r.condition);
      if (!a) { bad(`引き上げる条件 ${r.condition} が無い`); continue; }
      if (r.to !== 'approval') { bad(`条件 ${a.id}: 引き上げは approval へだけ`); continue; }
      if (!HUMAN_DECISION.includes(a.kind)) { bad(`条件 ${a.id}: ${a.kind} は引き上げられない（人の確認は add-condition で足す）`); continue; }
      a.kind = 'approval'; addOrigin(a, lid);
    } else if (r.type === 'count') {
      const a = condition(r.condition);
      if (!a) { bad(`人数を変える条件 ${r.condition} が無い`); continue; }
      if (!a.approvers) { bad(`条件 ${a.id}: approvers の無い条件の人数は変えられない`); continue; }
      if (!Number.isInteger(r.count) || r.count < 1) { bad(`条件 ${a.id}: count は 1 以上の整数`); continue; }
      const floor = (def.acceptance ?? []).find((x) => x.id === a.id)?.approvers?.count ?? 1;
      if (a.origin.includes('definition') && r.count < floor) { bad(`条件 ${a.id}: 人数を定義の ${floor} より減らせない`); continue; }
      if (r.count > a.approvers.count) { a.approvers.count = r.count; addOrigin(a, lid); }
    } else if (r.type === 'add-condition') {
      const p = phases.find((x) => x.id === r.phase);
      if (!ID.test(r.id ?? '')) { bad(`足す条件の id の形が違う: ${r.id}`); continue; }
      if (!p) { bad(`条件 ${r.id}: 工程 ${r.phase} が無い`); continue; }
      if (!HUMAN_DECISION.includes(r.kind)) { bad(`条件 ${r.id}: 足せるのは confirmation・approval だけ`); continue; }
      if (!(p.deliverables ?? []).includes(r.target)) { bad(`条件 ${r.id}: 対象 ${r.target} は工程 ${p.id} の成果物でない`); continue; }
      const rs = r.approvers?.roles;
      if (!Array.isArray(rs) || !rs.length || !rs.every((x) => ID.test(x ?? '')) || new Set(rs).size !== rs.length) { bad(`条件 ${r.id}: approvers.roles は重ならない役割の id の並び`); continue; }
      const count = r.approvers.count ?? 1;
      if (!Number.isInteger(count) || count < 1) { bad(`条件 ${r.id}: approvers.count は 1 以上の整数`); continue; }
      const same = condition(r.id);
      const next = { id: r.id, text: r.text ?? '', kind: r.kind, checkedBy: '人', target: r.target, approvers: { roles: [...rs], count }, origin: [lid] };
      if (same) {
        if (same.origin.includes('definition') || canonicalJson({ ...same, origin: 0 }) !== canonicalJson({ ...next, origin: 0 })) { bad(`条件 ${r.id} はもうある（同じ id で別の中身は足せない）`); continue; }
        addOrigin(same, lid); continue;
      }
      if (ids.has(r.id)) { bad(`条件 ${r.id}: id が定義の工程・成果物・分離と重なる`); continue; }
      acceptance.push(next); ids.add(r.id); p.acceptance.push(r.id);
    } else if (r.type === 'enable-separation') {
      const s = separations.find((x) => x.id === r.separation);
      if (!s) { bad(`有効にする分離 ${r.separation} が無い`); continue; }
      s.active = true; addOrigin(s, lid);
    } else if (r.type === 'add-separation') {
      const s = r.separation ?? {};
      const cs = Array.isArray(s.conditions) ? s.conditions : [];
      const why = separationProblem(s, cs, acceptance, phases);
      if (why) { bad(`分離 ${s.id}: ${why}`); continue; }
      const same = separations.find((x) => x.id === s.id);
      const next = { id: s.id, type: s.type, conditions: [...cs], applies: 'always', ...(s.text ? { text: s.text } : {}), active: true, origin: [lid] };
      if (same) {
        if (same.origin.includes('definition') || canonicalJson({ ...same, origin: 0 }) !== canonicalJson({ ...next, origin: 0 })) { bad(`分離 ${s.id} はもうある（同じ id で別の中身は足せない）`); continue; }
        addOrigin(same, lid); continue;
      }
      if (ids.has(s.id)) { bad(`分離 ${s.id}: id が定義の工程・成果物・条件と重なる`); continue; }
      separations.push(next); ids.add(s.id);
    } else if (r.type === 'operation') {
      if (typeof r.operation !== 'string' || !r.operation) { bad('operation は操作の名前（使う側が決める）'); continue; }
      if (r.phase !== undefined && !phases.some((p) => p.id === r.phase)) { bad(`操作 ${r.operation}: 工程 ${r.phase} が無い`); continue; }
      const rs = r.approvers?.roles;
      if (!Array.isArray(rs) || !rs.length || new Set(rs).size !== rs.length) { bad(`操作 ${r.operation}: approvers.roles は重ならない役割の並び`); continue; }
      const count = r.approvers.count ?? 1;
      if (!Number.isInteger(count) || count < 1) { bad(`操作 ${r.operation}: approvers.count は 1 以上の整数`); continue; }
      const key = `${r.operation}\u0000${r.phase ?? ''}\u0000${[...rs].sort().join(',')}`;
      const same = operations.find((o) => o.key === key);
      if (same) { same.approvers.count = Math.max(same.approvers.count, count); addOrigin(same, lid); continue; }
      operations.push({ key, operation: r.operation, ...(r.phase ? { phase: r.phase } : {}), approvers: { roles: [...rs], count }, origin: [lid] });
    }
  }
  return {
    acceptance, phases: phases.map((p) => ({ id: p.id, acceptance: p.acceptance })),
    separations, operations: operations.map(({ key, ...o }) => o), problems,
  };
}

function separationProblem(s, cs, acceptance, phases) {
  if (!ID.test(s.id ?? '')) return 'id の形が違う';
  if (!['distinct-persons', 'not-performer'].includes(s.type)) return 'type は distinct-persons・not-performer のどれか';
  if (!cs.length || new Set(cs).size !== cs.length) return 'conditions は重ならない 1 つ以上の条件';
  for (const c of cs) {
    const a = acceptance.find((x) => x.id === c);
    if (!a) return `達成条件 ${c} が無い`;
    if (!HUMAN_DECISION.includes(a.kind)) return `達成条件 ${c} は confirmation か approval にする`;
  }
  if (s.type === 'distinct-persons') {
    if (cs.length < 2) return 'distinct-persons には 2 つ以上の条件が要る';
    if (new Set(cs.map((c) => acceptance.find((x) => x.id === c).target)).size > 1) return 'distinct-persons の条件は同じ成果物を対象にする';
    const units = new Set(cs.flatMap((c) => phases.filter((p) => p.acceptance.includes(c)).map((p) => (p.per ? `${p.per.item}\u0000${p.per.from}` : ''))));
    if (units.size > 1) return 'distinct-persons の条件は、作業単位（工程の per）がそろう工程で使う';
  }
  return null;
}
