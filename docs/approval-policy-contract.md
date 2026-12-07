# 仕事ごとの完了・確認・承認・職務分離の共通契約（設計案・改訂 2）

関連 [#35](https://github.com/ryo0221/open-workflow-definitions/issues/35)、[#33](https://github.com/ryo0221/open-workflow-definitions/pull/33)、[#34](https://github.com/ryo0221/open-workflow-definitions/pull/34)、[#36](https://github.com/ryo0221/open-workflow-definitions/pull/36)（初版）、[PaoBub #892](https://github.com/ryo0221/paobub/issues/892)。基準 main 4b955737。

これは設計。schema・checker・定義・生成物はまだ変えない。新しい欄はまだ使えない。§10 の判断 D1–D7 は独立レビューを経て、2026-12-02 に Ryo がすべて推奨案で採用した。次は S1（§9）。

改訂 2 で変えたこと（独立レビューの 11 件も反映済み）（#36 のレビュー pullrequestreview-6160833023 への対応）：

| レビューの指摘 | 対応 |
|---|---|
| 1. 旧 Host が新しい形式を拒否する仕組み | `format: 2` に決める案を §3.1 に書いた（D1） |
| 2. #33・#34 の人の条件の移行表 | §7 に全条件の表を置いた（D6） |
| 3. 職務分離を定義の下限として書けるか | 定義側に `always` と `when-policy` の 2 段を持たせる案を §5 に書いた（D3） |
| 4. 決裁待ちでも進められる範囲 | §6.2 に既定と選択肢を書いた（D4） |
| 軽微：digest の正準化 | RFC 8785 ＋ SHA-256 を §6.4 に書いた（D7） |

## 1. 目的と非目的

一人でも大企業でも、同じ工程定義で仕事ができるようにする。承認の有無を、企業規模や利用人数では決めない。仕事の性質、成果物の用途、権限、リスク、適用される方針で決める。

- 通常の調査・分析・資料作成・実装は、担当者の完了と、必要な確認・AI 検証だけで終えられる。正式承認が要らない仕事に、承認待ちを作らない。
- 投資判断・対外公開・重大な変更など、適用方針が正式承認を求める仕事は、その条件を満たすまで決裁済みにしない。
- 個人でも、契約・法令・定義・組織が課す必須条件は省略しない。ただし外部の法令が当てはまるかどうかを OWD が判断する仕組みにはしない。
- AI の検証を、人の確認や正式承認の代わりにしない。

変えないもの：既存の引用・網羅・`per`・工程の順（`after`）・役割・版・アクセスの制約、`format: 1` の定義の意味、`approvers.roles` / `count` の意味。Workspace・Project・Organization など PaoBub 固有の管理単位を、OWD の必須構造にしない。

## 2. 現行の仕組み（調査結果）

### 2.1 OWD（main 4b955737）

- `acceptance[]` は `checkedBy`（人・AI）と `target` を持つ。人の条件だけが `approvers { roles, count }` を持てる（`src/check.mjs` 173–180 行）。
- `approvers` の意味は「`roles` のどれかを持つ、違う自然人の確かめが `count` 人分」（schema の説明文と `docs/approval-policy.md`）。役割ごとの人数や、役割間の別人性は表せない。
- checker はすべての工程に人の達成条件を要求する（`src/check.mjs` 188–191 行「人が確かめる達成条件が無い」）。そのため「担当者の完了だけで終わる工程」を書く方法が無い。人の条件は、担当者の確認なのか正式承認なのかを機械では区別できない。
- `format` は `const: 1`。schema も checker も `format` が 1 でない定義を落とす。
- `after` は「先に終えている工程」。PaoBub ではこれを受け入れの順として使う。

### 2.2 PaoBub（dev bc7fb76）

| 仕組み | 今の意味 | 場所 |
|---|---|---|
| `approval_policies` | 範囲（Project。フォルダーの Subproject は親）ごとの「どの組織から何人」。工程の受け入れ・段の受け入れ・出荷だけに効く | `apps/api/src/policies.ts` |
| 承認の数え方 | 今の版・今の条件・今の根拠の承認だけを数える。条件が無ければ、承認できる人 1 人で満たす（`counting.length >= 1`） | `policies.ts` `evaluate` |
| `role_assignments` | Project が定義の役割に人を割り当てる。条件ごとの確かめは `conditions_json [{id, as, via?}]` に残す。役割の重なりは二部マッチングで数える | `apps/api/src/condition-checks.ts`、設計 `docs/design/i396-condition-approvals.md` |
| `approval_records` | 書き足すだけの承認の記録（版・本人・行動した組織・根拠・方針の版） | migrations 44・46 |
| `delegations` | 同じ組織の中の 1 段だけの委任 | `docs/design/organization-permissions.md` §3 |
| 確かめ役の設定 | 組織 → Project → Thread の継承と、下の段を止める「固定」 | `docs/design/role-models.md` §4 |
| `gate_policy` | 組織ごとの、定義が持ち込むゲートのコマンドの承認（`organization-approval`・`project-managed`）。業務承認とは別物 | `apps/api/src/features/gate-records.ts` |
| `workspaces` | 組織に属する作業場所。Project は `workspace_id` を持つ。業務承認の設定はまだ無い | `apps/api/src/store/schema.sql` |
| 定義の読み込み | 固定した版の OWD の `check` をそのまま使う（`format` が 1 でない定義はそこで落ちる）。PaoBub 自身は定義の `format` を見ていない（`repo.ts` 218 行は Project の `workflow.json` の検査） | `packages/framework/src/definition.ts` 2 行、`apps/api/src/features/definitions.ts` |
| 定義の digest | `id`・`version` を除いた本文を、独自の `canonicalJson` で正準化した SHA-256 | `apps/api/src/features/definition-versions.ts` 20–22 行 |

この調査から分かる、今の PaoBub の不足：

1. 工程の受け入れには、承認の付与（「承認」）を持つ人が最低 1 人要る。大企業の担当者が「承認」の付与を持たないと、通常の調査工程でも別の人を待つ（受入例 B を満たせない）。
2. Workspace の段の方針が無い。Project の `approval_policies` は Project 管理者が自由に変えられ、上の段の必須統制で縛れない（受入例 E を満たせない）。
3. 役割間の自然人の分離（財務と法務を別人にする）を、方針として要求できない（受入例 D）。今の二部マッチングは、条件ごとの人数を満たす組合せを探すだけ。

## 3. 定義の形（OWD）

### 3.1 新しい形の見分け方（D1）

新しい欄（`kind`・`performers`・`separations`）を使う定義は `format: 2` にする。`format: 2` は `format: 1` の欄をすべて持ち、意味も同じ。違いは §3.2–§3.4 の欄だけ。

- 旧 Host（`format: 1` しか知らない OWD の checker を使う Host。今の PaoBub もそう）は、読み込みの段階で落とす。新しい必須条件を黙って無視する配布にならない。
- ただし Host が OWD の固定を S1 より後に進めると、checker は `format: 2` を通す。そのため Host は、新しい欄を解釈できるようになるまで、自分の読み込みで `format: 2` を断る（PaoBub の H1）。これを OWD の固定を進める前提条件にする。
- #35 の受入例 7 は「未対応の Host は承認を保留し、通常作業に新しい統制を一律には適用しない」としている。D1 は定義については、これより厳しく定義ごと読み込みを断る。`format: 2` では `kind` が工程の終わり方そのものを決めるので、一部だけ読んで通常作業を進めると、確認が要るか要らないかを取り違えるため。§6.3 の「解釈できない」保留は、方針の要求（§4.1）にだけ使う。
- `format: 1` の定義は今のまま有効。checker は `format` で検査を分ける。`format: 1` の定義を `format: 2` に自動で読み替えない。
- 既存の定義を新しい形にするときは、定義の新版を出す（§7）。

### 3.2 条件の種類（D2）

`format: 2` では、各達成条件が `kind` を必ず持つ。

| `kind` | 意味 | 行う者 | `checkedBy` | 書ける欄 | 必要な証跡（Host） |
|---|---|---|---|---|---|
| `verification` | AI・機械による検証 | 検証器 | `AI` だけ | `rules` | 検証器・対象版・結果・根拠 |
| `completion` | 担当者が仕事を終えたことの記録 | 担当者（人） | `人` だけ | `performers` | 担当者・対象版・完了時刻 |
| `confirmation` | 人による内容の確認 | 役割を持つ人（担当者本人でもよい） | `人` だけ | `approvers` | 確認者・役割・対象版・結果 |
| `approval` | 権限を持つ人の正式承認 | 役割を持ち、Host の承認権限を持つ人 | `人` だけ | `approvers` | 承認者・役割・権限の根拠・対象版・方針の版・結果 |

- `checkedBy` は残し、`kind` と食い違う組を checker が落とす。今 `checkedBy` を読む利用側のコードはそのまま動く。
- `approvers { roles, count }` の意味は変えない。`confirmation` と `approval` でだけ書ける。`completion` に `approvers` は書けない。
- `completion` の `performers { roles }` は「この仕事の担当になれる役割」。人数は持たない。誰が担当かは Host が決める。書かなければ、Host がその作業の担当者とした人。
- `rules`（この条件を機械で確かめる規則）は、`format: 1` と同じく人の条件にも書ける。人の条件の `rules` は、人が確かめる前提を機械で確かめる規則で、人の確認・承認の代わりにはならない。
- 保存は条件ではない。保存しただけで完了・確認・承認にはしない。
- 自己確認・自己承認は、別人性が求められない限り有効。ただし Host は「独立審査済み」と表示しない（§5）。

### 3.3 工程に要る条件（checker の規則）

`format: 1` の規則「工程ごとに人の条件が 1 つ以上」はそのまま。`format: 2` では次に置き換える。

- 工程ごとに、`completion`・`confirmation`・`approval` のどれかが 1 つ以上要る。人の確認が要らない工程は、`completion`（と `verification`）だけで書く。こうして「確認が要らない」ことを定義で明示する。書き忘れで人の手が消える定義にはならない。
- `completion` は工程ごとに高々 1 つ。
- `verification` だけの工程は作れない（誰も完了の責任を持たない工程になるので）。
- 今の規則「どの役割も、どれかの達成条件で使う」（`src/check.mjs` 182 行）は、`format: 2` では `approvers.roles` と `performers.roles` の両方を数える。

### 3.4 例（`format: 2`）

```json
{
  "format": 2,
  "acceptance": [
    { "id": "market.complete", "kind": "verification", "checkedBy": "AI", "target": "market-research", "text": "…" },
    { "id": "market.approved", "kind": "confirmation", "checkedBy": "人", "target": "market-research",
      "approvers": { "roles": ["research-owner"] }, "text": "…" },
    { "id": "investment.finance-approved", "kind": "approval", "checkedBy": "人", "target": "investment-decision",
      "approvers": { "roles": ["finance-reviewer"] }, "text": "…" },
    { "id": "investment.risk-approved", "kind": "approval", "checkedBy": "人", "target": "investment-decision",
      "approvers": { "roles": ["risk-reviewer"] }, "text": "…" }
  ],
  "separations": [
    { "id": "investment.independent-reviews", "type": "distinct-persons",
      "conditions": ["investment.finance-approved", "investment.risk-approved"], "applies": "when-policy",
      "text": "財務審査と法務・リスク審査を別の自然人が行う" }
  ]
}
```

## 4. 方針の契約：OWD と Host の分担（D5）

### 4.1 OWD が持つもの

OWD は「方針が条件に足せる要求の語彙」と「強めることしかできない」という合成の規則だけを持つ。Workspace・Project などの管理単位と、その保存・継承・委任の形は持たない。

方針の要求は 2 種類に分ける。

- **必須**：下の層が外せない要求。上の層ほど先に効き（PaoBub なら Organization → Workspace → Project）、すべての層の必須を論理積で合わせる。強めることしかできない。
- **既定**：上の層が置く初期値。上の層が委任した範囲の中でだけ、下の層が変えられる（弱めることも含む）。ただし、定義の条件とすべての層の必須を合わせたものを下回れない。委任の無い既定は、下の層から変えられない。

要求の語彙（対象は確定した ID だけ。初版は自然言語やリスクの分類で対象を選ばない）：

| 要求 | 意味 | 強める向き |
|---|---|---|
| `kind` の引き上げ | `confirmation` を `approval` にする | この向きだけ。`verification` や `completion` は引き上げない（人の確認を足したいときは「追加の条件」で足す）。下げられない |
| 人数 | `count` を増やす | 増やすだけ |
| 追加の条件 | 同じ対象に、別の役割の `confirmation`・`approval` を足す。役割は定義の `roles` にあるものか、Host が自分で定めた役割（ID が定義の役割と重ならないもの） | 足すだけ。元の条件は消さない |
| 分離の有効化 | `applies: "when-policy"` の分離を効かせる。新しい分離を足す | 足すだけ |
| 対象の操作 | Host の操作（公開・共有・出力など）に正式承認を求める | 操作名は Host が決める。OWD は列挙しない |

合成の規則：

- 定義の条件が下限。必須はこの下限に足すだけ。既定は委任の範囲で変えられるが、下限と必須を下回らない。どの層も、定義の条件を消す・弱める・役割を外すことはできない。
- 複数の層の要求は論理積で合わせる。「いちばん厳しいモード」を 1 つ選ぶのではない。親が確認者 A、子が承認者 B を求めたら、両方要る。B の承認で A の確認を消さない。
- 結果が満たせない（役割に人がいない・分離を満たす人数が足りない）ときは、その条件だけを保留にする（§6.3）。弱い方針へ自動で落とさない。
- 要求の対象・重なり・矛盾は機械で検査できる形にする。OWD は合成の結果を確かめる見本（入力の定義と要求の並び → 期待する実効条件）を置き、Host はそれで自分の解決器を試せる。

### 4.1a 要求と層の形（S2）

S2 で、§4.1 の規則を純粋な関数 `resolvePolicy(定義, 層の並び)`（`workflow-definitions/policy`）と見本 `conformance/policy/cases.json` にした。層の名前や保存の形は使う側が決め、関数には上の層から下の層の順に渡す。

| 要求の `type` | 欄 | 意味 |
|---|---|---|
| `raise-kind` | `condition`・`to: "approval"` | `confirmation` を `approval` にする。ほかの向きは問題 |
| `count` | `condition`・`count` | 人数を増やす。定義の人数より少ない値は問題、ほかの層より少ない値は効かない（多い方） |
| `add-condition` | `id`・`phase`・`target`・`kind`（confirmation・approval）・`approvers`・`text` | 条件を足す。定義の id と重ねられない |
| `enable-separation` | `separation` | 定義の `when-policy` の分離を効かせる |
| `add-separation` | `separation { id, type, conditions, text }` | 新しい分離を足す（効く）。検査は定義の分離と同じ（同じ成果物・同じ作業単位） |
| `operation` | `operation`・`phase`（任意）・`approvers` | 使う側の操作（公開・支出など）に正式承認を求める。同じ操作・工程・役割は人数の多い方 |
| `classify-work` | `phase`・`work: "external"` | 工程の仕事の場を `external` にする（§5.1）。未分類・`host` → `external` の向きだけ。`host` へ下げる・未分類に戻す要求は無い。必須（`mandatory`）にだけ書け、既定・置き換えには書けない |

層は `{ id, version?, mandatory?, defaults?, delegable?, overrides? }`。

- `mandatory`：すべての層の分を足す。下の層は外せない。
- `defaults`：`[{ name, requirement }]`。既定の名前（`name`）は要求の中の条件の `id` とは別。持ち主の層が `delegable` に名前を挙げたものだけ、下の層が `overrides: [{ name, with: 要求 | null }]` で置き換える・外す。委任の無い既定を変えようとすると問題にし、元の既定を効かせたままにする。形の悪い置き換え（0 人・役割 id が文字列でないなど）は受け取らず、持ち主と委任も前のままにする。形は良いが通らない置き換え（指す条件が無いなど）は、ほかの要求が効いた後にもう一度試し、それでも通らなければ問題にして前の既定を効かせる。通らなかった置き換えは持ち主も委任も変えないので、その下の層の置き換えは、戻った先の既定の委任で確かめる。まだ無い条件を指すだけの置き換えは、ほかの既定が前の既定に戻ってその条件を足すかもしれないので、戻すのを後回しにする。必須の要求が足す条件・分離の id は既定では足せない（既定が先に取って必須を締め出さない）。`null` で外せるのは `overrides` だけで、最初の既定と `mandatory` には要求が要る。
- `add-condition` は同じ id を別の工程に足せない（問題にする）。
- 既定は定義と必須の上に足すだけなので、外したり弱めたりしても、定義の条件と必須は下回らない。
- 結果は、実効の条件（`origin` に由来の層）・工程ごとの条件・分離（`active`）・操作の要求・問題（`problems`）。問題のある要求は効かせない。使う側は問題のある方針の保存を断る。
- `format: 1` の定義には何も合わせない（問題を返し、定義のまま）。
- `checkPolicyLayers(層の並び)` は定義を見ずに確かめられることだけを確かめる：層・欄の形、要求の形（`mandatory` も）、既定の名前の重なり、上の層に無い既定の置き換え、無い既定の委任、どの通り方でも委任の無い置き換え（間の層の置き換えが通らなければ持ち主が戻るので、戻った先が委任していれば問題にしない。外す置き換え `null` と工程を指さない `operation` は定義に依らず必ず通るので、その前には戻らない）。条件・役割・工程の id が定義にあるかや、置き換えが通るかは確かめない。`format: 1` の定義を使う Project でも、方針を保存する前にこれで確かめる（format 2 の定義を使うなら `resolvePolicy` の問題も見る）。ここで出る問題は `resolvePolicy` も出す。

### 4.2 Host が持つもの

- 方針の層（PaoBub なら Organization・Workspace・Project）と、その保存・版・継承・委任範囲・固定・例外の権限
- 実効条件の決定（§4.1 の規則に従う）と、その由来・digest の記録
- 役割と自然人の対応、本人性、認可、承認者の適格性
- 承認の対象版と方針の版の固定、確認・承認の証跡
- 変更時の影響分析・失効・再確認・再承認、同時に確定したときの整合性
- 方針の設定を変える権限の制御（AI に変えさせない）

## 5. 人数と職務分離（D3）

`approvers.count` は今のまま「その条件の、違う自然人の人数」。役割間・条件間の別人性は、定義の `separations[]` で別に書く。

| `type` | 意味 |
|---|---|
| `distinct-persons` | `conditions` に挙げた条件を満たすために数える人が、条件をまたいで互いに別の自然人である |
| `not-performer` | `conditions` に挙げた条件を満たすために数える人が、その対象版の**作業者の集合**に入っていない。作業者の集合は、同じ工程（`per` なら同じ単位）の対象版について Host が固定した自然人の集合で、(1) 対象版の内容を作成・変更した人（AI に頼んで作らせた場合は頼んだ人）、(2) 対象の行為を実施した人（試行の実施など）、(3) `completion` を記録した人、の和集合。提出者（3）と実作業者（1・2）のどちらかだけと分ければよいのではなく、全員と分ける |

作業者の集合について：

- Host は、対象版を固定するときに作業者の集合も一緒に固定し、証跡に残す。完了の記録者を別の人に替えても、実作業者は集合に残る。たとえば A が比較資料を作成し、B が完了を記録し、A が `compare.approved` を記録した場合は、A が集合に入るので不成立。
- 作業者の集合を確定できない（作業の記録が欠けている・本人の対応付けができない）ときは、その条件を「独立性未確認」として保留する。満たしたとは扱わない。
- 集合をどの記録から作るか（commit の作者・保存の記録・AI の依頼者・実施の記録など）は Host が決める。OWD は (1)–(3) の意味だけを決める。

`applies`：

- `always`：仕事の性質そのものが分離を要求する。どの方針でも効く。一人では満たせないので、一人の利用ではその条件が保留になる。
- `when-policy`：適用方針が有効にしたときだけ効く。個人の方針では効かせなくてよい。

規則：

- 別人性は自然人で判定する。役割名・アカウント・行動した組織が違うだけでは別人としない。AI とサービスアカウントは人数にも分離にも数えない。本人の対応付けは Host の信頼済み本人性の範囲で行う。
- 同じ人が複数の役割を持つこと（兼務）は、分離が効いていない限り許す。分離が効くときは、条件をまたいで同じ人を 2 回数えない。たとえば A が財務と法務の両方の役割を持ち、A だけが両方を承認し、B が別の条件の人数に加わっただけなら、`investment.independent-reviews` は満たさない。
- 分離の判定は同じ対象版・同じ対象単位（`per` の単位）の証跡だけで行う。 そのため checker は、`distinct-persons` で結ぶ条件が同じ成果物を対象にし、それらを使う工程の `per`（無し、または同じ `item` と `from`）がそろうことを確かめる。
- 自己確認・自己承認は記録できるが、「独立審査済み」とは表示しない。「独立審査済み」は、効いている分離がすべて満たされたときだけ。

受入例 A（個人の全役割兼務）との関係：#34 の新規事業計画は、投資判断の分離を `when-policy` にする（§7）。個人の方針では分離を有効にしないので、一人で全条件を記録して完了できる。`always` は、規制や契約で分離が決まっている定義だけに使う。`always` を書いた定義は一人の利用では該当する条件を満たせないので、その旨を定義の説明文（`separations[].text`）に書く。

### 5.1 工程の仕事の場（`work`、#46）

`not-performer` の作業者の集合の (2)「対象の行為を実施した人」を Host が確定するには、工程の仕事が Host の中で証跡を取れる行為だけで終わるのか、Host の外の行為を含むのかを、定義の意味として分けておく必要がある。`format: 2` の工程に `work` を書ける。

| `work` | 意味 | Host が作業者の集合を確定するのに要るもの |
|---|---|---|
| 書かない（未分類） | 分からない | 確定しない。`not-performer` はいつも「独立性未確認」で保留にする |
| `host` | 仕事は Host の中で証跡を取れる行為（保存・commit・AI への依頼・完了の記録など）だけで終わる | Host の作業の記録だけ。外の行為は無いと扱ってよい |
| `external` | Host の外の行為（試行の実施・現地の作業・外部の道具での作業など）を含む | Host の作業の記録に加え、外の行為を実施した人の記録。その記録が無い・本人に結べないときは「独立性未確認」 |

- 未分類を明示する値は置かない（書かなければ未分類）。`format: 1` には書けない。
- 方針は `classify-work`（§4.1a）で、未分類・`host` の工程を `external` にだけ変えられる。`external` や未分類の工程を、下位の方針が `host` の扱いに弱めることはできない。
- `classify-work` は必須（`mandatory`）にだけ書ける。既定（`defaults`）と置き換え（`overrides[].with`）に書くと問題にし、効かせない。既定にすると、委任された下の層が外す・別の工程の分類に置き換えるだけで `external` を取り消せ、外の行為の実施者の証跡を要らなくできてしまうため。既定の一般の規則（§4.1a）は変えない。
- 上の層の管理者が方針の版を変えて `classify-work` を外すことはできる。それは使う側（Host）の方針の版の変更として、影響の分析・承認・再評価の対象にする（必要な統制が減るなら、統制が減る変更の承認の対象）。
- 分類は定義の digest に入り、`resolvePolicy` の実効の工程（`phases[].work`・由来 `workOrigin`）にも出る。分類を変えれば、定義または実効の方針の digest が変わる。分類の無い工程は `work` の欄を持たない（今までの実効の方針の形は変えない）。
- Host は分類を作業の証跡に固定せず、判定の時に実効の定義・方針から読む。分類を足しただけで、過去の不完全な作業の証跡を確定に変えない。
- 受入例 D2 の正の例（業務改善で、比較資料の作成 `compare` は `host`、試行の実施 `trial` は `external`）は AP-T12 で確かめる。公開している定義の `format: 2` 版を出すのは別の版（§7）で行う。

## 6. 状態・順序・対象版

### 6.1 工程の状態

工程（`per` なら作業単位）ごとに、次を別々の状態として持つ。

1. 作業中
2. 完了：`completion` を記録した（無ければ、Host の通常の完了の操作）。対象版をここで固定する。
3. 検証済み：`verification` がすべて合格
4. 確認済み：`confirmation` がすべて満たされた
5. 承認済み：`approval` がすべて満たされた（分離を含む）
6. 受け入れ済み：その工程の条件がすべて満たされた

完了・検証済み・確認済み・承認済みを、画面でも記録でも別に見せる。受け入れ済みは、その工程の条件（完了・検証・確認・承認のうち、その工程にあるもの）がすべて満たされた時。正式承認が無い工程は、承認者を待たずに受け入れ済みになる。

### 6.2 決裁待ちでも進められる範囲（D4）

推奨：`after` の意味は変えない。`after` は「その工程が受け入れ済み（正式承認を含む）であること」。

- 下流の工程の作業（下書き・準備・Thread・AI の作業）は、上流の状態にかかわらず始めてよい。止めるのは下流の受け入れだけ。これは今の PaoBub と同じ（受け入れの順は `accept.ts` の受け入れの検査で見る）。
- ただし、定義や適用方針が事前の承認を求める**行為**（試行の開始・再開、支出、対外公開など）は、下書き・準備とは別に扱い、その承認が満たされるまで実行しない。業務改善では、承認済みの試行計画（`authorize.approved`）が無い試行の開始・再開を認めない（既存の定義と `docs/business-process-improvement.md` の受入条件どおり）。Host はこれを §4.1 の「対象の操作」の要求として持ち、操作の直前に確かめる。
- `after` でつながっていない工程は、ほかの工程の承認待ちに影響されない。
- 正式承認が要らない工程は、完了と確認で受け入れ済みになるので、承認者がいなくても下流は止まらない。
- 正式承認のある工程の下流（`after` でたどれる工程）は、その承認を待って受け入れる。たとえば新規事業計画は投資の判断 → 事業計画書 → 説明の資料 → 経営の判断 → 学びの一本の流れなので、投資の承認者がいなければ、事業計画書以降の受け入れも待つ（作業は進められる）。計画書は投資判断の結果を書くので、これは意図した動き。止まらないのは、`after` でたどれない工程と、すべての工程の作業。

選ばなかった案：`after` を「完了」だけで満たし、決裁を待つ工程を新しい欄 `afterApproval` で書く。承認前に固定した版に対して下流を受け入れ、差し戻されたら下流を再確認にする。下流を早く受け入れられるが、`after` の意味が `format` によって変わり、差し戻しの後の再確認の扱いが増える。

### 6.3 保留

- 必要な承認者がいない・分離を満たす人数が足りない・適用が不明・Host が方針の新しい要求を解釈できない場合は、その条件（とそれを `after` で待つ受け入れ）だけを保留にする。
- 保留は理由を表示する（どの条件・何が足りないか）。弱い方針へ自動で落とさない。
- ほかの工程の作業と受け入れは止めない（受入例 H）。

### 6.4 固定するものと digest（D7）

確認・承認の証跡は次と一緒に固定する：定義の ID・版・digest、適用した方針の各層の ID・版・digest、実効条件の digest、工程、達成条件、`per` の単位、成果物の正確な版、操作、評価の根拠。

- digest は JSON を RFC 8785（JSON Canonicalization Scheme）で正準化し、SHA-256 を取って `sha256:<小文字 16 進>` で表す。Unicode の正規化はしない（RFC 8785 どおり）。
- OWD は正準化の見本（入力の JSON → 期待する digest）を `conformance/jcs/cases.json` に置き、関数 `canonicalJson`・`digest`（`workflow-definitions/policy`。Web Crypto の SHA-256）を持つ。最初の 2 件は RFC 8785 の本文の例。Host はそれで自分の実装を試す。
- 定義の digest は、配布した定義ファイルの JSON を同じ方法で正準化して取る（空白や欄の順の違いで値が変わらないように）。
- PaoBub の今の `definitionDigest`（`id`・`version` を除いた本文。定義の写しや版の比較に使う）は置き換えない。証跡に固定する digest は、`id`・`version` を含めた定義全体の RFC 8785 の値として別に持つ。

### 6.5 再評価

| 出来事 | 再評価 |
|---|---|
| 成果物の版が変わった | その版の確認・承認を数え直す。前の版の証跡は残すが数えない |
| 方針の版が変わった | 実効条件を解き直す。要求が増えた条件は、足りない分だけ保留。要求が減っても、過去の証跡は書き換えない |
| 役割の割り当て・権限の失効 | 失効した人の確認・承認を、以後は数えない（今の PaoBub の「根拠が切れた」と同じ） |
| Workspace の移管 | 移管先の方針で解き直す。差分を表示し、足りない条件だけ保留 |
| Project の共有・組織の参加 | 新しい参加者の本人性と権限で数える。方針は Project の持ち主の層から解く |
| Subproject 化 | フォルダーの Subproject は親の方針、別リポジトリの Subproject は自分の方針（今の `policyScopeOf` と同じ）。どちらも、所属する Workspace と Organization の必須統制は継承する（分けても受入例 E を回避できない）。分ける前後の差分で保留 |

見えない対象や人の情報は、応答・ログ・通知に漏らさない。

## 7. #33・#34 の人の条件の移行表（D6）

`format: 1` の版（業務改善 1.0.0、新規事業計画 1.0.0 と #14 の 1.1.0）は変えない。下の表は、後続の定義の新版（`format: 2`）で行う移行の案。ID は変えない。`approvers` の役割と人数も、`completion` にする 2 条件（業務改善の `compare.prepared`・`trial.recorded`。`approvers` を `performers` に移す）を除いて変えない。

本文に「承認」とあるが `confirmation` にする条件（`process.approved`・`hypothesis.gate`・`compare.approved` など）は、移行の時に本文も「確かめる」に直す。本文の言葉で確認と正式承認を取り違えないように。

### 7.1 新規事業計画（new-business-planning）

| 条件 | 今の役割 | 新しい `kind` | 理由 |
|---|---|---|---|
| `process.approved` | planning-owner | `confirmation` | 進め方の確認。工程の定義を変えるときの承認は Host の定義変更の手続き（PaoBub #619）で扱う |
| `opportunity.approved` | planning-owner | `confirmation` | 機会の選び方の確認 |
| `hypothesis.gate` | planning-owner | `confirmation` | 探索を続けるかの判断。投資や対外的な約束を伴わず、続けなくても失うものが小さいので、正式承認にしない。方針で `approval` に引き上げられる |
| `market.approved` | research-owner | `confirmation` | 調査の確かさの確認 |
| `business-model.approved` | planning-owner | `confirmation` | 通常の分析 |
| `execution.approved` | execution-owner | `confirmation` | 通常の計画 |
| `business-case.approved` | finance-reviewer | `confirmation` | 財務担当の内容確認。正式な資金判断は `investment.*` |
| `risk.approved` | risk-reviewer | `confirmation` | リスクの抜けの確認 |
| `investment.finance-approved` | finance-reviewer | `approval` | 投資判断 |
| `investment.risk-approved` | risk-reviewer | `approval` | 投資判断 |
| `investment.committee` | finance-reviewer・risk-reviewer、1 人 | 廃止し、`separations` の `investment.independent-reviews`（`distinct-persons`、`when-policy`）に置き換える | 今の条件は「両方の審査がそろった」ことを人が確かめる形で、分離を機械で確かめられない。分離の宣言で同じ意図を機械で表せる |
| `plan-document.approved` | planning-owner | `confirmation` | 社内の資料作成。対外公開は方針で `approval` を求める（操作の要求） |
| `deck.approved` | planning-owner | `confirmation` | 同上 |
| `decision.approved` | executive | `approval` | 経営判断 |
| `learning.approved` | planning-owner | `confirmation` | 学びと直しの案の確認 |

`investment.committee` の廃止は条件を減らす変更なので、新版の変更点に明記し、旧版を使う Project には効かない（明示の移行だけ）。

### 7.2 業務改善（business-process-improvement）

| 条件 | 今の役割 | 新しい `kind` | 理由 |
|---|---|---|---|
| `process.approved` | process-owner | `confirmation` | 進め方の確認 |
| `baseline.approved` | process-owner | `confirmation` | 現状の確認 |
| `compare.prepared` | improvement-lead | `completion`（`performers: improvement-lead`） | 本文が「提出したことを確認する。採否の承認ではない」。担当者の完了そのもの |
| `compare.approved` | process-owner | `confirmation` ＋ `separations`（`not-performer`、`when-policy`） | 本文が「適用方針が独立確認を求める場合は作成者とは別の自然人」 |
| `authorize.approved` | approver | `approval` | 試行の承認（費用上限を伴う） |
| `trial.recorded` | trial-owner | `completion`（`performers: trial-owner`） | 本文が「提出したことを確認する。実施記録の承認ではない」 |
| `trial.approved` | approver | `approval` ＋ `separations`（`not-performer`、`when-policy`） | 実施記録の承認。本文が「適用方針が独立確認を求める場合は実施者とは別の自然人が承認する」 |
| `measure.approved` | measurement-owner | `confirmation` | 計測の確認 |
| `decision.approved` | process-owner | `approval` | 継続・修正・停止の決定 |

移行の後、`completion` を持つ工程（compare・trial）では、同じ工程の `approvers` に担当者の役割を入れない（`approvers` の意味を変えないため）。

## 8. 試験計画

### 8.1 OWD（S1・S2）

| ID | 内容 | 種類 |
|---|---|---|
| AP-T1 | 既存の全定義・全見本・archived の bytes が、今と同じ結果で通る | 回帰 |
| AP-T2 | `format: 1` の定義に `kind`・`performers`・`separations` があれば落ちる | 負例 |
| AP-T3 | `format: 2` で `kind` が無い・`checkedBy` と食い違う条件を落とす | 負例 |
| AP-T4 | `completion` に `approvers`、`verification` に `approvers`・`performers` があれば落ちる | 負例 |
| AP-T5 | `verification` だけの工程、`completion` が 2 つある工程を落とす | 負例 |
| AP-T6 | `completion` と `verification` だけの工程を通す（確認の要らない工程） | 正例 |
| AP-T7 | `separations` の条件が無い・人の条件でない・別の対象を指す・1 つだけの `distinct-persons` を落とす | 負例 |
| AP-T7b | `performers` にだけ出る役割を「使われている」と数える。`kind` の引き上げで `completion`・`verification` を上げる要求を落とす | 正例・負例 |
| AP-T8 | 移行表どおりの新規事業計画と業務改善の `format: 2` 版を通し、EV 事業と法人向けサブスクの見本で検査する（`compare.approved`・`trial.approved` の `not-performer` を含む）。見本の受入の記録で「A が作成・実施、B が完了を記録、A が確認・承認」を `not-performer` 違反として落とす負例を含める | 正例・負例 |
| AP-T9 | 方針の要求の合成の見本：引き上げ・人数・追加・分離の有効化を通し、下げる・消す・役割を外すを落とす | 正例・負例 |
| AP-T10 | digest の正準化の見本（欄の順・空白・数値の表記が違っても同じ値） | 見本 |
| AP-T11 | 生成 validator が `format: 2` を schema と同じに扱う | 回帰 |
| AP-T12 | 工程の仕事の場（§5.1）：`format: 2` だけで `host`・`external` を書ける。方針は `external` へだけ変えられる。受入例 D2 の正の例が通る業務改善の版を通し、分類が digest と実効の工程に入る | 正例・負例 |

### 8.2 Host（PaoBub。S3・S4）

受入例ごとの試験。すべて合成のデータで行う。

| 受入例 | 内容 | 合格の条件 |
|---|---|---|
| A | 個人が新規事業計画の全役割を兼務する | 全条件を本人が記録して完了できる。投資の分離は個人方針で無効。画面は「自己承認」と出し、「独立審査済み」と出さない |
| B | 大企業の担当者が市場・事業モデル・資料作成を行う | 承認の付与を持たない担当者が、役割の割り当てだけで `confirmation` まで進め、受け入れられる。別の承認者を割り当てない。Project に `approval_policies` の行があっても、`confirmation` だけの工程には効かない（H4） |
| C | 同じ Project で通常作業と投資判断・公開を混ぜる | 投資の判断より上流の通常の工程は、承認なしで受け入れ済み。`investment.*`・`decision.approved` と公開の操作が責任者を待つ。投資の判断の下流は、§6.2 のとおり受け入れだけ待ち、作業は進む |
| D | 厳格な方針で財務・法務を別人にする | A が両役割で両方承認 → 不成立。A（財務）＋ B（法務）の同じ版の承認 → 成立。別アカウントの同一人物・AI・別版・失効した承認 → 数えない |
| D2 | 独立確認を求める方針で、作成者・実施者を承認から外す | A が比較資料を作成（または試行を実施）し、B が完了を記録し、A が `compare.approved`・`trial.approved` を記録 → 不成立。記録者を替えても通らない。作業者の集合を確定できない → 「独立性未確認」で保留 |
| D3 | 承認が要る行為の前の準備 | `authorize.approved` の前でも試行の準備・下書きはできる。試行の開始・再開の操作は承認が満たされるまで断る |
| E | Workspace の必須統制を Project 管理者や AI が外そうとする | 保存を断る。AI の道具には方針を変える口が無い。委任範囲の中の既定の変更は通る |
| F | 成果物の版、方針の版、権限失効、Workspace 移管、Project 共有、Subproject 化 | §6.5 の表どおりに数え直し、足りない条件だけ保留。旧証跡は残る |
| G | 既存の定義・Project・承認の記録 | `format: 1` の Project は何も変わらない。明示の移行なしに 1.0.0 から新版に移らない。既存の `approval_policies` の意味は変わらない |
| H | 正式承認の承認者がいない | 投資の承認を保留（理由を表示）。`after` でたどれない工程の作業と受け入れ、すべての工程の作業は進む。下流の受け入れだけが待つ |

### 8.3 今回行った試験

この PR は文書だけ。`npm run check` が通ることだけを確かめる（schema・checker・定義は変えない）。AP-T1–T11 と Host の試験は S1 以降。

## 9. 実装の順と影響範囲

| 段 | 内容 | リポジトリ |
|---|---|---|
| S1 | `format: 2` の schema・checker・生成 validator、AP-T1–T8・T11 | OWD |
| S2 | 方針の要求の語彙と合成の見本、digest の見本（AP-T9・T10） | OWD |
| S3 | PaoBub：`format: 2` の読み込み、Workspace・Project の方針（保存・継承・委任・固定）、実効条件の解決と証跡、状態の分離、分離の判定 | PaoBub（別 Issue。#892 から分ける） |
| S4 | 再評価（§6.5）、移行表どおりの定義の新版、個人と企業の実例での受け入れ | OWD・PaoBub |

影響範囲：

- OWD：`format: 1` の定義・見本・archived は変えない。#14（マインドマップと 1.1.0）とは独立。#14 の 1.1.0 は `format: 1` のまま進められ、この契約の完成を待たない。
- PaoBub：今の `approval_policies`（組織ごとの人数）、`role_assignments`、`approval_records` の形と意味は変えず、新しい方針の層の一部として扱う。`gate_policy` は変えない。PaoBub は今 OWD を 4ada32b に固定しているので、S3 の前に固定を進める。
- OEP：Editor には影響しない（承認と方針は Host の画面）。

PaoBub での主な変更点（S3 の Issue の候補）：

- H1：`format: 2` を解釈できるまでは、PaoBub 自身の読み込みで定義の `format` が 1 でないものを断る（今は OWD の checker 任せなので、OWD の固定を進めると通ってしまう）。OWD の固定を進める前に入れ、Host の試験に足す
- H2：Workspace の方針（必須統制・変更できる既定・委任範囲・例外の権限）と Project の方針（継承・委任内の変更・追加統制）。確かめ役の設定（`role-models.md` §4）の「固定」と同じ考え方を使う
- H3：実効条件の解決器（§4.1）、由来と digest の記録
- H4：受け入れの状態を §6.1 に分け、`confirmation` は役割の割り当てと「直す」の権限で、`approval` は「承認」の権限で行えるようにする。`format: 2` の Project では、今の `approval_policies`（組織ごとの人数）と「承認の付与を持つ人 1 人」の要件は、`kind: approval` の条件と段の受け入れ・出荷にだけ効かせる。`format: 1` の Project では今のまま全部の受け入れに効く。既存の Project を `format: 2` の定義に移すときは、この違いを差分として見せる
- H5：分離の判定（今の二部マッチングを、条件をまたいだ自然人の重なりの禁止に広げる）
- H6：再評価（§6.5）と、方針を変える権限の制御（AI の道具に方針を変える口を作らない）

## 10. 判断（2026-12-02 すべて推奨案で採用）

| ID | 事項 | 選択肢 | 推奨 |
|---|---|---|---|
| D1 | 旧 Host が新しい形式を拒否する仕組み（U1・U6） | A：`format: 2` にする／B：定義に `requires: ["acceptance-kind"]` の能力の並びを持たせる | A。今の OWD の checker が `format` で落とし、Host 側の読み込みでも断る（H1）ので、能力の交渉が要らない |
| D2 | 完了の表し方（U1） | A：`kind` 4 種で、`completion` を明示の条件にする／B：完了は暗黙にし、人の条件の無い工程を許す | A。確認の要らない工程を定義で明示でき、書き忘れと区別できる |
| D3 | 職務分離を定義で書けるか（U4） | A：定義に `always` と `when-policy` の 2 段を持たせ、新規事業計画は `when-policy`／B：分離は方針だけ／C：分離は定義だけ | A。仕事の性質で決まる分離を下限にでき、受入例 A（個人の兼務）も満たせる |
| D4 | 決裁待ちでも進められる範囲（U5） | A：`after` は正式承認を含む受け入れ済みを待つ。作業は止めない／B：`after` は完了だけを待ち、`afterApproval` を足す | A。`after` の意味が変わらず、承認前の版を下流が受け入れる問題が出ない。ただし新規事業計画では、投資の承認者がいないと計画書以降の受け入れも待つ（§6.2） |
| D5 | OWD が方針について持つ範囲（U2・U3） | A：要求の語彙・合成の規則・見本だけ／B：層を持つ汎用の方針の schema と解決器まで／C：何も持たない | A。管理単位を持ち込まずに、Host 間で同じ意味を保てる |
| D6 | #33・#34 の移行表（§7） | A：表どおり／B：個別に直す | A。特に `investment.committee` の廃止と分離への置き換え、`hypothesis.gate` を `confirmation` にする点を確かめてほしい |
| D7 | digest の正準化（U5） | A：RFC 8785 ＋ SHA-256／B：配布したファイルの bytes の SHA-256 | A。欄の順や空白で OWD と Host の値がずれない |

この PR は設計だけ。実装・生成 validator・実行時の保証・受入の完了を主張しない。
