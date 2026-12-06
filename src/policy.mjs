// 方針の要求の合成と、正準化・digest（設計 docs/approval-policy-contract.md §4.1・§6.4）。
// OWD は要求の語彙と「強めることしかできない」合成の規則だけを持つ。層の名前（Workspace・Project など）・保存・権限・本人性は使う側が持つ。
// 実行時依存なし。digest は Web Crypto（globalThis.crypto.subtle）を使う。

const ID = /^[a-z][a-z0-9-]*(\.[a-z0-9-]+)*$/;
const HUMAN_DECISION = ['confirmation', 'approval'];
const isId = (x) => typeof x === 'string' && ID.test(x);
const TYPES = ['raise-kind', 'count', 'add-condition', 'enable-separation', 'add-separation', 'operation', 'classify-work'];

// ==== RFC 8785（JSON Canonicalization Scheme）====

/** JSON の値を RFC 8785 の正準の文字列にする。鍵は UTF-16 の符号単位の順、数は ECMAScript の数の表記。JSON で表せない値は断る。Unicode の正規化はしない。 */
export function canonicalJson(value) {
  if (value === null || typeof value === 'boolean') return JSON.stringify(value);
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new TypeError('正準化できない数: ' + value);
    return JSON.stringify(value); // -0 は 0
  }
  if (typeof value === 'string') return str(value);
  if (Array.isArray(value)) return '[' + Array.from(value, (v) => canonicalJson(v)).join(',') + ']'; // 抜けた要素は undefined として断る
  const proto = typeof value === 'object' ? Object.getPrototypeOf(value) : undefined;
  if (proto === Object.prototype || proto === null) {
    const keys = Object.keys(value).filter((k) => value[k] !== undefined).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    return '{' + keys.map((k) => str(k) + ':' + canonicalJson(value[k])).join(',') + '}';
  }
  throw new TypeError('正準化できない値: ' + typeof value);
}

// RFC 8785 §3.2.2.2：対になっていないサロゲートは誤り（値でも鍵でも）
const LONE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;
function str(s) {
  if (LONE.test(s)) throw new TypeError('対になっていないサロゲートを含む文字列は正準化できない');
  return JSON.stringify(s);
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
 * 層：{ id, version?, mandatory?: 要求[], defaults?: [{ name, requirement }], delegable?: 既定の名前[], overrides?: [{ name, with: 要求 | null }] }
 * - mandatory：すべての層の分を論理積で足す。下の層は外せない。
 * - defaults：名前の付いた要求。持ち主の層が delegable に名前を挙げたものだけ、下の層が overrides で置き換え・外し（null）できる。置き換えが通らなければ前の既定のまま。
 * 定義の条件と必須は、既定をどう変えても下回らない（既定は上に足すだけなので、外しても下限は残る）。
 * 問題のある要求は効かせず problems に出す。使う側は problems のある方針の保存を断り、効かせられない必須があればその条件を保留にする。
 */
export function resolvePolicy(def, layers = []) {
  const problems = [];
  if (def?.format !== 2) problems.push('方針を合わせられるのは format 2 の定義だけ（format 1 は今までどおり）');
  const acceptance = (def.acceptance ?? []).map((a) => ({ ...a, ...(a.approvers ? { approvers: { roles: [...a.approvers.roles], count: a.approvers.count ?? 1 } } : {}), origin: ['definition'] }));
  const separations = (def.separations ?? []).map((s) => ({ ...s, conditions: [...s.conditions], active: s.applies === 'always', origin: ['definition'] }));
  const phases = (def.phases ?? []).map((p) => ({ ...p, acceptance: [...(p.acceptance ?? [])], ...(p.work ? { workOrigin: ['definition'] } : {}) }));
  // 実効の工程：仕事の場（work）は分類があるときだけ持ち、由来（workOrigin）を添える（§5.1。未分類は欄が無い）
  const phaseView = (p) => ({ id: p.id, acceptance: p.acceptance, ...(p.work ? { work: p.work, workOrigin: p.workOrigin } : {}) });
  const operations = [];
  const ids = new Set([...(def.phases ?? []), ...(def.sections ?? []), ...(def.deliverables ?? []), ...acceptance, ...separations].map((x) => x.id));

  if (def?.format !== 2) return { acceptance, phases: phases.map(phaseView), separations, operations, problems };

  const { applied } = registerLayers(layers, problems);

  const condition = (id) => acceptance.find((a) => a.id === id);
  const addOrigin = (x, lid) => { if (!x.origin.includes(lid)) x.origin.push(lid); };
  const same = (x, y) => canonicalJson({ ...x, origin: 0 }) === canonicalJson({ ...y, origin: 0 });

  /** 1 つの要求を確かめ、dry でなければ効かせる。問題があればその文を返す（何も変えない）。 */
  function apply(lid, r, dry, isDefault = false) {
    const bad = shapeProblem(r);
    if (bad) return bad;
    if (r.type === 'raise-kind') {
      const a = condition(r.condition);
      if (!a) return `引き上げる条件 ${r.condition} が無い`;
      if (r.to !== 'approval') return `条件 ${a.id}: 引き上げは approval へだけ`;
      if (!HUMAN_DECISION.includes(a.kind)) return `条件 ${a.id}: ${a.kind} は引き上げられない（人の確認は add-condition で足す）`;
      if (!dry) { a.kind = 'approval'; addOrigin(a, lid); }
    } else if (r.type === 'count') {
      const a = condition(r.condition);
      if (!a) return `人数を変える条件 ${r.condition} が無い`;
      if (!a.approvers) return `条件 ${a.id}: approvers の無い条件の人数は変えられない`;
      if (!Number.isInteger(r.count) || r.count < 1) return `条件 ${a.id}: count は 1 以上の整数`;
      const floor = (def.acceptance ?? []).find((x) => x.id === a.id)?.approvers?.count ?? 1;
      if (a.origin.includes('definition') && r.count < floor) return `条件 ${a.id}: 人数を定義の ${floor} より減らせない`;
      if (!dry && r.count > a.approvers.count) { a.approvers.count = r.count; addOrigin(a, lid); }
    } else if (r.type === 'add-condition') {
      const p = phases.find((x) => x.id === r.phase);
      if (!isId(r.id)) return `足す条件の id の形が違う: ${r.id}`;
      if (!p) return `条件 ${r.id}: 工程 ${r.phase} が無い`;
      if (!HUMAN_DECISION.includes(r.kind)) return `条件 ${r.id}: 足せるのは confirmation・approval だけ`;
      if (!(p.deliverables ?? []).includes(r.target)) return `条件 ${r.id}: 対象 ${r.target} は工程 ${p.id} の成果物でない`;
      const rs = r.approvers?.roles;
      if (!Array.isArray(rs) || !rs.length || !rs.every(isId) || new Set(rs).size !== rs.length) return `条件 ${r.id}: approvers.roles は重ならない役割の id の並び`;
      const count = r.approvers.count ?? 1;
      if (!Number.isInteger(count) || count < 1) return `条件 ${r.id}: approvers.count は 1 以上の整数`;
      const had = condition(r.id);
      if (isDefault && !had && reserved.has(r.id)) return `条件 ${r.id}: id は必須の要求が足すので、既定では足せない`;
      const next = { id: r.id, text: r.text ?? '', kind: r.kind, checkedBy: '人', target: r.target, approvers: { roles: [...rs], count }, origin: [lid] };
      if (had) {
        if (had.origin.includes('definition') || !same(had, next)) return `条件 ${r.id} はもうある（同じ id で別の中身は足せない）`;
        if (!p.acceptance.includes(r.id)) return `条件 ${r.id} はもう別の工程に足してある（同じ id を別の工程に足せない）`;
        if (!dry) addOrigin(had, lid);
        return null;
      }
      if (ids.has(r.id)) return `条件 ${r.id}: id が定義の工程・成果物・分離と重なる`;
      if (!dry) { acceptance.push(next); ids.add(r.id); p.acceptance.push(r.id); }
    } else if (r.type === 'enable-separation') {
      const s = separations.find((x) => x.id === r.separation);
      if (!s) return `有効にする分離 ${r.separation} が無い`;
      if (!dry) { s.active = true; addOrigin(s, lid); }
    } else if (r.type === 'add-separation') {
      const s = r.separation ?? {};
      const cs = Array.isArray(s.conditions) ? s.conditions : [];
      const why = separationProblem(s, cs, acceptance, phases);
      if (why) return `分離 ${s.id}: ${why}`;
      const had = separations.find((x) => x.id === s.id);
      if (isDefault && !had && reserved.has(s.id)) return `分離 ${s.id}: id は必須の要求が足すので、既定では足せない`;
      const next = { id: s.id, type: s.type, conditions: [...cs], applies: 'always', ...(s.text ? { text: s.text } : {}), active: true, origin: [lid] };
      if (had) {
        if (had.origin.includes('definition') || !same(had, next)) return `分離 ${s.id} はもうある（同じ id で別の中身は足せない）`;
        if (!dry) addOrigin(had, lid);
        return null;
      }
      if (ids.has(s.id)) return `分離 ${s.id}: id が定義の工程・成果物・条件と重なる`;
      if (!dry) { separations.push(next); ids.add(s.id); }
    } else if (r.type === 'classify-work') {
      // 強める向きだけ：未分類・host → external。external を host に、分類を未分類に戻す要求は語彙に無い
      const p = phases.find((x) => x.id === r.phase);
      if (!p) return `仕事の場を決める工程 ${r.phase} が無い`;
      if (!dry) { if (p.work !== 'external') { p.work = 'external'; p.workOrigin = [lid]; } else if (!p.workOrigin.includes(lid)) p.workOrigin.push(lid); }
    } else if (r.type === 'operation') {
      if (typeof r.operation !== 'string' || !r.operation) return 'operation は操作の名前（使う側が決める）';
      if (r.phase !== undefined && !isId(r.phase)) return `操作 ${r.operation}: phase は工程の id`;
      if (r.phase !== undefined && !phases.some((p) => p.id === r.phase)) return `操作 ${r.operation}: 工程 ${r.phase} が無い`;
      const rs = r.approvers?.roles;
      if (!Array.isArray(rs) || !rs.length || !rs.every(isId) || new Set(rs).size !== rs.length) return `操作 ${r.operation}: approvers.roles は重ならない役割の id の並び`;
      const count = r.approvers.count ?? 1;
      if (!Number.isInteger(count) || count < 1) return `操作 ${r.operation}: approvers.count は 1 以上の整数`;
      if (dry) return null;
      const key = JSON.stringify([r.operation, r.phase ?? null, [...rs].sort()]);
      const had = operations.find((o) => o.key === key);
      if (had) { had.approvers.count = Math.max(had.approvers.count, count); addOrigin(had, lid); return null; }
      operations.push({ key, operation: r.operation, ...(r.phase ? { phase: r.phase } : {}), approvers: { roles: [...rs], count }, origin: [lid] });
    }
    return null;
  }

  // 効かせる順：その時点の候補の種類で、足す条件 → 強める要求 → 足す分離。通らない要求は、ほかの要求が効いて通るようになるまで繰り返し試す。
  // 既定は今の候補（いちばん新しい置き換え）から試し、どうしても通らなければ問題にして一つ前の既定に戻る。外した（null）既定は効かせない
  const RANK = { 'add-condition': 0, 'add-separation': 2 };
  // 必須の要求が足す id は既定に取らせない（既定は必須を下回れない）。外した（null）既定だけが null を持てる
  const reserved = new Set(applied.filter((e) => !e.chain).flatMap((e) => adds(e.req)));
  const pending = applied.map((e) => (e.chain ? { name: e.name, chain: e.chain, failed: new Set() } : { lid: e.lid, req: e.req }));
  const chains = pending.filter((e) => e.chain);
  const walk = (e) => walkChain(e.chain, e.failed);
  for (const e of chains) e.at = walk(e).at;
  const current = (e) => (e.chain ? e.chain[e.at] : e);
  const rank = (e) => RANK[current(e).req?.type] ?? 1;
  for (;;) {
    let progress = false;
    for (const e of [...pending].sort((a, b) => rank(a) - rank(b))) {
      const c = current(e);
      if ((e.chain && c.req === null) || !apply(c.lid, c.req, true, !!e.chain)) {
        if (c.req !== null) apply(c.lid, c.req, false, !!e.chain);
        pending.splice(pending.indexOf(e), 1); progress = true;
      }
    }
    if (progress) continue;
    const stuck = pending.filter((e) => e.chain);
    if (!stuck.length) break;
    // 戻す既定を選ぶ：まだ無い条件・分離を指すだけの候補は、ほかの既定が戻って足すかもしれないので後回しにする。
    // 1) 指す先が揃っているのに通らない候補 → 2) 指す先をどの候補も足さない候補 → 3) 古い既定が、ほかの候補の指す先を足す既定（1 つ）→ 4) 残り全部
    const missing = (e) => refs(current(e).req).filter((id) => !condition(id) && !separations.some((x) => x.id === id));
    const provides = (e, to) => e.chain.slice(0, to).filter((_, k) => !e.failed.has(k)).flatMap((c) => adds(c.req));
    const allProvided = new Set(pending.flatMap((e) => (e.chain ? provides(e, e.chain.length) : adds(e.req))));
    let back = stuck.filter((e) => !missing(e).length);
    if (!back.length) back = stuck.filter((e) => missing(e).some((id) => !allProvided.has(id)));
    if (!back.length) {
      const wanted = new Set(stuck.flatMap(missing));
      const one = stuck.find((e) => provides(e, e.at).some((id) => wanted.has(id)));
      back = one ? [one] : stuck;
    }
    for (const e of back) {
      const c = current(e);
      problems.push(`層 ${c.lid}: 既定 ${e.name}: ${apply(c.lid, c.req, true, true)}`);
      e.failed.add(e.at); e.at = walk(e).at;
      if (e.at < 0) pending.splice(pending.indexOf(e), 1);
    }
  }
  for (const e of chains) {
    for (const { k, owner } of walk(e).denied) {
      problems.push(owner ? `層 ${e.chain[k].lid}: 既定 ${e.name} は ${owner} が委任していないので変えられない` : `層 ${e.chain[k].lid}: 既定 ${e.name} は効いていないので変えられない`);
    }
  }
  for (const e of pending) problems.push(`層 ${e.lid}: ${apply(e.lid, e.req, true)}`);
  return {
    acceptance, phases: phases.map(phaseView),
    separations, operations: operations.map(({ key, ...o }) => o), problems,
  };
}

/**
 * 層の並びを読み、既定の並び（chain）と効かせる要求を作る。形の悪い要求・上に無い既定の置き換え・重なる既定の名前・無い既定の委任は problems に足す。
 * 既定：名前 → { chain: [{ lid, req | null, delegable }]（古い順） }。委任の確かめは walkChain で行う。
 */
function registerLayers(layers, problems) {
  const defaults = new Map();
  const applied = []; // { lid, req } または { chain }
  layers.forEach((layer, li) => {
    const lid = layer?.id ?? `#${li}`;
    const delegable = layer?.delegable ?? [];
    for (const r of layer?.mandatory ?? []) applied.push({ lid, req: r });
    for (const o of layer?.overrides ?? []) {
      const had = defaults.get(o?.name);
      if (!had) { problems.push(`層 ${lid}: 変える既定 ${o?.name} が上の層に無い`); continue; }
      if (o.with === undefined) { problems.push(`層 ${lid}: 既定 ${o.name} の with が無い（外すときは null）`); continue; }
      const bad = o.with === null ? null : shapeProblem(o.with) ?? mandatoryOnly(o.with);
      if (bad) { problems.push(`層 ${lid}: 既定 ${o.name}: ${bad}`); continue; } // 形の悪い置き換えは受け取らない（持ち主も委任も前のまま）
      had.chain.push({ lid, req: o.with, delegable: delegable.includes(o.name) });
    }
    for (const d of layer?.defaults ?? []) {
      if (typeof d?.name !== 'string' || !d.name) { problems.push(`層 ${lid}: 既定に name が無い`); continue; }
      if (defaults.has(d.name)) { problems.push(`層 ${lid}: 既定 ${d.name} はもうある（変えるときは overrides）`); continue; }
      const bad = shapeProblem(d.requirement) ?? mandatoryOnly(d.requirement); // 外す（null）のは overrides だけ。最初の既定には要求が要る
      if (bad) { problems.push(`層 ${lid}: 既定 ${d.name}: ${bad}`); continue; }
      defaults.set(d.name, { chain: [{ lid, req: d.requirement, delegable: delegable.includes(d.name) }] });
    }
    const named = new Set((layer?.defaults ?? []).map((d) => d?.name));
    for (const n of delegable) if (!defaults.has(n) && !named.has(n)) problems.push(`層 ${lid}: 委任する既定 ${n} が無い`);
  });
  for (const [name, d] of defaults) applied.push({ name, chain: d.chain });
  return { defaults, applied };
}

/**
 * 通らなかった置き換え（failed の番号）を飛ばして既定の並びをたどり、今の候補（at、無ければ -1）と、委任の無い置き換え（その時の持ち主つき）を返す。
 * 通らなかった置き換えは持ち主も委任も変えないので、その下の層の置き換えは、戻った先の委任で確かめる
 */
function walkChain(chain, failed = new Set()) {
  let at = -1; const denied = [];
  chain.forEach((c, k) => {
    if (failed.has(k)) return;
    if (k === 0) at = 0;
    else if (at >= 0 && chain[at].delegable) at = k;
    else denied.push({ k, owner: at >= 0 ? chain[at].lid : null });
  });
  return { at, denied };
}

/**
 * 定義を見ずに確かめられることだけを確かめる（format 1 の定義を使う Project でも、方針の保存の前に使う）。
 * 要求の形、既定の名前の重なり、上に無い既定の置き換え、無い既定の委任、委任されていない既定の置き換え・外し。
 * 置き換えが通るかどうかは定義が要るので、どの通り方でも委任の無い置き換えだけを問題にする（残りは resolvePolicy で確かめる）。
 * 条件・役割・工程の id が定義にあるかは確かめない。
 */
export function checkPolicyLayers(layers = []) {
  const problems = [];
  if (!Array.isArray(layers)) return ['層は並びで渡す'];
  layers.forEach((layer, li) => {
    if (!layer || typeof layer !== 'object' || Array.isArray(layer)) { problems.push(`層 #${li}: 層はオブジェクト`); return; }
    if (!isId(layer.id)) problems.push(`層 #${li}: id が要る`);
    for (const f of ['mandatory', 'defaults', 'delegable', 'overrides']) if (layer[f] !== undefined && !Array.isArray(layer[f])) problems.push(`層 ${layer.id ?? `#${li}`}: ${f} は並び`);
  });
  if (problems.length) return problems;
  const { applied } = registerLayers(layers, problems);
  for (const e of applied) {
    if (!e.chain) { const bad = shapeProblem(e.req); if (bad) problems.push(`層 ${e.lid}: ${bad}`); continue; }
    // 置き換え k は、それより前のどれか（そこまでがすべて通らなかったときに持ち主になれるもの）が委任していれば、通ることがある。
    // どの通り方でも委任の無い置き換えだけを問題にする（resolvePolicy は、どの通り方でもこれを問題にする）
    const owners = new Map(walkChain(e.chain).denied.map((d) => [d.k, d.owner]));
    // 定義に依らず必ず通る置き換え（外す null、工程を指さない operation）の前の層には持ち主が戻らない（持ち主になりうるのは、間にそれが無いものだけ）
    const reachable = [true];
    for (let k = 1; k < e.chain.length; k++) {
      reachable[k] = e.chain.slice(0, k).some((c, i) => reachable[i] && c.delegable && !e.chain.slice(i + 1, k).some((m, j) => reachable[i + 1 + j] && alwaysPasses(m.req)));
      if (reachable[k]) continue;
      const owner = owners.get(k);
      problems.push(owner ? `層 ${e.chain[k].lid}: 既定 ${e.name} は ${owner} が委任していないので変えられない` : `層 ${e.chain[k].lid}: 既定 ${e.name} は効いていないので変えられない`);
    }
  }
  return problems;
}

/**
 * 必須（mandatory）にだけ書ける要求。classify-work（§5.1）は既定にも置き換えにも書けない：
 * 既定にすると、委任された下の層が外す・別の工程に置き換えるだけで external の分類を取り消せてしまう（外の行為の実施者の証跡を要らなくする）。
 * 分類を外すには、上の層の方針の版を変える（使う側の影響分析・承認・再評価の対象）
 */
const mandatoryOnly = (r) => (r?.type === 'classify-work' ? `classify-work は必須（mandatory）にだけ書ける（既定にすると下の層が外せて external の分類を取り消せるので）` : null);

/** 形が通れば、定義に依らず必ず通る置き換え（外す null と、工程を指さない operation）。持ち主はその前の層に戻らない */
const alwaysPasses = (r) => r === null || (r.type === 'operation' && r.phase === undefined);

/** 状態によらない形の確かめ。既定の置き換えは、これを通ったものだけ受け取る */
function shapeProblem(r) {
  if (!r || typeof r !== 'object' || !TYPES.includes(r.type)) return `要求の type は ${TYPES.join('・')} のどれか`;
  const roles = (rs, what) => (!Array.isArray(rs) || !rs.length || !rs.every(isId) || new Set(rs).size !== rs.length ? `${what}: approvers.roles は重ならない役割の id の並び` : null);
  const count = (n, what) => (n !== undefined && (!Number.isInteger(n) || n < 1) ? `${what}: approvers.count は 1 以上の整数` : null);
  if (r.type === 'raise-kind') return typeof r.condition !== 'string' ? 'raise-kind には condition が要る' : r.to !== 'approval' ? `条件 ${r.condition}: 引き上げは approval へだけ` : null;
  if (r.type === 'count') return typeof r.condition !== 'string' ? 'count には condition が要る' : !Number.isInteger(r.count) || r.count < 1 ? `条件 ${r.condition}: count は 1 以上の整数` : null;
  if (r.type === 'add-condition') {
    if (!isId(r.id)) return `足す条件の id の形が違う: ${r.id}`;
    if (!HUMAN_DECISION.includes(r.kind)) return `条件 ${r.id}: 足せるのは confirmation・approval だけ`;
    if (!isId(r.phase)) return `条件 ${r.id}: phase（足す工程の id）が要る`;
    if (!isId(r.target)) return `条件 ${r.id}: target（対象の成果物の id）が要る`;
    if (r.text !== undefined && typeof r.text !== 'string') return `条件 ${r.id}: text は文字列`;
    return roles(r.approvers?.roles, `条件 ${r.id}`) ?? count(r.approvers.count, `条件 ${r.id}`);
  }
  if (r.type === 'enable-separation') return typeof r.separation !== 'string' ? 'enable-separation には separation が要る' : null;
  if (r.type === 'add-separation') {
    const sp = r.separation ?? {};
    if (!isId(sp.id)) return `分離 ${sp.id}: id の形が違う`;
    if (!['distinct-persons', 'not-performer'].includes(sp.type)) return `分離 ${sp.id}: type は distinct-persons・not-performer のどれか`;
    if (!Array.isArray(sp.conditions) || !sp.conditions.length || !sp.conditions.every((c) => typeof c === 'string') || new Set(sp.conditions).size !== sp.conditions.length) return `分離 ${sp.id}: conditions は重ならない 1 つ以上の条件`;
    if (sp.type === 'distinct-persons' && sp.conditions.length < 2) return `分離 ${sp.id}: distinct-persons には 2 つ以上の条件が要る`;
    if (sp.text !== undefined && typeof sp.text !== 'string') return `分離 ${sp.id}: text は文字列`;
    return null;
  }
  if (r.type === 'classify-work') return !isId(r.phase) ? 'classify-work には phase（工程の id）が要る' : r.work !== 'external' ? `工程 ${r.phase}: 仕事の場は external へだけ変えられる（host にはできない）` : null;
  if (typeof r.operation !== 'string' || !r.operation) return 'operation は操作の名前（使う側が決める）';
  if (r.phase !== undefined && !isId(r.phase)) return `操作 ${r.operation}: phase は工程の id`;
  return roles(r.approvers?.roles, `操作 ${r.operation}`) ?? count(r.approvers.count, `操作 ${r.operation}`);
}

/** 要求が指す、方針で足せる条件・分離の id */
function refs(r) {
  if (!r) return [];
  const ids = (xs) => xs.filter((x) => typeof x === 'string'); // 形の悪い要求でも落ちない
  if (r.type === 'raise-kind' || r.type === 'count') return ids([r.condition]);
  if (r.type === 'enable-separation') return ids([r.separation]);
  if (r.type === 'add-separation') return Array.isArray(r.separation?.conditions) ? ids(r.separation.conditions) : [];
  return [];
}

/** 要求が足す条件・分離の id */
function adds(r) {
  const id = r?.type === 'add-condition' ? r.id : r?.type === 'add-separation' ? r.separation?.id : undefined;
  return typeof id === 'string' ? [id] : [];
}

function separationProblem(s, cs, acceptance, phases) {
  if (!isId(s.id)) return 'id の形が違う';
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
