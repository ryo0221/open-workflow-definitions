# open-workflow-definitions

任意の分野のワークフローを、工程・成果物・項目の種類・達成条件と、それらの関係として定義するためのリポジトリです。

## 置いてあるもの

| 場所 | 中身 |
|---|---|
| `definitions/<id>.json` | 定義の本体。定義ごとに 1 ファイル |
| `schema/definition.schema.json` | 定義の形（JSON Schema） |
| `scripts/check.mjs` | 形と参照の検査。引数が無いときは作品の見本も検査する |
| `fixtures/<定義の id>/*.json` | 作品の見本。定義の引用と網羅の規則を当てはめて確かめる（[説明](docs/fixtures.md)） |
| `src/check.mjs` | 共通の定義検査関数 |
| `test/*.test.mjs` | 検査の契約試験 |
| `CHANGELOG.md` | 版ごとの変更の記録 |
| `THIRD_PARTY_NOTICES.md` | 第三者コードの表示 |

## 利用方法

製品・開発・業務の目標から問題を発見し、対策の効果と副作用を確かめる [continuous-improvement@0.1.0](docs/continuous-improvement.md) を収録しています。

新規事業の企画には `definitions/new-business-planning.json` の **`new-business-planning@1.1.0`** を収録しています。機会、仮説、収支、投資判断、説明資料と経営判断の進め方は [利用ガイド](docs/new-business-planning.md) を参照してください。

個々のワークフローは、共通のデータ形式で `definitions/<id>.json` に定義します。
現在は、ソフトウェア開発向けの定義例として `definitions/software-product.json` の **`software-product@1.12.0`** を収録しています。成果物と受入範囲の照合・既存製品の重要な変更・構成の簡素さ・上流の判断と実装版の対応は [利用ガイド](docs/software-product.md) を参照してください。
利用する定義ファイルと `schema/definition.schema.json` を任意のAIに渡すか、独自ツールからJSONとして読み込んで利用できます。

既存ソフトウェアの責務・依存・古いコードや試験を見直すための独立した定義として、`definitions/software-refactoring.json` の **`software-refactoring@2.2.0`** を収録しています。現状調査・構造上の原因・維持／変更する契約・目標構造と保証の所在・変更単位と実施順・実装・検証・受入の進め方は [利用ガイド](docs/software-refactoring.md) を参照してください。通常の小さなコード整理は software-product の実装工程の中で行えます。

小説の制作向けには `definitions/fiction-novel.json` の **`fiction-novel@1.3.0`** を収録しています。工程・項目と、利用側が受け持つことは [利用ガイド](docs/fiction-novel.md) を参照してください。

漫画の制作向けには `definitions/fiction-manga.json` の **`fiction-manga@1.7.0`** を収録しています。画作りガイド（レイヤーの決まり）・地図・ネームと、利用側が受け持つことは [利用ガイド](docs/fiction-manga.md) を参照してください。

ロゴ・シンボル・アプリアイコンなどの視覚表現の制作向けには `definitions/visual-identity.json` の **`visual-identity@1.1.0`** を収録しています。探索・ラフ・候補比較・採用・マスター・用途別展開の進め方は [利用ガイド](docs/visual-identity.md) を参照してください。

腕時計や自動車のように機構と外装を持つ組立製品の開発向けには `definitions/product-design-engineering.json` の **`product-design-engineering@1.1.0`** を収録しています。企画から設計・試作検証・調達・生産準備・量産までの工程、3Dモデルと図面の扱い、見本は [利用ガイド](docs/product-design-engineering.md) を参照してください。

建物・塔・橋などの施工計画向けには `definitions/construction-planning.json` の **`construction-planning@1.1.0`** を収録しています。施工単位・工法・工程表・揚重と搬入の計画を、日付ごとの模型で模擬して確かめ、承認して説明する進め方は [利用ガイド](docs/construction-planning.md) を参照してください。

工場の生産ラインの計画向けには `definitions/production-system-planning.json` の **`production-system-planning@1.1.0`** を収録しています。作業・設備・バッファ・搬送・作業者・配置を時刻で動くモデルにして流し、案を比べて採り、承認して説明する進め方は [利用ガイド](docs/production-system-planning.md) を参照してください。

自動車の外観デザイン向けには `definitions/vehicle-styling.json` の **`vehicle-styling@1.1.0`** を収録しています。性格と規則・硬い点のパッケージ・空気の筋書きから先に決め、3面の線図と比率で形を固めてから面・細部・色と材料・最終の絵と動画へ進める進め方は [利用ガイド](docs/vehicle-styling.md) を参照してください。

アニメのメカデザインと玩具化向けには `definitions/mecha-design.json` の **`mecha-design@1.1.0`** を収録しています。言葉で決めた企画（コンセプト・特徴・新しさ・要求）と合体の構想から、シルエットと比率・2次元の線図（三面図）と変形図・それを下敷きにした3Dモデルで成り立ちを確かめ、設定画・玩具化の検討・色彩・見せ場へ進め、制作と玩具の複数の組織の承認で受け入れる進め方は [利用ガイド](docs/mecha-design.md) を参照してください。

起きた・起こり得る故障の原因解析と対策向けには `definitions/failure-analysis.json` の **`failure-analysis@1.2.0`** を収録しています。要因分析（特性要因図）・FMEA・FTA の項目を別の意味と ID のまま引用でつなぎ、対策と確認まで進める進め方は [利用ガイド](docs/failure-analysis.md) を参照してください。

既存業務の計測・改善案の比較・試行の承認・実施・実績確認には、`definitions/business-process-improvement.json` の **`business-process-improvement@1.0.0`** を収録しています。[利用ガイド](docs/business-process-improvement.md)を参照してください。

ひとつの題材を編集する新しい Editor を、Editor のテンプレートから作って Host に取り込むまでには `definitions/editor-development.json` の **`editor-development@1.5.0`** を収録しています。目的と範囲・データ形式・操作・画面を決めてから実装・試験の対応・package の取り込みへ進める進め方は [利用ガイド](docs/editor-development.md) を参照してください。画面のある製品全体を作るときは software-product を使います。

株式会社設立・事業開始向けには `definitions/japan-company-establishment.json` の **`japan-company-establishment@1.2.0`** を収録しています。適用範囲と利用上の区別は [利用ガイド](docs/japan-company-establishment.md) を参照してください。

## 定義の書き方の原則

- **今の規範だけを書く。** 変更の経緯・理由・由来・過去の版は定義に書かず、`CHANGELOG.md` に書く。
- **道具に依らない。** 製品・サービス・道具の名前、ファイル名やパスを書かない。役割の言葉で書く。
- **関係は明示の欄で書く。** 工程の順・成果物・達成条件のつながりは、ID の参照で書く。文章から関係を読み取らせない。
- **版は Git で管理する。** 版ごとにファイルを分けない。定義の `version` は、変更のたびに上げてタグを付ける。

## 定義の形

```
定義
├─ phases        工程。順（after）・目的・作る成果物・達成条件・アイコン（icon。任意）
├─ sections      工程のまとまり。既定の分け方で、使う側が変えてよい。アイコン（icon。任意）
├─ deliverables  成果物。形（文書・表・図・画面・コードなど）と、見出しの並び（outline）、見せ方（view。任意。図・カンバン・タイムライン・カレンダー・表・フォーム・マトリクス・マインドマップ）
├─ items         ID を持つ項目の種類と、ID の形
├─ rules         引用の規則（cites）と網羅の規則（covered）
├─ roles         役割。人の条件を確かめる立場（任意。人の名前は書かない）
├─ acceptance    達成条件。誰が確かめるか（人・AI）、機械で確かめる規則、人の条件を確かめる役割と人数（approvers。任意）
└─ gates         既定のゲート（任意）。工程の作業のあとに流す検査のコマンドと、流す工程
```

形の詳細は `schema/definition.schema.json` を見てください。

### 人の条件を確かめる役割（roles・approvers）

人の条件（`checkedBy: "人"`）には、確かめる役割と人数を `approvers` で書ける（任意）。役割は定義の `roles` に置き、人の名前は書かない。どの人がどの役割を持つかは、定義を使う側（Project）が決める。

```json
{
  "roles": [{ "id": "g1-board", "name": "G1 企画会議の構成員" }],
  "acceptance": [
    { "id": "market.review2", "text": "G1 企画会議：ここまでで続けるか決める", "checkedBy": "人", "target": "market-sizing",
      "approvers": { "roles": ["g1-board"], "count": 2 } }
  ]
}
```

- `roles` のどれかを持つ、違う人の確かめが `count` 人分（既定 1）あれば、その条件を満たす。
- `approvers` の無い人の条件は、承認できる人なら誰が確かめてもよい。どちらの場合も、使う側は条件ごとに誰が確かめたかを残す。
- 1 人だけに決めたいときは、その人だけが持つ役割を作る。

### 既定のゲート（gates）

`gates` は、作業のあとに道具が流す検査（型の検査・試験・ビルドなど）の既定です。コマンドが通ることを求める達成条件は、読んで判断せず、流した結果で確かめるためのものです。

- `name` は結果に出る名前、`run` は作業の場所で流すコマンド、`limitSeconds` は制限時間（秒）。
- `phases` は流す工程。無ければどの工程の作業のあとにも流す。コードの無い工程で流しても落ちるだけのゲートは、流す工程を書く。
- `when` は流す時点。`work`（作業の回だけ：作業のあと、確かめの前）、`integration`（作業の成果を取り込む直前の版だけ）、`both`（両方）。書かなければ `both`。
  - 重い全体の検査を取り込みの版で 1 回だけ流す（`integration`）、作業中の下書きにだけ要る検査を流す（`work`）、などに使う。
  - `integration` のゲートは、作業の回では「取り込み時に検査予定」であり、通ったことにはしない。取り込みの版で通らなければ取り込まない。
  - 取り込みの段を持たない利用側は、`integration` も作業の時点で流す（流さずに済ませない）。時点を変えることは、ゲートの実行の契約の変更として扱う（利用側の確かめの対象）。
- 次の欄は任意で、書かなければ今までどおり（終了値だけで判断）。どれも流し方と判断の契約なので、変えることはゲートの実行の契約の変更として扱います。読まない道具は読み飛ばしてよい。
  - `heavy`：重い検査。同じ機械で同時に 1 本だけ流す（順番だけで、結果の意味は変えない）。
  - `results`：検査ごとの結果のファイル（`format` は `vitest-json` か `checks-json`、`path` は作業の場所の root からの道筋）。読めない・形が違う・欠けた結果は通ったことにしない。行は引用の根拠にできる。`checks-json` では `unmeasured`（`check`・`reason`・`needs`・任意の `until`）で行を 1 つずつ名指しすると、その行に限り `unmeasured`（測れなかった）のままでもゲートを止めずに確かめ役へ進める。合格の意味ではない（その行は「満たす」の根拠にならず、`until` の工程の受け入れでは `pass` が要る）。`fail`・`error`・名指しした行の欠落は今どおり落ちる。書かなければ全行 `pass` で通る。
  - `select`：流す試験の選択を作るコマンド。`compare: "baseline"`：落ちたとき基準版でも同じ選択を流し、新しい回帰と既存の失敗を分ける（`results` と `select` がそろうときだけ効く）。`existing`：既存の失敗の扱い（`decide` は判断する人の明示の受け入れで進める、`block` は受け入れさせない）。`allowSkip: true`：選んだ試験の skip を失敗にしない。
  - `environment`：試験の環境（`history` は `"full"` か深さ、`tags`、`source`、`prepare`、`check`、`mark: "required"`）。満たされなければ本体を流さず環境の不備として止める。
  - `shareBaseline: "across-targets"`：基準版の回を対象の違う回と分け合う。`base: "pass"`：終了値だけのゲートが基準版でも通ることを求める。
- コマンドは、その定義が前提にする作り方（テンプレートなど）の検査の呼び方です。道具は Project を始めるときに利用側の設定へ写し、利用側は自分のリポジトリに合わせて変えてよい。定義を使う道具がゲートを流さない場合は読み飛ばしてよい。

### 成果物の見せ方（view）

成果物の `view` は、その成果物の項目をどう見せるかを決める（任意）。図（`as: "graph"`）・カンバン（`as: "kanban"`）・タイムライン（`as: "timeline"`）・カレンダー（`as: "calendar"`）・表（`as: "table"`）・フォーム（`as: "form"`）・マトリクス（`as: "matrix"`）・マインドマップ（`as: "mindmap"`）を 1 つ書くか、配列で幾つでも書く（`as` ごとに 1 つまで）。道具は見せ方ごとに見え方を出し（利用側のエディタでタブ表示するなど）、最初の見せ方で開く。

図は、成果物の JSON の、項目の種類ごとの配列を、点（`nodes`）・線（`edges`）・枠（`sections`）のどれで描くかを、項目の種類の ID で書く。1 つの種類は、どれか 1 つにだけ置く。

- 項目の欄 `in` は、入る枠の ID。枠の中に枠を入れることもできる（ページの中のコマなど）。
- 線の項目は、`from`・`to` に点の ID を持つ。
- `at`（点の場所 `[x, y]`）・`frame`（枠の場所と大きさ `[x, y, 幅, 高さ]`）は、入っている枠の左上から測る。どれも無ければ道具が並べる。
- `colorBy` は点と枠の色を分ける欄、`edgeColorBy` は線の色を分ける欄。値ごとに色を変える。`colors`・`edgeColors` で値の色（`#rrggbb`）を決められ、決めない値は道具が選ぶ。

例（人物の相関図：陣営が枠、人物が点、関係が線で、関係の種類ごとに線の色を変える）：

```json
"view": { "as": "graph", "sections": ["group"], "nodes": ["person"], "edges": ["relation"],
          "colorBy": "in", "edgeColorBy": "type", "edgeColors": { "家族": "#e11d48", "対立": "#0f172a" } }
```

例（漫画のネーム：ページとコマが枠で、コマ割りを frame で書き、コマの中の人物の配置を点にして、登場人物ごとに色を変える）：

```json
"view": { "as": "graph", "sections": ["page", "panel"], "nodes": ["figure"], "colorBy": "who" }
```

カンバン・タイムライン・カレンダー・表・フォームは、1 つの項目の種類（`items`）を表として読み、その見え方を変える。値は表と同じ欄に書き戻す。

- カンバン：欄 `groupBy` の値ごとの列にカードを並べる。カードを別の列に動かすと、その欄の値が変わる。`columns` で列の並び（値）を、`card` でカードに出す欄を決められる。
- タイムライン：欄 `start` から欄 `end` までを帯にして、日付（`YYYY-MM-DD`）の軸に並べる。`groupBy` で帯の行を分け、`scale`（`day`・`week`・`month`）で目盛りを決められる。
- カレンダー：欄 `date` の日に、月の暦で並べる。`end` があれば `date` から `end` までの日に置く。期限のように日付が 1 つの項目に向く。
- 表：表で開くときの、欄の並び（`columns`）・並べ替え（`sort`。`{ "by": 欄, "desc": true }` の配列で、前のものほど先に効く）・行をまとめる欄（`groupBy`）・隠す欄（`hide`）を決める。
- フォーム：1 件ずつの入力の画面で開く。`fields` で欄の並びを決められる。欄の多い台帳に向く。

使う欄（状態・担当・日付など）は、その見出しの `describe` に書いて、成果物を書く人や作業役に伝える。

例（制作の進行：作業を状態ごとのカンバンと、担当ごとのタイムラインで見る）：

```json
"view": [
  { "as": "kanban", "items": "task", "groupBy": "status", "columns": ["未着手", "作業中", "確認待ち", "完了"], "card": ["name", "who", "due"] },
  { "as": "timeline", "items": "task", "start": "start", "end": "due", "groupBy": "who", "scale": "week" }
]
```

例（台帳：状態でまとめて期限が近い順の表、期限のカレンダー、1 件ずつのフォームで見る）：

```json
"view": [
  { "as": "table", "items": "premise", "groupBy": "状態", "sort": [{ "by": "確定期限" }], "hide": ["情報区分"] },
  { "as": "calendar", "items": "premise", "date": "確定期限" },
  { "as": "form", "items": "premise", "fields": ["内容", "状態", "担当", "確定期限", "次の行動"] }
]
```

マトリクスは、行の項目の種類（`rows`。この成果物の項目）と列の項目の種類（`columns`。定義のどの項目でもよい）を並べ、引用の表にある組のます目に印を付ける。ます目を切り替えると、引用の表の組が増える・減る。行と列の種類のあいだには、どちら向きかの引用の規則（`cites`）が要る。網羅の規則があれば、印の無い行・列が抜けとして見える。

例（試験の対応表：試験を行、受入条件を列にする）：

```json
"view": { "as": "matrix", "rows": "test", "columns": "criterion" }
```

マインドマップは、1 つの項目の種類（`items`）を、欄 `parent` に書いた親の項目の ID でつないだ木にして、中心から枝で広げる。中心は成果物そのもので、親の無い項目が中心のすぐ外の枝になる。`layout`（`radial`・`right`・`tree`）で広げ方を、`colorBy`・`colors` で枝の色を決められる。

- **点の識別は項目の ID。** 枝を別の親へ動かすと欄 `parent` の値だけが変わり、ID と他の欄は変わらない。枝を足すと新しい ID の項目が増え、消した ID は使い回さない。子のある枝を消すときは、子を別の親に付け替える。
- **親子の正本は欄 `parent` だけ。** 親は同じ種類の実在する項目の ID そのもの（版を付けない）で、自分や子孫は親にできない。欄が無ければ根の枝。
- **場所は見え方だけ。** 枝の場所・兄弟の並び・広げ方は、工程の順や依存、項目の関係を表さない。
- **親子は引用ではない。** 親子は引用の規則・網羅の規則に数えない。親の枝を引用にもしたいときは、引用は引用として別に書く。親の欄に `id`・`name`・`version`・`cites` や `colorBy` の欄は使えない。
- **同じ項目を幾つもの見せ方で編集する。** 表・フォームとマインドマップを同じ項目の種類に置けば、どれで書いても同じ項目の同じ欄に書き戻す。

例（要る仕事の洗い出し：親の枝でつなぎ、枝を足した役割ごとに色を変え、表でも見る）：

```json
"view": [
  { "as": "mindmap", "items": "need", "parent": "parent", "layout": "radial", "colorBy": "by" },
  { "as": "table", "items": "need", "columns": ["name", "parent", "kind", "by"] }
]
```

## 項目と引用

成果物の中の一つ一つ（ストーリー・受入条件・画面・遷移など）は、ID を持つ項目になる。見出しの `item` が、その見出しの下の一つ一つをどの種類の項目にするかを決める。

定義を使う道具は、次のことを守る。

- **ID は変えず、使い回さない。** 項目を消しても、その ID は別の項目に付けない。
- **引用は文章の外で、ID の組として持つ。** 引用（どの項目がどの項目をもとにしているか）は、成果物の文章やコードの中に書かず、項目の ID の組として持つ。持つ場所は次のどちらか。文章の中の言及から引用を読み取らない。
  - 成果物の外の引用の表（項目の ID の組を並べた表）。
  - 引用する側の項目の、構造化された参照の欄（表の行の欄や図の要素の属性に、引用先の項目の ID を並べたもの）。道具がその欄を引用として宣言し、利用側はそこから組を読む。
  - どちらでも、一つの引用の正本は一か所だけに置き、もう片方へ写さない。表は表としても図としても見せられる。
- **引用の組ごとに意味は一つ。** 引用は「from が to をもとにしている」の組だけを持ち、どの規則に当たるかを持たない。同じ (from, to) の組を二つの `cites` 規則で許さない（`check` が落とす）。
- **規則に無い組を止めるかは定義が宣言する。** `strictCites: true` の定義では、引用は `cites` 規則が許す種類の組だけで、規則に無い組の引用を使う側は違反として出し、受け入れを止める。書かない定義では、規則に無い組の扱いは使う側に任せる（既存の案件の引用を急に止めない）。作品の見本の検査は、どちらの定義でも規則に無い組を落とす。
- **影響は引用だけで決める。** 上流の項目が変わったら、その項目を引用している下流の項目を、引用をたどって全部出す。同じ版の組み合わせなら、いつも同じ結果になる。
- **項目の変化は中身で比べる。** 版の前後で中身が変わった項目だけを「変わった」とする。
- **網羅の規則で除くときは理由を書く。** `exempt` のある規則だけ、理由を書いた項目を除ける。

## 検査

```sh
npm ci
npm run check
```

PR提出前・マージ前の必須検査は `npm run check` です。生成済み検査器とschemaの一致、正式定義、契約試験を順に検査し、どれかが失敗すれば停止します。`node scripts/check.mjs` は定義のみの検査で、この必須検査の代わりにはなりません。

ID の重なり、存在しない参照、工程の順の循環、成果物や達成条件の無い工程、まとまりに入っていないか順に合わない工程を見つけます。

### 過去の固定版

既存の案件や契約が参照する版は `archive/` から取得できます。取得したファイルのバイト列を SHA-256 で照合してください。

| 定義 | ファイル | SHA-256 |
|---|---|---|
| japan-company-establishment@1.0.0（12工程・13成果物） | [定義](archive/bf5dfa49/definitions/japan-company-establishment.json) | `bf5dfa49b83547b6d3277e78f621be7cdf4e084e97072d0e76cb80bbc63995f8` |
| fiction-novel@1.1.0 | [定義](archive/bedb11dd/definitions/fiction-novel.json) | `bedb11ddc03df78174e42bd0a19804db590b48778a116208a3ab21425ac9d80e` |
| fiction-manga@1.0.0 | [定義](archive/f5d6c93b/definitions/fiction-manga.json) | `f5d6c93bdd22ac327ede713d69613f66a3ad30e1e4c2c4d9d48aeda06ea956ba` |
| new-business-planning@1.0.0 | [定義](archive/b6296667/definitions/new-business-planning.json) | `b629666744f9b0f46a654eb5711a7097d192dbe3dca06c9c55e86b0d9bc85821` |
| software-refactoring@1.2.0 | [定義](archive/ecef1244/definitions/software-refactoring.json) | `ecef12444b9afdad2114d8a1bf796e416f2d78dc3dfa4ec319a98ec5e859f721` |
| software-refactoring@2.0.0 | [定義](archive/74f8f217/definitions/software-refactoring.json) | `74f8f217e692a926b3caeaea137db3dcaa4e317a1e0befc07c558bbff806722e` |
| software-product@1.8.0 | [定義](archive/8a06b67d/definitions/software-product.json) | `8a06b67d1a033aadaf699a5b7effbb708463976858c080e35783731f44a5a4fc` |
| software-product@1.9.0 | [定義](archive/134d8ecf/definitions/software-product.json) | `134d8ecf10e3d96211f26ac15121de1badc19641ce60b9ba0d26579e6e5ec80b` |
| software-refactoring@2.1.0 | [定義](archive/6dfe99f3/definitions/software-refactoring.json) | `6dfe99f38c8a27e53ce272071502fff99090d91f50c5f32c356123dce7ebaa8f` |
| software-product@1.10.0 | [定義](archive/c3ff22eb/definitions/software-product.json) | `c3ff22eb31c9f0e164ba6120aface6c51d87c0623fd442db893d8f543a10f4f9` |
| software-product@1.11.0 | [定義](archive/bbfdf9bf/definitions/software-product.json) | `bbfdf9bfe4e87c1212ac499d3c26ce8f1aad1e237a8119fb29e8f09e9678e7a3` |

設立定義の現行版は16工程・19成果物で、旧版と同じ `1.0.0` を宣言しています。既存案件は固定したハッシュで版を選びます。

## 共通の定義検査

`check(definition)` を `workflow-definitions` からimportすると、schemaに基づく形式検査と参照・工程等の意味検査を同じ経路で実行できます。入力はunknown、戻り値は問題文の配列（問題がなければ空）です。入力を書き換えず、import時にファイル列挙・標準出力・process.exitを行いません。Nodeとブラウザーから同じ検査を使えます。

```js
import { check } from 'workflow-definitions';
const problems = check(definition);
```

CLIの `npm run check` もこの関数を呼びます。schemaの生成検査器は配布物に含め、利用側に別のschema実装や実行時コード生成を要求しません。schema変更時は `npm run schema:build`、生成物の一致確認は `npm run schema:check`、契約試験は `npm test` を実行してください。生成検査器のビルドにのみ開発依存を使用します。

この検査は道具に依らない宣言を検証します。8種のviewは定義として認め、実際の表示・編集・保存・AI提案の可否はHostが別に検査します。Editorの指定、出力形式の選択、実ファイル・列・版との対応、作品ごとのAI方針値を定義へ追加しません。`editor` / `exports` 等の未知の宣言欄は拒否します。

## 公開版の範囲と注意

本リポジトリはワークフローの**定義、JSON Schema、基本検査器、契約試験、作品の見本**を公開しています。作業を自動実行するエンジン、案件の承認管理、実際の成果物の品質保証、変更影響の自動評価を含みません。Schemaと定義の検査に通ることは、案件の成果物が受け入れ可能であることを意味しません。

利用時は定義の `id` / `version` と、取得したリポジトリの完全なcommit SHAまたは配布物のチェックサムを保存し、版を固定してください。 `package.json` の `private: true` はnpmレジストリへの誤公開を防ぐためで、GitHubからの利用とMITライセンスは両立します。

[SYNC_SOURCE.md](SYNC_SOURCE.md) に公開スナップショットの固定元と公開対象を記録しています。非公開開発リポジトリ内の実装計画や内部運用情報は公開していません。

## 関連

- [Open Editor Platform](https://open-editor-platform-site.ryo-tsutsui.workers.dev/)（紹介ページ）：文書・図・データ・地図・スライドなどの成果物を作る Editor の基盤です。

## ライセンス

定義・JSON Schema・検査スクリプト・文書は [MIT License](LICENSE) で提供します。生成済み検査器に含まれる第三者コードは [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) を確認してください。
