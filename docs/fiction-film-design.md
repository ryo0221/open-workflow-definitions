# fiction-film@0.1.0 の設計（#44）

**状態：設計の提案（改訂 1：Ryo のレビュー 2026-12-05 を反映）。定義のファイル（`definitions/fiction-film.json`）はまだ作らない。** 親は [tokiwa-ecosystem #15](https://github.com/ryo0221/tokiwa-ecosystem/issues/15)（経路B）。3リポジトリの共通契約（安定ID・時間・固定版参照・素材・出力・実行の不変条件）は tokiwa-ecosystem 判断記録 0003（提案、[`3811a4f` の版](https://github.com/ryo0221/tokiwa-ecosystem/blob/3811a4f/docs/decisions/0003-film-production-contract.md)）にあり、この文書は OWD が持つ部分（工程・成果物・項目の ID・達成条件・per）だけを扱う。0003 が改訂されたら、その commit に対してこの文書を照合し直す。

確認した版：OWD main `a0ec3911`、PaoBub dev `19b1ca67`（2026-12-05）。継承元は [fiction-manga@1.7.0](fiction-manga.md)、per の前例は [software-refactoring@1.2.0](software-refactoring.md)。

## 1. 目的と、既存定義との関係

短編映画（初回は 10 秒・30 秒・2〜3 分）を、脚本から応募まで工程に分けて進める定義。fiction-manga から人物・舞台・画作り・脚本・引用・連続性・人による表現の判断を受け継ぎ、映画に固有の時間・演技・音・編集を足す。

- fiction-manga・fiction-novel は上書きしない。fiction-film は新しい id。
- [making-of-video（PR #9）](https://github.com/ryo0221/open-workflow-definitions/pull/9) は制作メーキングの別目的の試案のまま。本編とメーキングは別 Project で、メーキングは公開を許された本編の版だけを引用する。
- 定義には個別の作品・サービス・ファイルパスを書かない。
- 持ち込まないのは**漫画に固有の項目の ID**（page・panel・balloon など）だけ。人物の模型・レイヤーといった下の構造は、OEP の Editor の中でそのまま使える。

## 2. 形

- **format 1 ＋ per**（0003 の Q8）。PaoBub は format 2 をまだ断る（#907・#910）。format 2 にするのは Host が対応した後の別の版。
- 日付の timeline は工程の予定にだけ使い、映像のフレームの軸にしない。映像の時刻は成果物の中の native JSON（OEP の有理数の秒）で持つ。
- `strictCites: true` にする（規則に無い引用の組を、checker・Host・Editor の候補の口で断る）。

## 3. 工程

| 工程 ID | 名前 | after | per | 正本の成果物 |
| --- | --- | --- | --- | --- |
| process | 進め方 | — | — | process-map（工程・確かめる人・省く工程・AI に頼む範囲・出口＝応募先の規定） |
| concept | 企画 | process | — | concept-doc |
| art-direction | 画作り | concept | — | art-guide（AR の決まり・色・画面比・見本） |
| character | 人物 | concept | — | character-sheet・character-art（3D/2D の人物は OEP Character/Animation） |
| stage | 舞台 | concept | — | stage-notes・stage-art（必要なら stage-model） |
| plot | 筋 | character, stage | — | story-ledger（筋・出来事・伏線・シーン） |
| script | 脚本 | plot, art-direction | — | script-doc（シーン SC と台詞 DL） |
| storyboard | 絵コンテ | script | — | **shot-list**（ST の ID・順番・目標の尺の唯一の正本。per の上流）、storyboard（ST ごとの画角・カメラ・動き・pose。ST を引用し、ID・順・尺を持たない） |
| animatic | 仮編集 | storyboard | — | animatic（静止画・仮の台詞・仮の音を並べた時間の固定版） |
| shot-design | ショット設計 | animatic | shot（from: shot-list） | shot-design（レイアウト・pose の鍵・カメラ・使う素材の指定） |
| shot-production | ショット制作 | shot-design | shot（from: shot-list） | take-media（TK の native と render）、take-record（TK の一覧・採否・省略の記録） |
| picture-lock | 画の確定 | shot-production | — | edit（映像の CL の並び・字幕・タイトル。**版・全体の尺・ST の順を固定した候補**） |
| music | 音楽 | picture-lock | — | music-native（OEP Audio の native）、music-stems、music-cues（MU） |
| sound | 音響 | picture-lock | — | sound-native、sound-stems、sound-cues（SE：効果音・台詞の収録・整音） |
| mix | 仕上げ | picture-lock, music, sound | — | final-edit（picture-lock の版＋音の配置 AC＋mix） |
| screening | 試写 | mix | — | screening-record（RV の指摘と、時刻・版のアンカー） |
| delivery | 応募・納品 | screening | — | delivery-record（EX：出力の recipe・実 bytes の hash・応募規定との照合・公開の判断） |
| learning | 学び | delivery | — | learning-record |

**一つの欄の所有者は一つ**：ST の ID・順・目標の尺は shot-list、画の内容は storyboard、実際の尺は picture-lock の edit。storyboard や edit が ST の ID・順を書き換えない。

並行になる所：character・stage・art-direction は concept の後に並行。shot-design と shot-production は **ショットごと**（per）に並行。music・sound は animatic の固定版で**試作を先に始めてよい**（`after` は受入の順）が、受入は picture-lock の固定版に対して行う。

### 編集と音の順（循環を作らない）

```
shot-production（全単位）→ picture-lock（候補を固定）→ music / sound（その版に対して受入）→ mix → screening → delivery
```

1. picture-lock の edit は、版・全体の尺・ST の順を固定した候補。仮の音は animatic のものを使ってよい。
2. music・sound は picture-lock の固定版を引用して受け入れる。animatic の上の試作は、picture-lock の版に合わせて確かめ直してから受け入れる。
3. mix は picture-lock の版と、その版に対して受け入れた MU・SE の版を組む。
4. screening で画の変更が要るときは、picture-lock を差し戻して新しい版を作る。新しい版を引用していない MU・SE は要確認になり、確かめ直して受け入れ直す。mix も受け入れ直す。
5. delivery は、mix が引用する MU・SE の版が、mix の引用する picture-lock の版に対して受入済みのときだけ受け入れる。

### per とつながり（W3）

- shot-design と shot-production は同じ `per: {item: "shot", from: "shot-list"}`。PaoBub は同じ per の上流の単位が取り込み済みのとき下流の単位に着手させる（`packages/framework/src/work-units.ts` の `perUpstream`）。
- per の無い工程（picture-lock）は、per の工程の**全単位の受入と工程の pin** を待つ（PaoBub の今の振る舞い）。だから「理由を書けば省ける」だけでは picture-lock に進めない。ショットを使わないときは次のどちらかにする：
  - **削る**：shot-list の新しい版から ST を外す。単位の計画が更新され、その ST の単位は退役する。受入済みの単位の記録・依存・引用は消さずに残す。削った ST の ID は再利用しない。
  - **省略を完了とする**：その ST の shot-production の単位で、take-record に「省略」と理由を書き、人が確かめて受け入れる。単位は「省略として受入済み」になる。
- 「全単位が受入済み」（工程の完了）と、「edit が使う TK の集合」（採用の集合）は別。edit は受入済みの TK から採用するものを版で指定する。
- ST を足すときも shot-list の新しい版で行う。新しい単位は上流の単位から順に進める。
- Host の退役した単位の扱い（PaoBub #826 など）は、下の実 Host の fixture で確かめる。確かめるまで「削る」の受入は NOT RUN。

## 4. 項目（W2）

fiction-manga の意味を変えずに使う：theme TH、art-rule AR、character CH、location LO、plot-thread PT、event EV、foreshadowing FS、scene SC、dialogue DL、review RV、learning LE。

足す項目（ID の一意の範囲は Project 全体。0003 の C1 と同じ）：

| 項目 id | 名前 | idForm | 正本の成果物 | 備考 |
| --- | --- | --- | --- | --- |
| shot | ショット | `ST-{nnn}` | shot-list | work（per の欄）：needs＝依存、scope＝範囲、reads＝頼る道筋、shared＝共有の素材。順番と ID を分ける |
| take | テイク | `TK-{nnn}-{nn}` | take-record | ST の番号の中で採番（並行の単位で衝突しない）。採否は明示、未採用も残す |
| music-cue | 音楽の cue | `MU-{nn}` | music-cues | |
| sound-cue | 効果音の cue | `SE-{nnn}` | sound-cues | |
| clip | 映像の clip | `CL-{nnn}` | edit | 映像だけ。1つの ST が複数の CL に分かれてよい |
| audio-clip | 音の配置 | `AC-{nnn}` | final-edit | 音楽・効果音・台詞の音を edit の上に置く |
| caption | 字幕 | `CP-{nnn}` | edit | 台詞を引く字幕 |
| title-card | タイトル・クレジット | `TC-{nn}` | edit | ショットにも台詞にも属さない文字の画面 |
| export | 書き出し | `EX-{nn}` | delivery-record | recipe と実 bytes の組 |

**素材（AS）は定義の項目にしない**。checker は項目の種類ごとに正本の成果物を一つだけ許す（`src/check.mjs`・`scripts/fixture.mjs`）が、素材はどの工程でも生まれ、PaoBub ではショットごとの manifest ファイルに置く（0003 の C4、PaoBub の設計 §4.2）。そこで AS は Host の manifest の記録とし、成果物からは固定版の参照（0003 の C3）で引く。AS の ID の形・一意の範囲は 0003 の C1 に従い、照合は Host が行う。

## 5. 達成条件の方針（W4）

各工程に「人の確認」を必ず置き（fiction-manga と同じ）、AI の構造の検査と人の表現の判断を別の条件にする。主な条件：

- **引用と網羅**：脚本の SC・DL が shot-list の ST に網羅される。省いた台詞・シーンには理由がある（理由の無い省略は不合格）。
- **連続性とタイミング**：人物・衣装・小道具・画面の向き・時刻の連続、台詞と口の動き、音と画のずれ。AI は候補を出し、人が判断する。
- **画作りと音の方針**：art-guide の AR と音の方針への適合は人の判断。
- **素材**：AS ごとに由来・利用条件・AI の関与・採否。生成の失敗・未採用を採用済みにしない。
- **応募と公開**：応募規定（尺・形式・字幕・AI 利用の申告・公開制限）との照合、公開の判断は人。応募前に公開しない。
- **定義の検査は代用にならない**：checker の合格を、映像の完成・権利の確認の代わりにしない。実ファイルの検査・認可・版の固定・時刻の変換は Host/Editor の責任。

rules の案（`cites`、`strictCites: true`）：

| from | to | min | 意味 |
| --- | --- | --- | --- |
| shot | scene | 1 | ショットはシーンを引く |
| shot | dialogue | 0 | 字幕の無い台詞は、それを話すショットが引いて覆う |
| take | shot | 1 | テイクは自分のショットを引く |
| clip | shot | 1 | 映像の clip はショットを引く |
| clip | take | 1 | 映像の clip は TK を引く（採用済みかは Host が照合） |
| audio-clip | music-cue, sound-cue | 1 | 音の配置は MU か SE を引く（素材をそのまま置くときも SE か MU の cue を立てる） |
| caption | dialogue | 1 | 字幕は台詞を引く |
| music-cue, sound-cue | scene | 0 | 引けるが引かなくてよい（シーンをまたぐ cue がある） |
| export | clip, audio-clip, caption, title-card | 0 | 要素は引けるが、出力の正本は final-edit 全体の版への参照（Host が照合） |

covered の案：scene は shot が覆う（`exempt`：理由を書けば除ける）、dialogue は shot か caption が覆う（`exempt`）。

**成果物どうしの引用**（item の引用ではなく、固定版の参照。0003 の C3。Host と OEP が照合する）：TK → take-media の native・render と AS。MU・SE → Audio の native・stem・AS。TC → フォント・画像の AS。CL → 採用した TK の固定版。mix → picture-lock の版と MU・SE の版。EX → final-edit の版全体。

## 6. fixture と負例（W5）

**正しい例**：

| fixture | 内容 |
| --- | --- |
| 10 秒 2 ショット | SC 1・ST 2・TK 各 1〜2・MU 1・SE 1・CL 2・AC 2・EX 1 |
| 30 秒 4〜6 ショット | ST 5・未採用 TK あり・設定変更・TK の差し替え・音楽の差し替え・差し戻し |
| 音だけの区間 | 画は黒（title-card）で、AC が SE だけを引く |
| タイトルとクレジット | TC だけで ST を引かない画面 |
| 複数 ST にまたがる cue | MU 1 つが 3 つの ST の上にかかる（scene を引かない） |
| 字幕 | CP が DL を引く |

**負例**は、どこで断るかで分ける。checker の結果と Host の受入は別に記録する。

| 負例 | 断る所 |
| --- | --- |
| 参照の欠落（引用先の ID が無い）、ID の重複、idForm 違反 | checker |
| 規則に無い組の引用（caption → take、audio-clip → shot、clip → music-cue） | checker（strictCites） |
| 台詞の漏れ、理由の無い省略 | checker（covered） |
| clip が未採用の TK を引く | Host（採否は成果物の状態） |
| per の単位の依存の逆転（上流の単位の受入前に下流を受入） | Host（work units） |
| picture-lock の新しい版の後、確かめ直していない MU・SE を引く mix・delivery の受入 | Host |
| 省略の記録が無い ST を除いた picture-lock の受入 | Host |
| ST の削除・追加・差し戻しの後、受入済みの単位・依存・引用が消える | Host（実 Host の fixture） |
| 時刻の範囲・hash・素材の権限の誤り | OEP・Host（0003 の C2〜C4） |

既存の定義の回帰（`npm run check`）。

## 7. 開発単位

| 単位 | 内容 | 変更範囲 | 依存 | 受入 |
| --- | --- | --- | --- | --- |
| W1 | `definitions/fiction-film.json`・`docs/fiction-film.md`・README・CHANGELOG | 新しいファイルと一覧の行 | 0003 の採用（commit で指定）、この設計 | `npm run check` |
| W2 | 項目と ID | 同上 | W1 | ID の意味が fiction-manga と同じ |
| W3 | per・after・削る/省略・編集と音の順 | 同上 | W1 | checker の per 規則、PaoBub の `workPlanOf` で単位が作れる |
| W4 | 達成条件・rules・covered | 同上 | W2 | すべての工程に人の確認、AI と人の条件の分離 |
| W5a | fixture と checker の負例 | `fixtures/`・`test/` | W4 | checker の負例が全部断られる |
| W5b | 実 Host の fixture（削る・省略・差し戻し・picture-lock の作り直し） | PaoBub の試験（PaoBub 側の単位） | W5a、PaoBub H1b | Host の負例が全部断られ、受入済みの記録が残る |
| W6 | OEP・PaoBub との照合、実制作の後の改善 | 次の版 | PaoBub H4 | 実制作の学びを反映（定義の版を上げる） |

W1〜W4 は一つの PR でよい（定義のファイルが一つのため）。W5a は別の PR にしてもよい。

## 8. 判断（2026-12-05、Ryo：F1〜F6 は本文の推奨内容で採用）

採用の根拠：PR #45 の再レビュー確定、Ryo のコメント「設計判断へのレビュー推奨：F1〜F6 は本文の推奨内容を支持」と、同日の指示「選択肢はコメント案で進めて」。共通契約は 0003（採用、Q2 は B）。Q2 は WebM/Opus の出力全体の下限で、作品の中の短い音の clip を禁止しない。設計の採用と W1〜W5 の実装・検証（W5a の checker、W5b の実 Host）は別。以下は判断の候補と推奨の記録として残す。


- **F1：shot-list の置き場所**。推奨：storyboard 工程の別の成果物として、ST の ID・順・目標の尺の唯一の正本にする（storyboard は ST を引用する射影）。代案：animatic の成果物にする（尺が決まってから単位を作る）。
- **F2：shot-design と shot-production を分けるか**。推奨：分ける（レイアウトと pose の承認を、重い制作の前に人が単位ごとにできる）。代案：shot だけにまとめる（短い作品では手間が少ない）。
- **F3：編集と音の順**。推奨：picture-lock → music/sound → mix（上の「編集と音の順」）。音の試作は animatic で先に始めてよい。代案：音を editing と並行に受け入れ、editing の変更で要確認にする（受入どうしが循環する）。
- **F4：ショットを使わないとき**。推奨：恒久に外すなら shot-list の新しい版で削る、作ったが使わないなら省略の記録を人が受け入れる、の2通り。代案：削るだけにする（作業の記録が単位として残らない）。
- **F6：素材（AS）の置き場所**。推奨：定義の項目にせず Host の manifest の記録にする（上の4章）。代案：一つの成果物（素材の台帳）を正本にして各工程から引く（並行のショットが同じファイルを書き、単位の範囲が重なる）。
- **F5：編集の上の要素の種類**。推奨：CL（映像）・AC（音）・CP（字幕）・TC（タイトル）に分ける（`cites` の規則が種類ごとに書ける）。代案：CL 一つにし、min 0 にして種類ごとの照合を Host に任せる（checker で断れる負例が減る）。

## 改訂の記録

- 改訂 1（2026-12-05）：Ryo のレビュー（PR #45）を反映。CL を映像に限り AC・CP・TC を足した。per の無い工程が全単位を待つことに合わせて、削る/省略の2通りと「受入済みの全単位」と「採用の集合」の分離を書いた。編集と音を picture-lock → music/sound → mix にして循環をなくした。正本の成果物を分け、各欄の所有者を一つにした。負例を checker と Host に分けた。0003 を commit で参照。
- 改訂 1 の追記（Codex の指摘）：AS を定義の項目から外し Host の manifest の記録に（正本の成果物は種類ごとに一つ）、shot → dialogue（min 0）を足して字幕の無い台詞を覆えるようにした。
