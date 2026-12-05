# fiction-film@0.1.0 の設計（#44）

**状態：設計の提案。定義のファイル（`definitions/fiction-film.json`）はまだ作らない。** 親は [tokiwa-ecosystem #15](https://github.com/ryo0221/tokiwa-ecosystem/issues/15)（経路B）。3リポジトリの共通契約（安定ID・時間・固定版参照・素材・出力）は [tokiwa-ecosystem 判断記録 0003](https://github.com/ryo0221/tokiwa-ecosystem/blob/claude/project-thread-pqd525/docs/decisions/0003-film-production-contract.md)（提案）にあり、この文書は OWD が持つ部分（工程・成果物・項目の ID・達成条件・per）だけを扱う。

確認した版：OWD main `a0ec3911`（2026-12-05）。継承元は [fiction-manga@1.7.0](fiction-manga.md)、per の前例は [software-refactoring@1.2.0](software-refactoring.md)。

## 1. 目的と、既存定義との関係

短編映画（初回は 10 秒・30 秒・2〜3 分）を、脚本から応募まで工程に分けて進める定義。fiction-manga から人物・舞台・画作り・脚本・引用・連続性・人による表現の判断を受け継ぎ、映画に固有の時間・演技・音・編集を足す。

- fiction-manga・fiction-novel は上書きしない。fiction-film は新しい id。
- [making-of-video（PR #9）](https://github.com/ryo0221/open-workflow-definitions/pull/9) は制作メーキングの別目的の試案のまま。本編とメーキングは別 Project で、メーキングは公開を許された本編の版だけを引用する。
- 定義には個別の作品・サービス・ファイルパスを書かない。

## 2. 形

- **format 1 ＋ per**（0003 の Q8）。PaoBub は format 2 をまだ断る（#907・#910）。format 2 にするのは Host が対応した後の別の版。
- 日付の timeline は工程の予定にだけ使い、映像のフレームの軸にしない。映像の時刻は成果物の中の native JSON（OEP の有理数の秒）で持つ。

## 3. 工程

| 工程 ID | 名前 | after | per | 主な成果物 |
| --- | --- | --- | --- | --- |
| process | 進め方 | — | — | process-map（工程・確かめる人・省く工程・AI に頼む範囲・出口＝応募先の規定） |
| concept | 企画 | process | — | concept-doc |
| art-direction | 画作り | concept | — | art-guide（AR の決まり・色・画面比・見本） |
| character | 人物 | concept | — | character-sheet・character-art（3D/2D の人物は OEP Character/Animation） |
| stage | 舞台 | concept | — | stage-notes・stage-art（必要なら stage-model） |
| plot | 筋 | character, stage | — | story-ledger（筋・出来事・伏線・シーン） |
| script | 脚本 | plot, art-direction | — | script-doc（シーン SC と台詞 DL） |
| storyboard | 絵コンテ | script | — | storyboard（ST ごとの画角・カメラ・動き・開始/終了の pose・尺・脚本への参照）、**shot-list**（ST の一覧と順番、per の上流） |
| animatic | 仮編集 | storyboard | — | animatic（静止画・仮の台詞・仮の音楽を並べた時間の固定版） |
| shot-design | ショット設計 | animatic | shot（from: shot-list） | shot-design（ショットごとのレイアウト・pose の鍵・カメラ・使う素材の指定） |
| shot-production | ショット制作 | shot-design | shot（from: shot-list） | shot-take（TK の一覧と採用、採用した TK の固定版） |
| music | 音楽 | animatic | — | music-cues（MU：時間範囲・意図・素材・利用条件） |
| sound | 音響 | animatic | — | sound-cues（SE：効果音・台詞の収録・整音） |
| editing | 編集 | shot-production, music, sound | — | edit（CL の並び＝本編のタイムラインの固定版）、mix |
| screening | 試写 | editing | — | screening-record（RV の指摘と、時刻・版のアンカー） |
| delivery | 応募・納品 | screening | — | delivery-record（EX：出力の recipe・実 bytes の hash・応募規定との照合・公開の判断） |
| learning | 学び | delivery | — | learning-record |

並行になる所：character・stage・art-direction は concept の後に並行。shot-design と shot-production は **ショットごと**（per）に並行。music・sound は animatic の固定版を入力にして、ショットの制作と並行。

### per とつながり（W3）

- shot-design と shot-production は同じ `per: {item: "shot", from: "shot-list"}`。PaoBub は同じ per の上流の単位が取り込み済みのとき下流の単位に着手させる（`packages/framework/src/work-units.ts` の `perUpstream`）。
- `after` は受け入れの順。先に試作してよいが、上流の受入前の試作を受入済みにしない。
- editing は shot-production の全単位のうち、本編に要る ST の採用 TK の固定版を集めて作る（集約）。要らない ST は理由を書いて省く。
- music・sound は animatic の固定版を入力にする。editing で尺や順が変わったら、引用している MU・SE に要確認が付き、確かめ直す（下の rules と acceptance）。
- shot-list の ST の追加・削除・並べ替えは storyboard の新しい固定版で行う。ID は並べ替えで変えない。

## 4. 項目（W2）

fiction-manga の意味を変えずに使う：theme TH、art-rule AR、character CH、location LO、plot-thread PT、event EV、foreshadowing FS、scene SC、dialogue DL、review RV、learning LE。

足す項目：

| 項目 id | 名前 | idForm | work（per の欄名） | 備考 |
| --- | --- | --- | --- | --- |
| shot | ショット | `ST-{nnn}` | needs＝依存、scope＝範囲、reads＝頼る道筋、shared＝共有の素材 | 順番と ID を分ける |
| take | テイク | `TK-{nnn}` | — | ショットの1回の制作結果。採否は明示、未採用も残す |
| asset | 素材 | `AS-{nnn}` | — | 原本の bytes（映像・音・画像・フォント）。由来・利用条件・AI の関与 |
| music-cue | 音楽の cue | `MU-{nn}` | — | |
| sound-cue | 効果音の cue | `SE-{nnn}` | — | |
| clip | 編集の clip | `CL-{nnn}` | — | タイムライン上の配置。1つの ST が複数の CL に分かれてよい |
| export | 書き出し | `EX-{nn}` | — | recipe と実 bytes の組 |

漫画だけの項目（page・panel・figure・balloon・layer など）は持ち込まない。

## 5. 達成条件の方針（W4）

各工程に「人の確認」を必ず置き（fiction-manga と同じ）、AI の構造の検査と人の表現の判断を別の条件にする。主な条件：

- **引用と網羅**：脚本の SC・DL が storyboard の ST に網羅される。省いた台詞・シーンには理由がある（理由の無い省略は不合格）。ST は SC を引用する。CL は ST と採用 TK を引用する。MU・SE は時間範囲と animatic または edit の固定版を引用する。
- **連続性とタイミング**：人物・衣装・小道具・画面の向き・時刻の連続、台詞と口の動き、音と画のずれ。AI は候補を出し、人が判断する。
- **画作りと音の方針**：art-guide の AR と音の方針への適合は人の判断。
- **素材**：AS ごとに由来・利用条件・AI の関与・採否。生成の失敗・未採用を採用済みにしない。
- **応募と公開**：応募規定（尺・形式・字幕・AI 利用の申告・公開制限）との照合、公開の判断は人。応募前に公開しない。
- **定義の検査は代用にならない**：checker の合格を、映像の完成・権利の確認の代わりにしない。実ファイルの検査・認可・版の固定・時刻の変換は Host/Editor の責任。

rules（`cites`）の案：shot → scene（min 1）、clip → shot（min 1）、clip → take（min 1）、music-cue・sound-cue → scene（min 1）、take → shot（min 1）、export → clip（min 1）。

## 6. fixture と負例（W5）

| fixture | 内容 |
| --- | --- |
| 10 秒 2 ショット | SC 1・ST 2・TK 各 1〜2・MU 1・SE 1・CL 2・EX 1 |
| 30 秒 4〜6 ショット | ST 5・未採用 TK あり・設定変更・TK の差し替え・音楽の差し替え・差し戻し |

負例：参照の欠落、ID の重複、未採用 TK を CL が引用、台詞の漏れ、理由の無い省略、per の単位の依存の逆転（上流の単位の受入前に下流を受入）。既存の定義の回帰（`npm run check`）。

## 7. 開発単位

| 単位 | 内容 | 変更範囲 | 依存 | 受入 |
| --- | --- | --- | --- | --- |
| W1 | `definitions/fiction-film.json`・`docs/fiction-film.md`・README・CHANGELOG | 新しいファイルと一覧の行 | 0003 の採用、この設計 | `npm run check` |
| W2 | 項目と ID | 同上 | W1 | ID の意味が fiction-manga と同じ |
| W3 | per・after・集約 | 同上 | W1 | checker の per 規則、PaoBub の `workPlanOf` で単位が作れる |
| W4 | 達成条件・rules | 同上 | W2 | すべての工程に人の確認、AI と人の条件の分離 |
| W5 | fixture と負例 | `fixtures/`・`test/` | W4 | 負例が全部断られる |
| W6 | OEP・PaoBub との照合、実制作の後の改善 | 次の版 | PaoBub H4 | 実制作の学びを反映（定義の版を上げる） |

W1〜W4 は一つの PR でよい（定義のファイルが一つのため）。W5 は別の PR にしてもよい。

## 8. 判断してほしい点

- **F1：shot-list の置き場所**。推奨：storyboard の成果物にする（animatic で尺が変わっても ST の集合は storyboard で固定する）。代案：animatic の成果物にする（尺が決まってから単位を作る）。
- **F2：shot-design と shot-production を分けるか**。推奨：分ける（レイアウトと pose の承認を、重い制作の前に人が単位ごとにできる）。代案：shot だけにまとめる（短い作品では手間が少ない）。
- **F3：音楽・音響の入力**。推奨：animatic の固定版を入力にし、editing の固定版が変わったら要確認（再確認）。代案：editing の後に音を付ける（並行にならない）。
