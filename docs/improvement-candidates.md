# 改善案から工程候補を作る

採用した改善案（業務プロセス Editor の比較・採用）を、Project の工程の**候補**として明示的に足し、人が承認した digest の候補だけを適用するための対応表・検査・見本です。[tokiwa-ecosystem #14](https://github.com/ryo0221/tokiwa-ecosystem/issues/14) の担当枠 D、[#32](https://github.com/ryo0221/open-workflow-definitions/issues/32)。

モジュールは `workflow-definitions/candidate`（[src/candidate.mjs](../src/candidate.mjs)）、見本は [conformance/candidate/cases.json](../conformance/candidate/cases.json) です。schema・checker・公開している定義は変えていません。

## 持ち分

| | OWD（このモジュール） | 使う側（PaoBub などの Host） |
|---|---|---|
| 候補を作る | 人が書いた対応表で、今の実効の定義に工程・成果物・達成条件・役割を**足す**規則と検査 | 対応表を書く画面、改善案の保存版を固定して引き渡しを作る、候補を保存する |
| 差分・影響 | 何を足したか（trace） | 今の Project との差分・影響の表示、Thread の割り当て、Editor の結び |
| 承認 | 候補の digest。digest が一致した承認だけを適用できるとする判定 | 誰が何人で承認するか（方針：[#908](https://github.com/ryo0221/paobub/issues/908)・[設計 #914](https://github.com/ryo0221/paobub/pull/914)、format 2 は `resolvePolicy`）、承認の保存・本人性・職務分離 |
| 適用 | 適用してよい定義を返す | 版の上げ方、書き込み、定義の変更の記録 |

業務プロセス Editor（OEP）は OWD を import しません。OEP は改善案を保存版として出版し、Host がそれを下の「改善案の引き渡し」の形にします。

## 対応表（改善案 → 工程候補）

| 改善案の側 | 工程候補での扱い | 検査（code） |
|---|---|---|
| 出典の保存版（artifact・version・hash）と比較（id・basis） | そのまま候補に固定し digest に入れる。無版・hash 無しは断る | `unpinned-source` |
| 採用した改善案（state `adopted`） | 対応表の行で工程を 1 つ以上足す。またはこの Project で扱わない理由を `deferred` に書く | `unmapped-improvement`・`deferred-reason`・`duplicate-mapping` |
| 見送り・却下（`deferred`・`rejected`） | 工程にしない | `not-adopted` |
| 改善の作業（実装・試作・試行・効果の計測・採否） | 人が工程・成果物・測定できる達成条件・担当の役割として書く（`add`） | 共通の検査 `definition`（人の確認の無い工程、知らない参照、使われない役割など） |
| 工程の先行依存 | 人が**工程の id**で `after` を書く | 業務フローの作業・辺の id を使えば `flow-as-after`、循環は `definition` |
| 業務フローの順序の辺（sequence） | 工程の順に写さない（扱わない） | メモに書けば `unknown-flow-edge` |
| 分岐・差し戻し・例外の辺（branch・rework・exception） | 採用した改善案の作業に触れるものは、**その改善案の行**で足した達成条件か成果物への**メモ**（`flowNotes`）として残す（2 つの改善案に触れる辺は両方の行に）。工程の順にはしない | `unnoted-flow-edge`・`note-target` |
| 今の定義の要素 | 変えない・置き換えない。候補は足すだけ | `changes-base` |
| format・id・version・gates など | 候補では変えない。format 1 の定義に format 2 の欄（`kind` など）を足すと共通の検査で断る | `mapping-shape`・`definition` |

今の定義を直す（工程を消す・決まりを変える）ことは、工程候補ではなく工程定義の Editor の変更として扱います。

## 改善案の引き渡し

```json
{
  "kind": "improvement-handoff", "format": 1,
  "source": { "artifact": "expense-process", "version": 3, "hash": "sha256:…" },
  "comparison": { "id": "CMP-01", "basis": "sha256:…" },
  "improvements": [{ "id": "IMP-01", "title": "領収書の読み取り支援", "state": "adopted", "tasks": ["T-receipt", "T-check"] }],
  "flow": { "nodes": ["T-submit", "T-receipt", "T-check"], "edges": [{ "id": "E-03", "from": "T-check", "to": "T-submit", "kind": "rework" }] }
}
```

`flow` は、業務フローを工程の順へ写していないことと、分岐・差し戻し・例外の扱いを確かめるためだけに渡します。`nodes` を省いても、辺の両端と改善案の `tasks` は業務の作業として扱います。

## 対応表

```json
{
  "rows": [{
    "improvement": "IMP-01",
    "add": { "phases": [{ "id": "trial", "after": ["prototype"], "…": "…" }], "deliverables": [], "acceptance": [], "roles": [] },
    "flowNotes": [{ "edge": "E-03", "in": "trial.approved", "text": "差し戻しは工程の順にしない。試行で件数と理由を記録する。" }]
  }],
  "deferred": [{ "improvement": "IMP-02", "reason": "別システムの改修が要るため、この Project では扱わない。" }]
}
```

`add` に書けるのは `phases`・`deliverables`・`acceptance`・`roles`・`items`・`rules`・`sections` だけです。

## 関数

- `composeCandidate({ base, handoff, mapping })` → `{ definition, trace, problems }`。`base` は候補を作るときの Project の実効の定義。`problems` は `{ code, message }` で、空でない候補は承認・適用しない。版（`version`）は `base` のまま返し、上げ方は使う側が決める。
- `candidateDigest(input)` → `sha256:…`。`{ kind: "workflow-candidate", format: 1, base: digest(base), handoff, mapping, definition }` を RFC 8785 で正準化した SHA-256（`workflow-definitions/policy` の `digest`）。文・メモ・見送りの理由まで含むので、どれを直しても digest が変わります。問題のある候補には digest を出しません。入力は待つ前に写し取り、その写しだけから作ります。
- `checkApplication(input, current, approval)` → `{ ok, digest, definition, problems }`。`approval` は `{ candidate: digest, decision: "approved" | "rejected" }`。次のときは適用しません。
  - 候補に問題がある（`candidate-invalid`）
  - 承認が無い・却下（`not-approved`）
  - 承認した digest と今の候補の digest が違う（`stale-approval`）。候補の文・役割・人数・メモ・見送り・改善案の保存版のどれを変えても前の承認は効かない
  - 候補を作った後に Project の実効の定義が変わった（`base-moved`）。今の定義から作り直して承認し直す

承認の人数・役割・職務分離はここでは数えません。Host は自分の方針で承認を数え、方針を満たした承認の digest をここに渡します。PaoBub の反映の計画（`planDigest`）に載せる場合は、候補の digest を計画の一部として持ち、Thread の割り当て・Editor の結び・main の head など Host が足すものは計画の digest で固定します。

## 見本

架空の経費精算（[業務プロセス改善](business-process-improvement.md) と同じ題材）。進め方だけの Project に、採用した「領収書の読み取り支援」から 試作 → 経理の照合試行 → 誤読と実工数の計測 → 採否の確認 を足します。照合での差し戻し（rework）・承認へ進む分岐（branch）・読み取り失敗の手動照合（exception）は、試行と計測の達成条件へのメモになります。同じく採用した「必須欄チェック」はこの Project では見送り、却下した「承認者の一段化」は工程にしません。

試験 `test/candidate.test.mjs`：

- IC-T1：候補を作る（正常 1 件、負例 22 件。after に業務フローの id（辺の端だけにある作業も）、メモの無い差し戻し・ほかの改善案の行に移したメモ、形の崩れた配列、採用した案の扱い漏れ、無版の出典、今の要素の置き換え、format を上げる欄、循環、人の確認の無い工程など）
- IC-T2：digest が見本の値と一致し、鍵の順に左右されない。問題のある候補に digest を出さない
- IC-T3：承認した digest の候補だけを適用できる（正常 1 件、負例 8 件。判定を待つ間に入力を書き換えても写し取った候補で判定する）

## 範囲の外

- format 2 の定義の適用。PaoBub は今 format 2 を読み込みで断っており（[#913](https://github.com/ryo0221/paobub/pull/913)）、この候補も format を上げません。format 2 の適用は [#909](https://github.com/ryo0221/paobub/issues/909)〜[#912](https://github.com/ryo0221/paobub/issues/912) の受入条件で進めます。
- 承認方針の保存・層（[#908](https://github.com/ryo0221/paobub/issues/908)、[#914](https://github.com/ryo0221/paobub/pull/914)）。層の検査は `checkPolicyLayers`（[#41](https://github.com/ryo0221/open-workflow-definitions/pull/41)）。
- 候補を作る画面、差分・影響の表示、適用の書き込み（Host）。
