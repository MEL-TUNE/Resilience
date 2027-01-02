# 配信処オトノハ：プログラムの地図

編集するのは `source/` の中だけです。`python3 build.py` で、`source/index.html` を元に、CSS と JS を埋め込んだページを4つ作ります：`index.html`（全部入り）、`obs.html`（配信（OBS）用）、`rec.html`（収録用）、`3d.html`（全部入り＋3D の立ち絵・VRM。0.12.0）。`js/visual/31-vrm.js` は `3d.html` だけに入ります（build.py の `ONLY_3D`）。3d.html は `Haishin/vendor/`（three.js r186・three-vrm 3.6.1、MIT）を importmap で読みます（build.py の `HEAD_3D`）。分けたページで外すファイルと代わりの関数は build.py の `TARGETS` にあります。秋・冬の演出の絵は `autumn-art.json` として隣に置きます。点検は `node --expose-internals tests/checks.cjs` です。

公開するページでは、JS の注釈と字下げを落とします（名前や作りは変えません。0.14.0）。`source/otonoha-sheet.gs`（歌枠管理シート用のコード）はページに埋め込まず、隣に置いて、つなぐ欄を開いたときに読みます。

## 守ること（変えないでください）

- 画像（立ち絵・マスコット・背景・場面の画像・降らせる画像）は、移動・回転・縦横同じ倍率の拡大縮小だけです。左右反転と、縦横の倍率が違う変形は使いません。`tests/checks.cjs` が `.scale(x,y)` の違う倍率・負の倍率を見張っています（図形を描く `p.scale` だけ例外）。drawImage で縮めるときも、幅と高さは同じ倍率で計算してください。
- 映像の向きは `landscape`（1280×720）／`portrait`（720×1280）／`x34`（960×1280）。寸法を決め打ちせず、`W`・`H` から計算してください。
- 保存キーの名前（`kissa` を含むもの）は変えません。

## 画面の並べ方（0.10.0 から）

配信・動画の画面は「操作盤（デッキ）」です。見た目の決まりは `source/css/deck.css`、切り替えは `js/visual/86-deck.js` にまとめてあります。

- `body` の属性で、見せる・隠すを決めます。JS は値を変えるだけで、要素は作りません。
  - `data-app`（live／radio）、`data-view`（stream／video／radio）
  - `data-level`（live＝本番／prep＝準備）
  - `data-deck`（開いているタブ：kikaku／se／bgm／chara／tools／all、準備は plan／songs／aivoice）
- 上に残るもの（`#deckSide`）：映像（`#stagePreview`）と、いつも使う操作の帯（`#deckStrip`）。その下にタブ（`#deckNav`）。
- 帯の中身：動画は「収録開始・停止して保存・マイク・全音停止」、配信は「配信中・準備中・離席中・配信終了・全音停止」。場面のボタン（`.scene-switch`）と番組の行（`.prog-row`）だけは、画面の種類で置き場所を移します（`deckPlace`）。
- このブラウザだけに覚えるもの（localStorage）：`otonoha-sheet-cache`（歌枠管理シートの提供者・ラベルの控え）、`otonoha-sheet-stream`（配信先・収益化の前回の値）、`otonoha-deck`（開いていたタブ）、`otonoha-pv-pin`（映像を上に残すか）、`otonoha-plan-open`（企画の準備で開いていた見出し）。.live には入れません。
- CSS は3枚です。`base.css`（音声側と共通の土台）、`studio.css`（部品ごとの見た目）、`deck.css`（配信・動画の並べ方）。

## 収録した動画の置き場所（IndexedDB の assets）

| キー | 中身 |
| --- | --- |
| `vrec:ID` | 収録中の印。目録を書いたら消す。残っていれば「途中で終わった収録」 |
| `vpart:ID:連番` | 収録中に2秒ごとに書き足す動画のかけら。止めたあとも、そのまま実体として使う |
| `vmeta:ID` | 目録（名前・大きさ・種類・日時） |
| `video:ID` | 1本にまとめた実体（0.9 までの動画と、途中保存できなかったときの動画） |

起動のとき、かけらはあるのに目録がない収録を、動画として取り戻します（`62-videos.js` の `renderStoredVideos`）。

## 読み込む順番

`source/index.html` の `<script src="js/audio/">` と `<script src="js/visual/" data-wrap="iife">` は、フォルダの中の `.js` をファイル名の順につなげます。

- 音声側（`js/audio/`）は、ページ全体で共有する普通のスクリプトです。
- 映像側（`js/visual/`）は、一つの関数（IIFE）の中につながります。ファイルが分かれていても、同じ変数を使えます。
  - `function` で書いたものは、どのファイルからでも使えます。
  - `const`・`let` は、そのファイルが読まれる前に使うとエラーになります。設定の読み込み（`01-sanitize.js` の `sanitize`）のように早く動く処理から使うものは、関数の中に置いてください（例：`41-aspect-memory.js` の `aspectPosClean`）。

## 音声側 `js/audio/`

| ファイル | 中身 |
| --- | --- |
| 00-basics.js | 効果音・BGM の設定（cfg）、初期値、点検、保存（persist）、toast など共通の道具 |
| 01-engine.js | 音を鳴らす（playSound）、音量、BGM |
| 02-mic.js | マイク・メーター・ダッキング |
| 03-programs.js | 番組プリセット |
| 04-monitor.js | モニター音 |
| 05-recording.js | 録音 |
| 06-takes.js | テイク一覧・書き出し |
| 07-container.js | 動画の入れ物（WebM / MP4） |
| 08-video-export.js | サムネイルと動画の書き出し |
| 09-board.js | 音のお品書き（効果音・ボイス・環境音・BGM のボタン） |
| 10-files.js | すべての書き出し・読み込み（.live）の全体 |
| 11-look.js | 名前と着せ替え |
| 12-pages.js | 画面の切り替え |
| 13-minibar.js | スクロール中の小さな録音欄・BGM 欄 |

## 映像側 `js/visual/`

| ファイル | 中身 |
| --- | --- |
| 00-state.js | 設定の初期値（defaults）・読み込み・保存（save／saveNow） |
| 01-sanitize.js | 設定の点検（sanitize） |
| 02-assets.js | 画像の登録（installAsset／removeAsset） |
| 03-values.js | 設定画面と値の結び付け（renderValues）、企画メモ |
| 10-karaoke.js | カラオケ音源の検索 |
| 11-songbook.js | 歌枠ノート：曲リスト（音源 URL）・セトリ・歌唱の記録・概要欄（セトリ＋使用音源。0.10.8）、曲を登録する欄、提供者の名前をそろえる（provCanon） |
| 11g-songdest.js | 歌枠ノート（0.11.9）：提供者の略称（provShort）・配信先ごとの可否（srcAvail・songAvail）・歌詞ページと音源ファイルのボタン（okeExtras）・セトリの音源をまとめて開く・シートの詳しい項目を曲リストへ写す（sheetDetailApply）・カラオケ検索へ提供者を足す（karaMergeProvs）・歌枠ガチャ。rec.html には入れない |
| 12-apps.js | 企画卓のアプリ、アプリと立ち絵のウインドウ、キャラクターだけの表示 |
| 13-plays.js | セリフ帳・ルーレット・サイコロ |
| 14-bridge.js | オトノハ連携（Otonoha Bridge 1） |
| 15-audience.js | AI 観客席 |
| 16-voicerec.js | ボイス録り |
| 17-slot.js | スロット（役柄×セリフ） |
| 18-pon.js | 企画のポン出し |
| 19-sheet.js | 歌枠管理シートとつなぐ（Apps Script のコードは `dev/otonoha-sheet.gs` と同じ内容。版4）、いちばん上の帯（`#sheetBar`）、配信ログへ送る |
| 19s-sheet-edit.js | 歌枠管理シートを編集する（歌枠ノートの「📝 歌枠管理シートの曲を足す・直す」。曲・音源・提供者・ラベル・変更の記録。Apps Script 版3 を使う） |
| 19t-set-sync.js | 今日のセトリを、歌枠管理シートの「今日のセトリ」タブを通して、ほかの端末とそろえる（Apps Script 版7 の set・setw を使う。rec.html には入らない） |
| 25-telop.js | テロップ（効果音のタブ）：打ち込み・決まり文句のボタン・文字のアニメ（帯・中央にどん・散らす・上がる）・一緒に鳴らす効果音（state.telop、drawTelops） |
| 26-deco.js | 漫符（頭の上：汗・きらめき・ハート、表情に付けられる）と、草（ころころ）・ハート（ふわふわ）。初めの絵はここで描き、PNG に差し替えられる |
| 26c-cutin.js | 0.13.19：カットイン（透過動画・動く画像をボタンで一度だけ流す）。drawCutin(now,layer) を 60-frame.js が back・front・top の3か所で呼ぶ |
| 27-songth.js | 歌うときの口パク（オケがマイクに混ざるとき、歌っている間だけ口が開く音量を上げる。0.11.3） |
| 24-topics.js | お題帳（AIに作ってもらったお題の台帳・貼り出し・手元カード） |
| 20-characters.js | 名義とキャラクターのデータ、切り替え（switchChar：切り替えるときに流すカットイン、0.14.0） |
| 21-character-ui.js | キャラクター・名義の編集画面 |
| 22-stage-controls.js | 表示モード・マイク・全画面・配信用ウインドウ |
| 23-kakeai.js | AIキャラ・声の「リオと掛け合い（文字と手渡し）」：人格・口調（state.ai）、依頼文、返答を字幕の行に分ける（kkSplit）、字幕（play.serif）、本番の #kkLive、会話の記録（IndexedDB ai:キャラ:企画）、Claude・ChatGPT の API にそのまま送る（kkCall。キーは localStorage だけ） |
| 28-live.js | 0.13.0：流れるテロップ（drawTicker）、YouTube の数字（YouTube Data API の videos.list。API キーと URL は localStorage の otonoha-yt-v1、区切りは otonoha-yt-level-v1）、大感謝の演出（celebrate・drawCeleb）、映像の下の帯（renderYtStrip、0.14.0）、お品書きと共通の色（livePal・liveBox）。毎フレームは drawLive(now)。四隅の使った高さ liveOcc・帯の高さ liveBand で重ならないようにする。設定は state.live（01-sanitize.js の liveClean） |
| 00f-fonts.js | 画面に出す文字のフォントの一覧と見本（font-samples.png） |
| 29-autumn-art.js | 秋・冬の演出の絵 |
| 29f-fx-layers.js | 0.13.19：降らせるものの前後の割合・顔よけ（state.fxLay、fxZones・fxAvoid） |
| 29g-fx-parts.js | 0.13.21：四季・羽の部品（大きめのもの・小さな光・木の実）の割合・画像・設定の欄、羽の絵（featherSprite） |
| 30-drawing.js | 立ち絵の位置と動き（avatarGeom／avatarPose／drawAvatar）、降らせる演出、背景 |
| 31-vrm.js | 3D の立ち絵（VRM）。3d.html だけ。VRM の読み込み・着替え（IndexedDB の `vrm:ID`）、見えない WebGL の画面に描いて drawAvatar の段で配信画面へ写す、顔の読み取り（MediaPipe Face Landmarker）、表情・衣装のボタン（#vrmBar）、設定（#vrmPanel）。設定は localStorage の `otonoha-vrm-v1`（0.12.1。全体の設定 state とは別。点検は 01-sanitize.js の vrmClean）。3d.html は VRM とマスコットだけ（PNG の部分は data-not="3d" で隠す） |
| 40-motion-prompt.js | 映像の向きの切り替え、動きのボタン、画像生成 AI 用のプロンプト |
| 41-aspect-memory.js | 向きごとの、立ち絵とマスコットの位置・大きさ・傾き、場面の画像の大きさ・位置 |
| 50-scenes.js | 準備中・離席中・配信終了の画面、ミュート、音の出力先 |
| 60-frame.js | 毎フレームの描画の順番、重いときの知らせ |
| 61-capture.js | 動画の収録（収録中のデータを数秒ごとにブラウザ内へ書き足す途中保存） |
| 61v-webcodecs.js | 動画の収録（0.11.14）：1コマずつ WebCodecs で圧縮して WebM にまとめる VcRecorder（MediaRecorder と同じ形で使う）。Android では自動でこちら。EBML を自分で書く。止めたときの長さは vcPatchDur で書き出すときに書き込む。obs.html には入れない |
| 61w-mp4.js | 動画の収録（0.11.17）：X にそのまま載せられる MP4（H.264・AAC）で録る Mp4Recorder（VcRecorder を継承、収録中は細切れの MP4 で途中保存）と、書き出すときに目次を先頭へ並べ直す mp4Faststart。obs.html には入れない |
| 62-videos.js | 収録した動画の一覧と保存、途中で終わった収録の取り戻し |
| 63-studio-files.js | .live の映像側（立ち絵・背景・アプリの HTML など）の受け渡し |
| 64-syslink.js | システムだけ（sys.html だけに入る）：背景の緑・青・透過、マスコットを出すか、OBS へ透過で送る（OBS の WebSocket で取り次ぎ、WebRTC で sysview.html へ） |
| 70-effects-perf.js | 季節の演出・画像のプリセット、なめらかさ・軽量モード、プレビュー |
| 80-expressions.js | 表情差分 |
| 81-mascots.js | マスコット |
| 82-scene-images.js | 場面の画像 |
| 83-tuning-drag.js | その場で調整、プレビュー上のドラッグ |
| 84-app-mode.js | 配信・録画／ラジオの切り替え |
| 85-backgrounds.js | 背景画像（名義×向き） |
| 86-deck.js | 操作盤（本番／準備の切り替え、タブ、映像を上に残す、企画の準備の見出しの開け閉め、番組の行と場面のボタンの置き場所、歌枠ノートと設定を1枚ずつ見せるタブ） |
| 90-startup.js | 起動処理 |

## 毎フレームの描画の順番（60-frame.js）

背景 → 演出（奥） → マスコット → 立ち絵（アプリ表示が開いているときは、同じ動きで透過のレイヤーにも描く） → 場面の画像 → 演出（手前） → 字幕・セリフ・セトリ（配信中）／場面の文字 → AI 観客席のコメント → 配信用ウインドウへ写す → プレビュー → アプリ表示へ写す

## 保存のしかた

- 映像側の設定は `state`。localStorage の1つのキー（`haishin-visual-studio-v1`）に、全体を JSON で書きます（IndexedDB ではありません。0.10.5 で記述を直しました）。`save()` はまとめて書き、`saveNow()` はすぐ書きます。歌枠ノートの記録（`singLog` など）もここに入ります。
- 名義（`profiles[]`）ごと：キャラクター、場面、背景の種類、場面の文字の書体、背景画像（`bgs[向き]`・`bgSel[向き]`）、マスコットの持ち主。
- キャラクター（`chars[id]`）ごと：画像、口パク・動き、位置と大きさ（いまの向きの値と、向きごとの控え `pos[向き]`）。
- マスコット（`mascots[]`）ごと：画像、動き、位置・大きさ・傾き（いまの向きの値と、向きごとの控え `pos[向き]`）。控えの `t` は、その向きで大きさを自分で直したか（1）、直していないか（0）。`t` のない控えは 0.10.4 までのもの（0.10.5、`41-aspect-memory.js`）。場面の画像の控え `scenes[k].pos[向き]` も同じ。キャラクターごとの控え `pc[キャラクターid]`（`pos` と同じ形、0.11.2、`81-mascots.js` の mscCharStash／mscCharApply）。
- 画像・アプリの HTML・動画は IndexedDB の assets に別に置きます（`visual-studio:…`、`app:…`、`video:…`）。
