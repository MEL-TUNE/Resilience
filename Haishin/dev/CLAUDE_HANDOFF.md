# Claudeへの引き継ぎ

以下を添付パッケージと一緒に渡してください。

---

配信処オトノハの開発を継続してください。まずREVIEW.mdを読み、修正済みと未対応の事項を区別してください。

使う完成ファイルはindex.html、編集元はsource/index.html・source/css/・source/js/です。編集元を変更した後、`python build.py` でindex.htmlを再生成します。生成後のindex.htmlだけを編集すると次のビルドで変更が消えるため、編集元を正としてください。

2026年10月30日の整理で、ミュート維持、録音開始の多重実行防止、空の名義・重複参照からのキャラクター補完、動きの設定値の引継ぎ、キャラクター保存上限、収録中の映像設定読み込み防止、読み込み前の置換確認、動画開始停止の競合、パック素材キー重複検証を修正しています。これらを元に戻さないでください。

元の三つのスクリプト境界と実行順序は維持しています。ES Modulesへの全面移行はしていません。共有されているcfg・ctx・db・音声バス・録音状態などの依存を把握してから分割してください。

既存のlocalStorageキー・IndexedDB名・素材キーは維持してください（名前に kissa を含むものも、端末内のデータを読むために残しています）。.kissa と旧形式の読み込み互換は、0.7.0でユーザーの判断により廃止しました（下の追記を参照）。ユーザーが使っている立ち絵や画像を、確認なく別画像に差し替えないでください。

設定ファイルは .live だけです。録音済みテイクと収録済み動画は .live に含まれません。

検証コマンドは `node --expose-internals tests/checks.cjs` です。Node.js 24の同梱Acornを使用しており、Node内部モジュールのパスが異なる環境では調整が必要です。回帰検証は関数の単体検証であって、実マイクやOBS連携の合格を意味しません。

最優先で追加してほしい確認は、Chrome/Edgeでの起動、既存設定の復元、ミュートしたままの録音終了、開始連打、立ち絵切替、収録中の読み込み拒否、短い動画の実再生、配信用出力の実機試験です。長尺動画はまだ停止までメモリに保持します。逐次保存は新しい設計として実装・検証してください。

歌枠管理シートは参照・レビューのみで、変更していません。曲・音源の不変ID、曲と音源の一致確認、未入力時の要確認、明示的な可否判定、IRIAM/17LIVEの別管理は改善案です。実施済みと誤認しないでください。ユーザーが望む曲名／歌手での選択操作は維持し、不変IDを採用する場合も通常画面には隠せます。

提供者の規約原文、元の登録表記を「重複している」という理由だけで削らないでください。端末内データの移行処理（映像設定の fmt 1→2、legacyVideos）は、ユーザーの端末のデータを読むためのもので、バックアップファイルの互換とは別に扱っています。不要なUIは、使用実態を確認して折りたたむことから検討してください。

修正を進める際は、変更したこと・理由・実施した検証・未検証の範囲を日本語で説明してください。

---

## 2026-10-30 追記（STUDIO 0.4.9）

- ユーザーの判断で、旧アプリ形式（.kinniku／KNKRPACK・kinniku-soundboard JSON）の読み込みを廃止しました。
- 設定ファイルは2種類です。
  - `.live`（先頭 `OTNHLIVE`、format `otonoha-live-pack`）：.kissa と同じ中身に、映像側の state（`studio`）と画像（kind `studio`）を加えた全部入り。
  - `.kissa`（先頭 `MTKSPACK`）：効果音・BGMのみ。純喫茶オトノハと共通なので形式を変えないこと。
  - 以前のスタジオ設定 .json は読み込みのみ対応（書き出しは .live に統一）。
- 季節の演出は名義・キャラクターから切り離しました（profileSnap に effect を持たない）。
- 降らせる画像は「画像のプリセット」（state.fxPresets、effect 値 `p:<id>`）。画像は `fxp-<id>-<0..5>`。旧 'image' はプリセット `img`（画像キーは従来の particle〜particle5）として引き継ぎます。

## 2026-10-30 追記（STUDIO 0.5.0）

- 画面上部で「配信・録画（PNGTuber）」と「ラジオ（音声のみ）」を切り替えます（body[data-app]、localStorage `<名前空間>otonoha_app`）。設定画面は「配信・録画」「ラジオ」「共通」の3区分。
- 上部の小さな録音欄（#miniBar）は、音声録音中または映像収録中だけ表示します。
- 追加：マスコット（state.mascots、画像 `msc-<id>`、話者 state.speaker）、表情差分（キャラクターの exprs、画像スロット `x<id>`／口開き `y<id>`）、画面の切り替え「配信終了」（scenes.end）と各画面の画像（`scene-<standby|away|end>`）、切り替え時のBGMの持ち上げ（state.sceneBoost dB、`window.__sceneBgmBoost`）。
- 削除：「音の操作卓」、ステージ上の見出し。

## 2026-10-30 追記（STUDIO 0.5.1：整理）

- ソースの構成を変えました。`source/js/audio/`（音声側・14ファイル）と `source/js/visual/`（映像側・14ファイル）に機能ごとに分け、`build.py` がファイル名順につなげて1ファイルにします。映像側は `data-wrap="iife"` で一つの関数に包まれ、変数を共有します（ファイルの順番が実行順です）。
- 画面の配置は index.html にそのまま書いてあります（実行時に要素を移動する処理はなくなりました）。
- 「収録スタジオ」は「ステージ」に統合しました（動画の収録はステージから行えます）。
- 使われていない CSS の規則（存在しない要素を指すもの）を削除し、1規則1行に整えました。`type+'-pad'` のように実行時に組み立てるクラス名があるので、クラス名の検索だけで削除の判断をしないこと。
- 検証：`node --expose-internals tests/checks.cjs`（フォルダを読むように変更済み）。

---

## 2026-11-06 追記（STUDIO 0.7.0）

- ユーザーの判断（配信処オトノハへ完全移行）で、.kissa の読み込み・書き出し、0.4.9以前のスタジオ設定 .json の読み込み、旧形式の設定値の変換（季節演出の snow／image、絵文字だけの効果音形式、単独の bgm、seVolume／bgmVolume、旧カテゴリ・旧タブ名、番組画像の prog-ID 形式、0.6.5の名義タブ移し替え）を除去しました。
- 残しているもの：localStorage キーと IndexedDB 名、素材キー、映像設定の保存形式の版（fmt 2）と、0.6.8の動画一覧（legacyVideos）の移行。
- 設定の保存は、映像側 save()・音側 persist() とも約0.4秒（最長2秒）でまとめて書きます。確定操作は saveNow()／persistNow()。ページを閉じる・裏に回るときに書き出します。
- 歌唱の記録は5,000件で切り捨てません。時刻を直した記録は、記録したときの経過秒を off0 に残します。

---

## 2026-11-06 追記（STUDIO 0.7.4）

- 画像の左右反転は、ユーザーの指示で禁止です（立ち絵・マスコットの絵師さんの多くが反転を禁じているため）。マスコットの「画像を左右反転する」「走り回るときの向き」は撤去しました。立ち絵・マスコット・登録画像を反転して描く機能を追加しないでください。
- （0.7.5）画像を歪ませること（縦横で違う倍率、つぶす・伸ばす・裏返す）も、ユーザーの指示で禁止です。立ち絵・マスコット・降らせる画像・季節の演出・登録したすべての画像は、位置・回転・縦横同じ倍率の拡大縮小だけで描きます。tests/checks.cjs の「Images are never mirrored or stretched」が、canvas の scale(x,y) で x≠y や負の値を使う箇所を検出します（例外は、効果音動画用の花びら・葉っぱの形を描く p.scale だけで、これは画像ではなく図形の形づくりです）。

---

## 2026-11-07 追記（STUDIO 0.9.0）

- オトノハ連携（Otonoha Bridge 1）は js/visual/14-bridge.js。決まりは dev/otonoha-bridge-1.md。命令を足すときは version を変えずに type を足し、意味の変わる変更をするときは otonoha:2 として並行して受け付けてください（既存のアプリを壊さないため）。
- AI観客席は js/visual/15-audience.js。依頼文と検証は AI観客席 0.8（exe内の lib/personality.js）の規則に合わせています。つなぎ先を足すときは、audPrompt() の文をそのまま送り、返答を audParse() に通す形にしてください。
- ボイス録りは js/visual/16-voicerec.js。録音は IndexedDB の vr:ID に WAV で保存します。

---

## 2026-11-07 追記（STUDIO 0.9.1）

- スロット（役柄×セリフ）は js/visual/17-slot.js。役柄はセリフ帳のシチュエーションそのもので、別の保存場所は持ちません（設定は state.slot）。筋肉室スロット単体版（kinniku-slot-* の保存キー）とはデータを共有せず、やり取りは version 3 のJSONです。
- 取り込みは slotPlan()（見積もり・変更しない）→ slotApply() の順。重複の判定は 13-plays.js の serifNorm()（NFKC・空白除去・小文字）です。セリフ帳を変える操作の前には serifKeep() で取り消し用の控えを取ってください。
- 単体版のキー操作（Space・A・B）は入れていません。オトノハは効果音ボタンに利用者が1文字のキーを割り当てられるため、ぶつかるからです。

---

## 2026-11-08 追記（STUDIO 0.9.2）

- 企画のポン出しは js/visual/18-pon.js（設定は state.pon：hide と app）。ボタンは構成が変わったときだけ作り直し、点灯は0.4秒ごとに印だけ変えます。
- 1列表示（幅1099px以下）では、.studio-workspace の最初の div を display:contents にして、ステージ→音のお品書き→企画卓・歌枠ノート・AIキャラ の順に order で並べています（css/studio.css の末尾）。
- 曲リストの曲は srcs（u:URL, n:音源名, by:提供者, k:キー, kind:種類, f:音源ファイルの保存場所）、sk（シートの「選択用」表記）、w（作品名）、useSrc（最後に▶で開いた音源）を持ちます。歌唱の記録は src（音源名かURL）を持ちます。URLは okeNorm() で整え、http(s) 以外は受け付けません。
- 歌枠管理シートとの連携は js/visual/19-sheet.js。Apps Script のコードは dev/otonoha-sheet.gs で、19-sheet.js の SHEET_GAS に同じ内容を埋め込んでいます（変えるときは両方）。つなぎ先は localStorage の otonoha-sheet-link に置き、state には入れません。シートの列は見出しの始まりの文字で探します。

---

## 2026-11-08 追記（STUDIO 0.9.3）

- 背景画像は js/visual/85-backgrounds.js。名義（profiles[].bgs[aspect] と bgSel[aspect]）に、{id, name, x, y, z} を持ちます。画像は IDB の visual-studio:bgi-<id> で、使うときに読み込みます（bgImage）。.live の書き出しでは、読み込んでいない背景画像も __otonohaStudio.extra（bgAllBlobs）で渡します。
- 映像の向きは landscape / portrait / x34（960×1280）。縦横の比を前提にした固定の寸法を書かないでください（プレビューは W/H から計算）。
- アプリ表示の「キャラクターだけ」：アプリの表示があるときだけ、立ち絵を透過のレイヤー（appLayerCtx）に描いてから配信画面へ写し、そのレイヤーを切り抜いてアプリ側に使います（drawAvatar の4つ目の引数が描く先）。マスコットはアプリ側だけ appCharDraw でキャラクターのまわりを楕円にめぐらせます。どちらも縦横同じ倍率で縮めるだけです。
- .live の studio 資産に app-<id>（text/html）が入ります。読み込みでは IDB の app:<id> に戻します。

---

## 2026-11-08 追記（STUDIO 0.9.4）

- ファイルの地図と守ることは dev/STRUCTURE.md にまとめました。まずそちらを読んでください。
- visual/00-basics.js は 00-state / 01-sanitize / 02-assets / 03-values に、20-characters.js は 20-characters / 21-character-ui / 22-stage-controls に、60-loop-capture-files.js は 60-frame / 61-capture / 62-videos / 63-studio-files に分けました（つなぐ順番は元のまま）。
- 向きごとの位置は 41-aspect-memory.js。いまの値（state.x・y・scale、マスコットの x・y・size・tilt）は、いまの向きのもの。向きを変えるとき aspectStash（前の向きへ控える）→ aspectRestore（次の向きの控えに戻す）。syncChar が chars[id].pos[向き] を、activateChar が控えを使います。
- drawAvatar(now, talking, blink, cx, view)：view={pose,k,cx,bottom} を渡すと、同じ動きのまま別の場所・倍率で描きます（アプリ表示の透過レイヤー用。1000×1000 に全身を描いてから切り抜く）。動きの計算は1フレームに1回です。
- tests/checks.cjs の取り出す関数の一覧に aspectPosClean を加えました。

---

## 2026-11-08 追記（STUDIO 0.9.5）

- 0.9.4 の不具合：aspectPosClean が立ち絵の位置を ±100 に切り詰めていた（つまみは横 ±300・縦 -200〜500）。CHAR_RANGES を使うように直した。
- スロット・ルーレット・サイコロの位置と大きさは state.playLay[向き][slot|wheel|dice]={x,y,s}。描くときに playPlace() が縦横同じ倍率で移し、ドラッグ用の範囲 playBoxes を覚える。
- ドラッグは「✋ ドラッグで動かす」（dragFree）か、その場で調整が開いているとき。
- 作者はこのあと ChatGPT で修正・チェックし、修正後の index.html を次のチャットに持ってくる予定。dev/HANDOFF_TO_CHATGPT.md を渡している。戻ってきたら、0.9.5 の index.html と比べて差分を source/ に取り込むこと（ChatGPT には、整形し直さない・変えたところに /* GPT: … */ の印・版の表示を 0.9.5-gpt1 などにする・変更点の一覧、をお願いしている）。

---

## 2026-11-08 追記（STUDIO 0.9.6）

- ChatGPT の 0.9.5-gpt1（83-tuning-drag.js の pointerdown・pointermove・endDrag、#studioCanvas.locked の touch-action）を source に取り込んだ。差分は3か所だけで、ほかは 0.9.5 と同じだった。
- 取り込み後のテスト：t096（CDP のタッチで、1本指のドラッグ、2本目の指に横取りされないこと、ロック中の touch-action）。0.9.5 では横取りが起きることも確かめた。

---

## 2026-11-09 追記（STUDIO 0.9.7）

- お題帳は js/visual/24-topics.js。state.topics={decks:[{id,name,instr,theme,count,fields[],head,body,who,mode:'card'|'comment',label,autoUse,items:[{id,f:{項目名:値},st,at}],cur}],sel}。点検は topicSanitize（01-sanitize から呼ぶので、外の const を使わない）。
- 貼り出しは play.topic → drawTopic（13-plays の drawPlays から）。位置は playLay の 'topic'。コメントの形は audShow に force:true を付けて出す（AI観客席の表示がオフでも出る）。
- AITuber の設計は作者の判断待ちで止めている。再開するときは dev/AITUBER_RESUME.md を読む。

## 2026-11-09 追記（STUDIO 0.9.8）

- 作者の指摘「番組設定どこ……勝手に削除していますよね？」：0.9.6→0.9.7 で消した要素はない。ただし 0.5.0 から `body[data-app="live"] .recbar{display:none}` で番組のボタン（#progChips・#progEdit）が配信・動画で見えず、BGM欄の「番組ボタンを長押し」という案内だけが残っていた。
- 新しいファイル `js/visual/86-plan-nav.js`：
  - `progPlace(app)`：配信・動画では `.prog-row` をステージの `#liveProgSlot` へ要素ごと移し、#progEdit を見せる。ラジオでは元の録音バーへ戻して隠す（ラジオの見た目は変えていない）。
  - 企画卓（#studioPlan）を `.plan-group` に分ける（DOM を移すだけ。ID・働きはそのまま）。
  - 目次 `#jumpBar`（.studio-tabs の直後、sticky）。`window.__otonohaAppChanged` を包み、モードのボタンでも作り直す。移動は scrollIntoView ではなく window.scrollTo（scrollIntoView は横にも動かすため）。
- 注意：目次や番組の行が狭い画面で幅を押し広げると、スマホ全体が縮小表示になる（scrollWidth の検査では見つからない）。t098 は `max(scrollWidth, innerWidth) - screen.width` で確かめる。

## 2026-11-09 追記（STUDIO 0.9.9）

- 作者の指摘：「マイクを再接続」がステージの上に大きくあって邪魔。画面を見ながらすぐポン出ししたい（スロット・ルーレット・サイコロ・コメントノックもポン出しの対象）。番組・BGMの設定がたくさんの場所にあって見づらい。
- ステージ（.stage-card）は配信・動画とも flex の縦並びにし、CSS の order で並べる（studio.css 末尾の 0.9.9 の節。旧来の stream 用 order より詳細度を上げるため `body[data-app="live"][data-kind]` で書く）。
- プレビューの固定：body[data-pv-pin]（localStorage `otonoha-pv-pin`、'0' でオフ）。ステージの画面（data-studio-mode="live"）のときだけ sticky。top は目次の高さ（--jump-h、86-plan-nav.js の jumpH()）。枠の高さは 26vh、canvas は object-fit:contain のままなので歪まない（t099 で3つの向きの枠の比を確かめる）。
- 18-pon.js：スロット・ルーレット・サイコロは常に。お題帳は中身のある冊ごとに id 'topic:'+冊id（旧 'topic' は隠す一覧に残っても害はない）。
- 番組の行：#liveProgSlot は BGM 欄（#progBgm の直前）へ移した。ラジオでは録音バーへ戻す（86-plan-nav.js progPlace）。
- 13-minibar.js consoleBgm()：選択欄が見えないときは番組の初期BGMだけを使う（以前に選んで保存した曲は使わない）。

## 2026-11-09 追記（STUDIO 0.9.10）

- 作者の指摘：「ポン出し」という呼び名が分からない（「企画」でよい）。目次で飛ぶなら企画のボタンの場所では。→ 0.9.9 の目次の移動は、固定したプレビューの高さを差し引いておらず、企画のボタンがプレビューの裏に隠れていた（t0910_on099 で再現）。
- 86-plan-nav.js の移動：プレビューが sticky で、行き先がプレビューより後ろ（同じ .stage-card の中）のときは、プレビューの高さも差し引く。
- 画面の文言で「ポン出し」は使わない（コード内の名前 pon-* はそのまま）。

## 2026-11-11 追記（STUDIO 0.10.0）

- 作者の依頼：これまでを振り返り、未実装の機能の追加、とっさの操作に特化した見やすいUI、画面崩れなし、撮った動画が保存できること、低スペックでも使えること、コードの整理。
- 画面は「操作盤（デッキ）」に組み直した。決まりは `dev/STRUCTURE.md` の「画面の並べ方」。`css/deck.css` と `js/visual/86-deck.js`。
  - 以前の `[data-mode]` のボタンは、タブ（`#deckNav [data-deck]`）が兼ねる（`data-mode` 属性も残してある）。`.stage-card`・`.studio-workspace`・`#jumpBar` はもうない。
  - 作者は「ポン出し」という呼び名を使わない。画面の文言は「企画」。
- 動画：`61-capture.js` の `cap`（途中保存）と `62-videos.js` の `vpart:`／`vrec:`。MediaRecorder は `start(2000)`。Chromium の `video/mp4` は、かけらをつないだものが再生できることを ffprobe で確かめた。iPhone の Safari では未確認。
- 場面の画像の向きごとの控え：`state.scenes[k].pos[向き]={imgSize,imgX,imgY}`（`sceneClean`・`41-aspect-memory.js`）。
- テスト（手元の `work/test`）：`t0100d.js`（操作盤：4つの幅×配信・動画×全タブ）、`t0100v.js`（動画の保存・取り戻し）。以前のテストは `mk0100.sh` で写して動かす（「全部」のタブと、企画の準備の見出しを開いた状態で始める）。
- まだないもの：ボイス録りの音声を .live に入れること。AITuber（`dev/AITUBER_RESUME.md`、作者の返事待ち）。
- 注意：`t094` などの以前のテストは `process.env.PAGE||'v094.html'` で古いファイルを開いていた。写すときに既定のファイル名も置き換えること。

## 2026-11-12 追記（STUDIO 0.10.1）

- 作者は、顔・感情の絵文字が怖く見える。画面の絵文字は、物（🧸👗🎧 など）を使う。
- 立ち絵の動き：`state.motion`（`setMotion` が保存、起動で戻す）。
- ボイス・BGM のタブ：localStorage `…otonoha_sound_tabs`（名義のIDで持つ）。`setBgmProfiles` の「名義のタブを追いかける」は、前回の呼び出しから名義が変わったときだけ（`soundTabsLastCur`）。
- 演出の向きごとの控え：季節（`state.fxSeason[e]`）と画像のプリセット（`state.fxPresets[]`）のそれぞれに `pos[向き]={count,fxSize}`（`fxPosClean`、`41-aspect-memory.js`）。`tests/checks.cjs` の取り出す関数の一覧に `fxPosClean` を足した。
- 曲リストの曲に `tag`（ラベル、「、」区切り）。シートの読み込みは `g`。Apps Script は版2（`gas/otonoha-sheet.gs` が元。`19-sheet.js` の `SHEET_GAS` は、その中身を JSON の文字列にしたもの。直したら両方そろえる）。
- お題帳：冊に `rand`（くじ引き）と `pick`（しぼりこみ。`t:ラベル`／`w:作品`／空）。形 `song`（歌枠ルーレット）は項目の並び（曲名・アーティスト・作品・ラベル・メモ）を取り込みに使う。`topicNext` のくじ引き、`topicSongSync`、`topicReset`、`topicPickOptions`。くじ引きの冊は、出したら必ず「使った」にする。
- 手元カードは、企画に並べていない冊（`ponCfg().hide` に `topic:冊ID`）では出さない。企画のボタンで引くと、その冊を選んだ冊（`topics.sel`）にする。
- 歌枠管理シートそのもの（Google スプレッドシート）には、ラベルの列を足していない。作者が足すかどうかを決める。

## 2026-11-12 追記（STUDIO 0.10.2：歌枠管理シートの編集）

- 作者の希望：歌枠管理シートを直接さわるのは分かりにくいので、歌枠ノートから編集したい（オトノハに付いてくる編集アプリのイメージ）。パソコン・iOS・Android・外出先でも使えること。まず曲の追加と編集（音源・提供者・ラベルを含む）。原曲キーの音源が基本で、別のキー（男性キー・女性キー）を足せること。ラベルは自分で作る項目をチェックで選び、ふだんは隠す。項目名はあとで直せて、並べ替えられること。列の並びは使いやすいように変えてよい。
- 画面：`js/visual/19s-sheet-edit.js`（ファイル名の順で 19-sheet.js の後に読まれる）。歌枠ノートの曲リストの上に `<details id="sxBox">`。曲リストの行の「📝 シート」は `sxOpenSong(s)`（つないでいるときだけ出る）。歌枠ノートは別タブへ移ることがあるので、要素は起動時に取った参照（SX.box・SX.body）を使い、あとから getElementById で探さない。
- Apps Script は版3（`dev/otonoha-sheet.gs`、`@OnlyCurrentDoc`）。`19-sheet.js` の `SHEET_GAS` はその中身の JSON 文字列（直したら両方）。操作：ping／read／sheet（手で入れる列をすべて）／history（読むだけ、GET）、log／save／labels／setup／backup（書き込み、POST）。
  - 書き込むのは1行目に数式がない列だけ。列は見出しで探す（同じ文字→始まりの文字）。曲・提供者は読みの順の位置に1行差し込み、音源はいちばん下。差し込んだ行には下の行の書式とプルダウンを写す。
  - save は before（画面で見た値）とシートの値を比べ、違えば conflict で書かない。行がずれていたら曲名／アーティスト・名前で探し直す。
  - 曲名・アーティスト・音源名・提供者名を直したら、「音源」「配信ログ」の選ぶ列を付け替える。
  - 「編集の記録」タブ（日時・タブ・行の名前・項目・前・後・操作・項目の記号・メモ）に1項目1行で残す。画面の「↩ 前の値に戻す」は、そのあと変わっていないときだけ。
  - 控え（backup）は「曲」「音源」「提供者」「ラベル一覧」をシートの中に写して隠す（ほかのファイルは作らない）。
  - ラベル：「ラベル一覧」タブ（ラベル・分類・記号・メモ。行の順が並び）と「曲」タブの「ラベル」列（右端の空いた列に足す。値は「、」区切り）。名前の変更・削除は曲のラベル列も直す。
  - 先頭が「=」の値は「'」を付けて書く（数式にしないため）。本物の Google で確かめていない。
- 曲リストの音源に `kk`（キーの区分）と `ly`（動画内の歌詞）。sanitize・srcAdd・シートの読み込み（Apps Script と貼り付け）で通す。▶ のボタンは原曲キー以外のとき「（男性）」などを付ける。
- 行を消す働きは作っていない（作者が求めていない。消すのはシートで）。
- テスト：`tests/sheet/`（README.md）。t_gas.cjs 23件、t_ui.cjs（390px と 1280px）。本物の Google（Apps Script のデプロイ・CORS・iPhone の Safari）は未確認。
- 2026-11-12 時点で、作者の Google ドライブの「MEL-TUNE」フォルダに「【試験用】歌枠管理シート」（ID 1YnCKq1WXp_0Dz6Kt2_qj4D0sCfFSX2WQTiBuV9eK3CE）がある。本物は「歌枠管理シート」（ID 12Yy__n0ObIdhvtC3YY9CwpoWkciJlwTXrV3YbFP87bo）。Claude はどちらにも版3のコードを入れていない（Claude の道具では Apps Script を入れられない。シートにすでにスクリプトがあるかも確かめていない）。
- 同じ 0.10.2 で直したこと：立ち絵の動きの下の「見た目をその場で調整」（83-tuning-drag.js の QT）に、右往左往の歩く幅・いやいやの大きさがなかった（0.10.1 からの抜け。設定画面の「動きの大きさ・速さ」にはあった）。QT に足した。
- 作者への説明の誤り（2026-11-12）：「📝 歌枠管理シートの曲を足す・直す」の位置を「③ 曲リストのすぐ上」と伝えたが、実際は「③ 曲リスト」の見出しのすぐ下、「＋ 曲を登録する」の上。

## 2026-11-12 追記（STUDIO 0.10.3：表情ごとの動きの大きさ・速さ、立ち絵の動きの見直し）

- 作者の指摘：表情ごとに動きの大きさを持てないと意味がない。立ち絵の動きが不自然で、値を調整しにくい。
- 見つけた不具合：`20-characters.js` のキャラクターの整え直しで、表情の「連動する動き」が none・shake・hop・sing しか通らず、右往左往（wander）・いやいや（iya）を選んでも読み直すと「動かさない」に戻っていた。直した。
- 表情（c.exprs[]）に amt（大きさ 0〜200、既定 100）・spd（速さ 40〜200、既定 100）。表情に連動した動きは、キャラの設定の値ではなく、この値を使う（`30-drawing.js` の motionParam）。表情の欄に「この表情を試す」（setExpr で切り替え）と「キャラの設定の値を写す」。
- キャラの設定に、ぴょんぴょん・ガタガタ・右往左往・いやいやの速さ（motionHopSpeed・motionShakeSpeed・motionWanderSpeed・motionIyaSpeed、40〜200）。CHAR_KEYS・CHAR_RANGES・sanitize・03-values・その場で調整（QT）に入れた。
- 動きの物差し：これまでは画面の高さ（u＝H/720）の固定のpxで、立ち絵の大きさを変えると見え方が変わっていた。いまは見えている立ち絵の高さ S＝min(立ち絵の高さ, 画面の高さ×1.15)、q＝S/600。右往左往の歩く幅だけは画面の横幅（W×0.13、12-apps.js の切り抜きと同じ）。
- 右往左往：ゆっくりした正弦波の重ね合わせ（すべって漂って見えた）をやめ、行き先を決めて歩く形に。臨界減衰のばね（ω=4.4、速さの上限あり）で向かい、0.75〜1.6秒ごとに逆へ向きを変える。22％でその場で小さくおろおろ。速さに応じて一歩ごとの上下（S×0.014）と、進む向きへの傾き（最大約3°）。止めたときは、まん中まで歩いて戻る。
- いやいや：横ずれ中心の小さな揺れ（約0.7°・5px）だったのを、足もとを軸に上半身を振る形に（約2.4°、端で少しためる）。約2.1回/秒、速さと大きさをゆっくり揺らがせる。
- ぴょんぴょん：止めても宙に浮いたまま消えず、いまの一跳びを着地まで続けてから止める。始めるときは、しゃがむところから。
- 動きの大きさ・速さも、表情の切り替えで急に変わらないよう、0.25秒でなめらかに寄せる（mk・ms）。
- テスト：`tests/motion/`（README.md）。本物の立ち絵の画像では見ていない（試験の画面は、画像なしのときの仮の姿）。

## 2026-11-12 追記（STUDIO 0.10.4：曲リストからシートへ書き込む）

- 作者の指摘：③ 曲リストで曲・音源・ラベルを足しても、歌枠管理シートに入らない。二度手間。0.10.2 は「シートの編集」と「曲リスト」が別々で、曲リストで直したものはこの端末の中にしか残らなかった（設計の抜け）。
- `19s-sheet-edit.js` の後半：
  - その場で（sxAutoPush）：曲リストの「編集」の保存、「曲リストに登録」「登録してセトリにも入れる」のあと、シートを読み直してから、直したところだけを書く。ラベルは、直す前と後を比べて足した・外したものだけをシートのいまの値に当てる（シートで付けたラベルを消さない）。作品名・曲名・音源のURL・提供者・音源名も、変えたものだけ。食い違い（conflict）なら読み直して一度だけやり直す。端末ごとに切れる（localStorage `otonoha-sheet-autopush`、既定は入）。
  - まとめて（「🔄 曲リストとそろえる」タブ。編集の欄の最初のタブ）：曲リスト全体とシートを比べ、シートにない曲・音源、シートにないラベル（両方を合わせる）、シートで空の作品名を書く。作品名が両方にあって違うものは、チェックを外した状態で出す。
  - ラベル一覧にないラベルは「未分類」で足す。提供者タブにない提供者は、名前だけ（可否は未確認）で足す。
  - 曲リストの音源に名前がなければ「曲名 / 提供者（キー）」で付け、キーの区分は原曲キーにする。
  - シートの値で曲リストを上書きするのは、シートに書いた項目だけ（sxSyncSong の wrote）。
- 曲リストのメモは、シートには送らない（シートのメモを上書きしないため）。音源を外しても、シートの行は消さない（行を消す働きはない）。
- Apps Script：「編集の記録」の時刻を、いつも日本時間に（【試験用】シートのタイムゾーンが America/Los_Angeles だったため）。版の番号は3のまま。この直しは、作者がコードを貼り直すまでシートには入らない。

## 2026-11-13 追記（STUDIO 0.10.5：本番のセトリ、企画タブの並び、場面の設定画面、向きごとの大きさ）

- 作者の報告（4件）と直したこと：
  1. 設定の「準備中・離席中・配信終了の画面」：`.scene-pv` が `position:sticky` で、プレビュー（最大520px幅）と切り替えボタンが画面の半分ほどを覆ったまま貼り付き、下の設定が操作できなかった（375px・1280px で再現）。index.html で `.scene-layout`（`.scene-pv`＋`.scene-body`）に包み、861px 以上は2列（左がプレビュー、sticky でも重ならない。設定画面の `.ss-grid` と同じ考え方）。860px 以下は流れるまま。`#scenePin`「📌 確認用の画面を上に残す」で `.pinned`（sticky、canvas 最大18vh）。localStorage `otonoha-scene-pv-pin`（50-scenes.js の末尾）。
  2. マスコット・ミニキャラの大きさ：作者に確かめたところ「映像の向きを切り替えたとき」。大きさは H に対する％（`81-mascots.js` drawMascots、場面の画像は drawSceneImage）。横720→縦・3:4 1280 で同じ％のまま約1.78倍。初めての向きは横の値がそのまま写り、自分で直していないマスコットは写しのまま残るので、何体もあると毎回大きく出ていた。
     - `41-aspect-memory.js`：`aspectRestore(asp, prev)`（呼び出しは 40-motion-prompt.js の1か所。prev を渡す）。控えの `t`（1＝その向きで大きさを直した、0＝直していない、なし＝0.10.4 まで）。直していないものは `aspSizeConv`（H の比で換算、小数4桁まで。丸めると往復でずれるため）。t なしの控えは「前の向きと大きさが同じなら写し」とみなす。
     - つまみで大きさを直した時点で、いまの向きの控えに t:1 を書く（`aspMarkSize`。81-mascots.js の mscSize、50-scenes.js の scene_*_imgSize）。切り替える前に読み込み直しても印が消えないように。
     - sanitize：`aspectPosClean`（msc）と `sceneClean` の pos が t（0/1）を通す。表示は `Math.round`（mscSizeVal）。
  3. 本番にセトリ：`#deckSet`（企画パネルの details。作者の希望で、企画のボタン（`#ponBar`・`#ponHidden`）の下、手元カードの上）。`11-songbook.js` の `renderDeckSet()`（renderSet と renderSess から呼ぶ。シグネチャが同じなら作り直さない）。セトリが空で記録もしていなければ hidden。開閉は localStorage `otonoha-deck-setlist-open`。並べ替え・追加・外すは歌枠ノートだけ。
  4. 企画タブの並び：`#ponGrid` は `.pon-groups`（中に `.pon-group`＞`.pon-gh`＋`.pon-grid`）。`18-pon.js` の `PON_GROUPS`（serif／slot・wheel・dice／topic／app）。ボタンの文字は `.pon-lb`（2行で切る）、title に全文。`#ponNow`・`.pon-sub` を見出しの直後へ、`.pon-opts` を `#topicHand` の後ろ（パネルの最後）へ移した（id はそのまま）。
- 0.10.2〜0.10.4 の節が README.md になかったので、短く足した。`dev/STRUCTURE.md` の「state（IndexedDB）」は誤りだったので直した（localStorage の1キー）。
- テスト：添付のテスト一式に `t0105.js` を足した（作者に渡す zip。リポジトリには入れない）。iPhone の実機・OBS では見ていない。
- 作者の方針（2026-11-13）：Live2D は保留（自分で使うだけなら良さそう、とのこと）。AITuber（彼岸リオ）は「企画と一緒に切り替える」「リオと2人で並ぶ」の両方を、必要なときに足せる形で。設計はこれから。
- 同じ 0.10.5 で、作者の追加の希望（2件）：
  - セトリを企画のボタンの下へ（上記 3）。
  - 配信用ウインドウを、縦なら 9:16 の比率で開く：これまでは W/dpr×H/dpr（縦は 720×1280）で開き、画面に入らず高さが縮められて比率が崩れていた。合わせ直し（fitOutputWindow）は幅だけで「済み」と判定していた。向きの切り替えは resizeTo(450,840) などの外枠の固定値（9:16 ではない）。
    - `22-stage-controls.js`：`outSize`（画面の空き availWidth/Height から枠の分を引いた中に、W:H を保って収める）、`outResize`（resizeBy で中身の寸法に合わせ、幅と高さの両方が1px以内なら済み）。popup の resize を 350ms 待ってから、幅に合わせて高さを直す（自分で変えた直後の 700ms は見ない）。開くときも画面に収まる大きさで開く。
    - `40-motion-prompt.js`：向きの切り替えは `__fitDone=false; fitOutputWindow()`。
    - テスト：`t0105w.js`（画面のあるブラウザが要る。xvfb-run、1920×1080 で、縦 583×1037・横 1280×720・3:4 778×1037、端を動かしても比率に戻る）。Playwright は viewport を当てると別窓の大きさも固定されるので viewport:null。Windows・Mac の実機の Chrome、OBS のウインドウキャプチャでは見ていない。

## 2026-11-13 追記（公開の手順：作者に Merge を押させない）

- 作者の指摘：新しいチャットで、毎回「Merge pull request」を押させられて、とても使いづらい。
- これまでどおり、**PR のマージは Claude が行う**。作者にマージを頼まない。
  - `gh api -X PUT repos/MEL-TUNE/Resilience/pulls/<番号>/merge -f merge_method=merge`
  - そのあと `gh api "repos/MEL-TUNE/Resilience/deployments?sha=<マージのsha>"` の状態が `success` になるのを待ち、`gh api -H "Accept: application/vnd.github.raw" "repos/MEL-TUNE/Resilience/contents/Haishin/index.html?ref=main"` で版の文字列を確かめる。
- マージがその環境で断られるときは、作者に押してもらう前に、そのことと理由（断られた内容）をそのまま伝え、どうするかを作者に聞く。

## 2026-11-13 追記（STUDIO 0.10.6：起動が止まる不具合）

- 作者の報告：「ページを開いたら保存データが全部消えている」。作者の保存データ（check.html で書き出した JSON）を試験用ブラウザに入れて再現：`01-sanitize.js` の sessInfo の行（0.9.4 で入った）が、別の区画でしか定義されていない `iso` を呼び、ReferenceError。sanitize はファイルの最上位で呼ばれているので、映像側の初期化がまるごと止まり、何も表示されなかった。sessInfo に sheet（歌枠管理シートへ送った記録）があるときだけ通る行で、作者がその日に初めてシートへ送ったことで表に出た。データ（localStorage・IndexedDB）は消えていなかった。
- 直したこと：
  - sessInfo の区画にも `iso` を置いた。
  - `state=sanitize(state)` を try で包み、失敗したら初期の状態で立ち上げ、`stateLoadBroken` を立てて `saveWrite` で映像側の設定を書かない（上書き防止）。知らせを出す。`.live` を読み込む `studioApply` で解除。
  - `pon.hide` の点検が `topic:ID` を通していなかった（並べないお題帳が読み込み直すと戻る）。
  - `bgThumb`：起動直後、db の準備前に getAsset を呼んで例外になっていた。db を待つ。
- `Haishin/check.html`（PR #59）：localStorage と IndexedDB を読むだけで数を表示し、設定と控え（文字）を JSON に書き出す。DB が無いときは作らない（onupgradeneeded で取り消す）。初めの状態でも名義2つ・キャラクター2体があるので、判定には使わない。
- テスト：`t0106.js`（作者の保存データ `data/otonoha-hozon-2026-11-13.json` で起動。zip のみ、公開リポジトリには入れない）。
- 反省として残すこと：sanitize の中の区画ごとの補助関数（S・iso）の定義の範囲。テストに「シートへ送った記録つき」のデータがなかった。点検に失敗したときに何も知らせず初期の状態で始まり、保存で上書きしうる作りだった（今回で防いだ）。

## 2026-11-13 追記（STUDIO 0.10.7：「いま並べていない企画」の表示を外す）

- 作者の希望：本番の企画タブの「いま並べていない企画：💬 ヤンデレ、… ほか6個　すべて並べる」は要らない、見づらい。
- `#ponHidden`（index.html の `<p class="pon-hidden">`）、`18-pon.js` の renderPon の中でそれを作っていた区画、`deck.css` の `.pon-hidden` の3行を外した。0.10.0 で足したもの。
- 並べる設定（`ponCfg().hide`・`serif`）と「すべて並べる」（`#ponAll`、`.pon-opts` の中、企画パネルのいちばん下）は変えていない。
- テスト：`t0107.js`（作者の保存データ、375px・1280px、12件）。`t0100d`・`t0101` の「すべて並べる」を `#ponHidden button` から `#ponAll` に。

## 2026-11-14 追記（STUDIO 0.10.8：歌枠ノートの概要欄・曲の登録欄・歌枠管理シートまわり）

- 作者の希望（3件）：①「＋ 曲を登録する」を「編集」と同じ項目に。保存したらシートにも。音源のボタンが多い行の崩れを直す。② 歌唱の記録のあと、概要欄のセトリと音源リンクを一度にコピーしたい（配信ログがおかしい）。③ 歌枠管理シートまわりを使いやすく組み直し、【試験用】を確定のシートにしたい。
- 「配信ログがおかしい」で見つけたこと（シートを Google Sheets の道具で読んで確かめた）：
  - 曲リストの提供者が「歌っちゃ王」（45件）と「カラオケ歌っちゃ王」（28件）に割れていた。0.10.4 の「提供者タブにない提供者は名前だけで足す」が、シートに「歌っちゃ王」（URLなし・未確認）の行を作り、2026/11/13 の配信ログの提供者行が「歌っちゃ王」（URLなし）、配信先での使用が「未確認」になっていた。
  - 配信一覧の配信先・収益化が空で、判定が「要確認」。オープニング・エンディングの行は送っていなかった。同じ配信IDは送り直せなかった。
  - 概要欄は、曲ごとに時刻を入れないと時刻が付かなかった（descEmpty の初めの値が「曲名だけ」）。音源の行はなかった。
- `11-songbook.js`：
  - 概要欄：`descRows`（op／song／extra／ed）・`descParts`（set・prov・src・miss）・`descFull`・`descSetText`・`descSrcText`・`descOpts`（概要欄の形）・`descBuild`。時刻は `tsOf(x,info)`＝手の時刻 `x.ts`、なければ `recTs`＝`x.off＋info.shift`。使った音源は `usedSrc(x)`（`x.src`、なければ音源が1つならそれ）。時刻の書き方 `descTs`（pad のときは、1時間を超えた行だけ時を付ける。作者の概要欄と同じ）。
  - `state.desc`＝{fmt（work／plain）, sep, srcHead, pm, sm, op, ed, sama, purl, pad}。初めの値は作者の概要欄の形。`state.descV=2`（sanitize が付ける。ない設定＝0.10.7 までで、descEmpty が blank なら rec に読み替える。初めの値にも入れないこと：読み込みが初めの値を先に混ぜるため、初めの値に入れると読み替えが働かない）。
  - `state.sessInfo[回]` に `shift`（秒）・`op`（0＝オープニングを入れない）・`end`（エンディングの秒）・`endRec`（記録を終えた秒）・`extra`[{ts,t}]・`tt`・`dest`・`mon`。sanitize の sessInfo の区画の中だけで点検している（`I` を同じ区画に置いた）。
  - 曲を登録する欄：`formApply`（作品名・ラベル・音源いくつでも）。音源の欄は `srcRowUI`／`srcRowsRead`（「編集」と同じ部品）。ラベルを選ぶ欄 `tagChips`。行のまとまり `rowGroup`（`.sb-okes`／`.sb-acts`、音源2つ以上の行は `li.sb-many`）。
  - 提供者：`sheetCache()`（localStorage `otonoha-sheet-cache`＝{at, provs[{n,url}], labels[]}）、`provCanon`（シートにそのままあればそれ。なければ、その名前で終わる・始まるシートの提供者が1つだけのとき、そちら）、`provAlign`（曲リストをまとめてそろえて知らせる）、`provUrl`。
- `19-sheet.js`：`renderSheetBar`（`#sheetBar`）、`sheetLinkInfo`（つなぎ先に name・id・ver・at を足す。URLと合言葉はそのまま）、`sheetRows(s,full)`（full＝オープニング・エンディング・足した行も。版4から）、`sheetBox`（配信先・収益化・送り直し。初めの値は localStorage `otonoha-sheet-stream`）。`SHEET_NEED=4`。
- `19s-sheet-edit.js`：`sxFetch` のあとに控えを書いて `provAlign`。`sheetWarm`（起動の7秒後に一度。つないでいて、控えが6時間より古いときだけ `sheet` を読む）。`sxPlanExtras`・`sxSrcFields` は `provCanon` を通す。音源の「キーの区分」も、その場の書き込みで送る。
- Apps Script 版4（`dev/otonoha-sheet.gs`、`SHEET_GAS` も同じ中身）：`log_` が、stream の `dest`・`mon`・`title` を配信一覧の見出しの列へ（送られてきたものだけ）、`replace` で同じ配信IDの配信ログの行を消してから入れる、rows の `kind`（オープニング・エンディング・トーク・企画）はそのまま区分に（曲・音源タブには足さない）。版3までの送り方もそのまま通る。
- 画面の置き場所（index.html）：`#sxBox` と `#sbSheet` を、④ のあとの「⑤ 歌枠管理シート」へ。`#sbSheet` の中には details を入れていない（テストが `#sbSheet summary` を1つだけと見ているため）。
- テスト：`tests/sheet/t_gas4.cjs`（版4の log、9件。作りもののシートなのでリポジトリに入れた）。zip に `t0108.js`（作者の保存データ。2026/11/13 の回の概要欄が、作者が実際に貼った概要欄と一字一句同じになること、ほか。937px・375px、38件）、`t0108s.js`（版4のまね `gas/mock4.js`・8791 番につないだときの動き）。`t074` の概要欄の2件を新しい形に。
- 歌枠管理シート（Google ドライブの MEL-TUNE フォルダ。Claude が Google Sheets・Drive の道具で直接したこと）：
  - 【試験用】歌枠管理シート（ID 1YnCKq1WXp_0Dz6Kt2_qj4D0sCfFSX2WQTiBuV9eK3CE）を、確定のシートにした：名前を「歌枠管理シート」に、タイムゾーンを日本に、タブの並びを 使い方・曲・音源・提供者・ラベル一覧・配信一覧・配信ログ・概要欄・配信アカウント・編集の記録 に。ファイルは同じなので、Apps Script のURLと合言葉は変わらない。
  - 音源タブの提供者「歌っちゃ王」38行を「カラオケ歌っちゃ王」に付け替え、提供者タブの「歌っちゃ王」の行を消した。配信一覧 20261113-2057 の配信先を YouTube に（収益化は入れていない）。「編集の記録」に1行残した。
  - 直す前の写し：「【控え 2026-11-14】歌枠管理シート（確定にする前の写し）」（ID 1r_pzdQ9wf58p9XGG_JXuMDEF4rDVgmmsjFSx2bUCZa8）。
  - 前からあった「歌枠管理シート」（ID 12Yy__n0ObIdhvtC3YY9CwpoWkciJlwTXrV3YbFP87bo）は、名前を「【旧】歌枠管理シート（2026-11-11 までの版・いまは使いません）」に変えただけ。中身は触っていない。
  - 版4のコードは、シートには入れていない（Claude の道具では Apps Script を入れられない）。シートに入っているのは作者が入れた版3。
- 確かめていないこと：本物の Google の上での版4（まねでだけ動かした）。作者のブラウザでの表示。iPhone の実機。

## 2026-11-14 追記（STUDIO 0.10.9：AITuber 段階1「リオと掛け合い（文字と手渡し）」）

- `js/visual/23-kakeai.js`（新規）：準備の「🎧 AIキャラ・声」の、ボイス録りの上の欄。キャラクター・企画の選択、あなたの発言、① 依頼文をコピー、② 返答を貼る→取り込む、③ 次の字幕、字幕を消す、あなたの発言を字幕に。
- 字幕は `play.serif`（title「掛け合い」、who＝キャラ名、`pos` があれば `state.ai.pos`）。13-plays.js の drawSerif が描くので、配信用ウインドウと収録にも同じく映る。
- 本番の「🎲 企画」タブ：`#kkLive`（字幕の行があるときだけ。`#kkLiveNext`・`#kkLiveHide`）。`#deckSet` の上。
- `state.ai`＝{chars[{id,name,persona,style,call,love(0/1/2)}], cur, plan, ctx(4/8/12/20), me, pos}。.live に入る。初めの値は KK_RIO（彼岸リオ。プロジェクトの口調・文体指定書と基本人格から短くまとめたもの）。sanitize は 01-sanitize.js の descV の行のあと（区画の中だけで T を定義）。
- 会話の記録：IndexedDB の assets、キー `ai:キャラID:企画`（新しい40発言まで）。.live には入れない（作者の答え待ちのための仮の置き方）。
- 字幕の分け方 `kkSplit`：名前（キャラ名・「リオ」）＋「：」を外し、改行で段落、段落の中は文末で切る。6字未満の切れ端は前の行につなぐ（改行をまたいでも。t0109 で「…でしょう？\nええ。」を1行にする）。前の行が6字未満のときに後ろをつなぐのは同じ段落の中だけ。1行90字・40行まで。
- テスト：zip に `t0109.js`（作者の保存データ、1100px・375px、36件）。run.sh の先頭に入れた。
- 決めていないこと（作者の答え待ち）：リオを主役にするか2人並べるか／合成エンジン／手渡しだけかAPIもか／履歴を .live に入れるか。設計は `dev/AITUBER_RESUME.md`。
- 確かめていないこと：作者のブラウザでの表示、OBS・配信用ウインドウでの字幕の見え方（実機）。

## 2026-11-15 追記（STUDIO 0.10.10：掛け合いを API でそのまま送る／番組の削除ボタンの文字）

- 作者の希望：手渡しでない仕組みに（Claude でそのままずっと会話できるのが理想）。音声収録の番組設定で、消した番組について「押したら削除」が出続ける。
- claude.ai・chatgpt.com の会話の画面（月額プラン）を外のページから使う公式の仕組みはないので、API（Anthropic Messages API・OpenAI Chat Completions）をブラウザから直接呼ぶ形にした。料金は API の従量課金で別。
- `23-kakeai.js`：つなぎ方 `kkConn`（localStorage `otonoha-ai-conn`＝{via:hand/claude/openai, auto, model{claude,openai}}）。キーは localStorage `otonoha-ai-key-claude`・`otonoha-ai-key-openai`（.live・state に入れない）。`kkSystem()`（人格・口調・相手・企画・恋愛・返し方）、`kkMessages(say)`（記録の直近 ctx 件を user/assistant に、同じ側が続けばまとめ、user から始める）、`kkCall`（Claude は `anthropic-dangerous-direct-browser-access: true`・`anthropic-version: 2023-06-01`、max_tokens 800。OpenAI は max_completion_tokens 2000。60秒で打ち切り）、`kkErrText`（401/403・404・429・400・5xx・つながらない・空）。`kkTakeLines` を手渡しと共用。`kkSend` のあと auto なら `kkNext()`。
- 画面：`#kkVia`、`#kkAuto`、`#kkHandBox`（API のときは隠す）、`#kkConnBox`（キー・モデル・つながるか試す・キーを消す）。本番の `#kkLive` に `#kkLiveSendBox`（`#kkLiveIn`・`#kkLiveSend`、API のときだけ。字幕の行がなくても `#kkLive` を出す）。`lsGet` は 86-deck.js と名前がぶつかるので `kkLsGet`・`kkLsSet`。
- 番組：`09-board.js` の `armButton` が2回目で文字を戻していなかった（`#progDel` はモーダルの中で使い回すので、消した番組の名前が残った）。`disarmButton` を足し、2回目の押下と `#progEdit` を開くときに戻す。
- テスト：zip に `t0110.js`（番組の削除ボタン、API はまね。作者の保存データ、1100px・375px、52件）。
- 確かめていないこと：本物の Anthropic・OpenAI の API（キーがないため、まねでだけ確かめた）。モデル名 gpt-5.6-terra は OpenAI のモデル一覧のページで見た名前で、実際に呼んではいない。

## 2026-11-15 追記（作者の希望の控え：画像・文字の演出。まだ作っていない）

作者の考え（PNGTuber はぬるぬる動かせないので、演出で華やかにしたい。着想は CastCraft のデコレーション、犬山たまきさんの配信の「赤スパラッシュ」）。

- 優先の順番：① 文字つきのアニメとテロップ → ② 漫符（表情まわり） → ③ 草がころころ・ハートがふわふわ → ④ 画面いっぱいの演出（保留。いつかやりたい）。
- テロップ：打ち込んだ文をその場で出す。「彼女は冗談を言っています」のような決まり文句をボタンとして登録する。フリートーク中は本番の「🔊 効果音」タブを開いていることが多いので、とっさに押せる場所に置く。
- 漫符（汗・ドッ！の明るい漫符など）：
  - 顔に被せない（絵師様への配慮）。汗なら、頭の上から「ぴぴぴ」と出るイメージ。立ち絵の位置・大きさ（avatarGeom）を基準に、頭の上などに出す。
  - 立ち絵は歪ませない（絵師様への配慮でもある）。漫符も、移動・回転・縦横同じ倍率の拡大縮小・フェードだけ。
  - 置き場所は本番の「👗 表情」のあたり。専用の表情（例：青ざめ）にセットで付けるかを選べる形と、漫符だけを普段の表情にも出せる形の両方。
  - 表情を切り替えたときに自動で消すこと、すべての演出を止める機能が要る。歌うとき（曲になったとき、特に歌い始め）は、ギャグソング・ギャグ企画でなければ要らない。
- 草がころころ・ハートがふわふわ：コメントやリアクションを受けられる配信で「みんなの気持ちが届いているよ」と返す使い方。作者は基本コメントオフなので、押した回数や決めた数で出す形。
- 画面いっぱいの演出（赤スパラッシュ・スロット台のような）：保留。いつかやりたい項目。声（音声ファイル）と効果音と画像の組み合わせ。動画（透明つき WebM）・GIF・APNG をキャンバスに描いたときの重さ・動き方は未確認。
- 守ること：効果音の設定は .kissa に入っているので形式を変えない。演出の設定は映像側に別に持ち、効果音は「指名する」形にする。
- 作者の声：過日の配信中、本番の「🔊 効果音」と「🎵 BGM」のタブが分かれていて、とっさに切り替えづらかった。
## 2026-11-15 追記（STUDIO 0.10.11：テロップ／効果音のタブの BGM の帯）

- 作者の希望の控え（同じ日の追記）の「① 文字つきのアニメとテロップ」を作った。漫符・草とハート・画面いっぱいの演出はまだ。
- `js/visual/25-telop.js`（新規）：`state.telop`＝{items[{id,text,anim(band/pop/scatter/rise),color(white/pink/yellow/sky/dark),pos(bottom/top/center),sec(1〜15),n(散らす数 1〜16),font(SCENE_FONTS のキー、空＝場面と同じ),se(cfg.sounds の id)}], typed{同じ形・text なし}}。初めの値は「彼女は冗談を言っています」1つ（00-state.js の defaults）。sanitize は 01-sanitize.js の ai の区画のあと（区画の中だけで TS を定義。v.telop がないときは defaults を写す。defaults の物をそのまま共有しないため）。
- 描画：`drawTelops(now)`、60-frame.js で `drawPlays` のあと（scene==='live' のときだけ）。同時に6つまで。帯・中央は同じ出し方の前のものと入れ替わる。散らすは画面を升目（横長 4×4・縦長 2×8）に分け、重ならない升に1つずつ。升の幅の 0.86 倍に収まるまで文字を縮め、端で切れない位置に寄せる。軽量モードでは散らす数を半分に。
- 効果音：`playSound(cfg.sounds の物)` を呼ぶだけ（.kissa は変えない）。
- `50-scenes.js`：`sceneFontCss(size,text,fkey)`（3つ目でフォントを指名できる。`key` の名前は中で使っているのでぶつからないように fkey）。
- 画面：`#telopSec`（効果音のタブのいちばん上、`#seBgmBar` の下。`body:not([data-app="live"])` では隠す）、`#telopIn`・`#telopShow`・`#telopGrid`（長押し 600ms・右クリックで編集）・`#telopNow`・`#telopClear`・`#telopKeep`・`#telopTyped`・`#telopEdit`（`#telopF*`）。`window.__otonohaTelop`＝{active, render}（テスト用）。
- 効果音のタブの BGM の帯：`#seBgmBar`（`#seBgmName`・`#seBgmStop`・`#seBgmLow`・`#seBgmFade`）。13-minibar.js の `syncConsole` で表示を合わせ、押したときは `#consoleBgmStop`・`setBgmLow`・`#bgmFadeBtn` と同じ働き。deck.css で `body[data-app="live"][data-deck="se"]` のときだけ出す。
- テスト：zip に `t0111.js`（作者の保存データ、1100px・375px、54件。描いた画面を out/ に PNG で残す）。
- 確かめていないこと：OBS・実機での見え方、低スペック機での重さ、iPhone での長押し。

## 2026-11-15 追記（STUDIO 0.10.12：漫符・草・ハート）

- 作者の希望：取り急ぎ漫符と草とハート。オリジナルデザインと入れ替えられるように。ギャグっぽい線にしすぎず、八頭身イラストに付ける装飾として繊細で美しいタッチ。汗は頭の上から「ぴぴぴ」、顔に被せない（絵師様への配慮）。表情にセットで付ける形と、単独で出す形。表情の切り替え・歌うときに止まること。
- `js/visual/26-deco.js`（新規）：
  - 初めの絵はキャンバスで描く（artDrop・artStar・artHeart・artGrass。細いふち・淡いグラデーション・白い光）。`decoPaint(id,art,size)` は `images['deco-…']` があれば画像（長いほうの辺を size に、縦横の比はそのまま）、なければ初めの絵を縦横同じ倍率で描く。
  - 漫符：`MANPU`（sweat・spark・heart）、`manpuStart(id,ms)`・`manpuStop(id?)`、`drawManpu(now)`（60-frame.js で drawAvatar の直後）。位置は `avHead`（30-drawing.js の `avHeadSet`：立ち絵を描く変換から、いちばん上の真ん中・立ち絵の高さ・傾きを画面の座標で取る。プレースホルダーの絵でも取る。毎フレーム先に null にする）。大きさは立ち絵の高さに対する割合。
  - 草・ハート：`decoSpawn(kind)`・`drawDeco(now)`（drawTelops のあと、配信中の画面だけ）・`decoClear()`。同時に80まで。軽量モードでは数を減らす。
  - 画像の差し替え：`[data-deco-imgs]` の欄を `renderDecoImgs()` で作る。`installAsset('deco-…')` で保存（assetBlobs に入るので .live にも入る）。起動時の読み込みは 90-startup.js の一覧に `DECO_IMG_IDS`。
  - 25-telop.js より後に読まれるので、`renderTelopNow` から呼ぶ `decoBusy()` は `var decoReady` で準備前を判定する（let/const を準備前に触ると例外になる）。
- 表情：`cleanChar` の exprs に `manpu`（''・sweat・spark・heart）。`setExpr` で `manpuStop()` してから、その表情の漫符を出す。表情の設定の行に「この表情のときに出す漫符」。
- 歌い始め：11-songbook.js の sing の中で、`state.deco.sing!==false` なら `manpuStop()`・`decoClear()`。
- `state.deco`＝{n(1・3・5・8・12), sec(3・5・8), sing}。sanitize は telop の区画の前。
- 「テロップ・演出を消す」（telopClear）は、漫符・草・ハートも消す。
- テスト：zip に `t0112.js`（作者の保存データ、1100px・375px、54件）。確かめ用の八頭身の影絵で、頭の上に出る位置と絵の見た目を画像で確かめた（作者の実際の立ち絵では見ていない）。
- 確かめていないこと：作者の立ち絵（髪の毛先・アホ毛などで、いちばん上が頭のてっぺんと違う絵）での位置、OBS・実機、低スペック機での重さ。

## 2026-11-15 追記（STUDIO 0.10.13：漫符の量・大きさ・位置、汗の出方、草の跳ね方、文字を8つ）

- 作者の指摘：汗の出方が違う。参考は小学館「ちゃお」の漫符の記事（https://ciao.shogakukan.co.jp/topics/185813/）の5「顔の外にたくさんつける。とても焦る様子」に近いもの。しずくの先はキャラクターに向く。漫符の大きさ・程度を変えたい。バランスよく置いたとき漫符がほぼ見切れる。ハートは上のほうで、片方からでなく上へまんべんなく。草はテンポよく、かわいらしく跳ねる。乙女チックな文字を増やしたい。
- `26-deco.js`：
  - 頭の大きさのめやす `hu`＝立ち絵の高さ/7.5×大きさ。頭の中心＝てっぺんから hu×0.55 下＋位置（mx・my は hu に対する％）。
  - 汗：上半分の弧（少なめは右上だけ）に、頭の中心から hu×0.75 前後の距離で並べる。回転は `a-π/2`（しずくの絵の先＝上を頭の中心へ向ける）。
  - ハート：hu×1.3 の幅に均等に並べて、上へ。きらめき：頭の上で光の線、まわりに星。
  - `MANPU_AMT`（few・mid・many）。
  - はみ出し：弧のてっぺんが画面の上の外なら、並び全体を下へずらす（左右も同じ）。それでも外に出る部品は内側へ寄せる。
  - 草：周期 T（0.34〜0.42秒）ごとの放物線で跳ね、跳ぶたびに4分の1回る。
  - `state.deco` に msize（30〜300）・mamt・mx・my（−300〜300）・rsize（50〜200）。
- 25-telop.js：テロップの項目に `expr`（表情の id）・`mp`（漫符）。出すときに `setExpr` → `manpuStart(mp, 秒数)` の順（表情を切り替えると漫符が止まるため）。
- 50-scenes.js の SCENE_FONTS に8つ（hina・shippori・kurenaido・klee・yomogi・yusei・mochiy・zenmaru）。8つまとめて Google Fonts の css2 に問い合わせて、エラーにならないことを確かめた（それぞれの字形は見ていない）。
- テスト：zip に `t0113.js`（46件）。確かめ用の影絵で、汗の量3つ・ハート・きらめき・頭がはみ出したときの見た目を画像で確かめた。
- 確かめていないこと：作者の立ち絵での見え方、8つの文字が実際に読み込まれて表示されたときの見た目（テストの環境から Google Fonts に届かない）。

## 2026-11-15 追記（STUDIO 0.10.14：整頓。軽くする・効果音のタブの組み直し）

- 作者の希望：機能追加が重なったので整頓。軽量化（低スペックの PC・端末で動くこと）を何よりも優先し、過不足なくコードの調整と整理。見づらい箇所は UI を再設計。
- 測り方（zip に入れた道具）：`perf.js`（CPU を6倍遅くして、場面ごとの1コマの描画時間）、`prof.js`（どの関数に時間がかかっているか）、`shots.js`（画面を画像に残す）。`window.__otonohaPerf()`（60-frame.js。1コマの描画時間の平均・最大・コマ数。読むと0に戻る）。
- 分かったこと：ヘッドレスの Chromium では、時間の8割以上がブラウザの中（塗る処理）で、JavaScript の関数は小さい。その中で目立ったのが、`bgImage`（85-backgrounds.js）が画像のない背景について毎コマ IndexedDB を見に行くこと（テストの保存データは IndexedDB の中身がないので必ず起きる。作者の実機では画像があるので起きていないはず）、テロップの measureText、漫符のグラデーション作り。
- 直したこと：
  - 26-deco.js：`artSprite`（初めの絵を 160px のキャンバスに一度だけ描く。`decoPaint` は 180px までそれを貼る。それより大きいときだけ描く）。光の線は放射状のグラデーション1つ・1回の stroke。
  - 25-telop.js：`telopLay(t,now,k)`（文字・折り返し・幅を覚える。画面の大きさが変わったとき・0.7秒ごとに測り直す）。散らすは文字の大きさを1つにして g.scale（縦横同じ倍率）で大小を付ける。
  - 85-backgrounds.js：`bgMiss`（見つからなかった・読めなかった時刻。5秒は探し直さない。`ready` の前は探さない）。
- 見送ったこと：起動時に全キャラクターの画像を読む `loadAllChars` を「いまのキャラクターだけ」にする案。書き出し（.live）と表情の見本に全キャラクターの元データが要ること、切り替えた瞬間に絵が出ない危うさがあること、ブラウザは画像を描くときに展開するのでメモリの得が確かでないことから、今回は変えていない。設定の localStorage を分ける案も今回は触っていない。
- 画面：`#telopSec` を組み直し（`#telopFold`・`#telopBody`、`#telopKeep` は入力欄の右、`#decoGrass`・`#decoHeart`・`#telopNow`・`#telopClear` を1行、`#telopOpts` に `#telopTyped` と草・ハートの設定）。たたむ状態は localStorage `otonoha-telop-fold`。`#telopNow` は何も出ていないとき空。deck.css の 0.10.11〜0.10.13 で継ぎ足した部分を1つのまとまりに書き直した。
- テスト：t0111 を新しい置き場所に合わせ、たたむ・ひらくの2件を足した（58件）。

## 2026-11-15 追記（STUDIO 0.10.15：本番は押すものだけに）

- 作者の決まり：「本番」は基本的に配信・収録中に押すもの。設定は「設定」の画面（#settingsShell）へ。音のお品書き（効果音）はいちばんよく使うので、テロップより上。漫符はキャラクターごと・漫符ごとに大きさ・量・位置を持つ。草・ハートもそれぞれに数・大きさ・秒数を持つ。
- 画面：`#telopSec` は `#voiceGrid` の section の後ろ（効果音の下）。中身は `#telopIn`・`#telopShow`・`#telopGrid`（押すと出すだけ。空なら隠す）・`#decoGrass`・`#decoHeart`・`#telopNow`・`#telopClear`。`#manpuOpts`・`#telopOpts`・`#telopKeep`・`#telopFold`（と localStorage `otonoha-telop-fold`）は外した。
- 設定の画面：`.expr-edit` の後ろに `#decoSet`（`#mpKind`・`#manpuAmt`・`#manpuSize`・`#manpuY`・`#manpuX`・`#manpuTry`・`#manpuReset`・`#mpWho`、漫符の絵の差し替え、`#rcKind`・`#decoN`・`#decoSize`・`#decoSec`（`#decoSecLab`）・`#rcTry`・`#decoSing`、草・ハートの絵の差し替え、`#telopSetGrid`（押すと編集・＋で登録）・`#telopTyped`・`#telopEdit`）。
- データ：キャラクターに `mp`＝{sweat|spark|heart:{s(30〜300),a(few/mid/many),x,y(−300〜300)}}（cleanChar で点検。ないときは前の版の `state.deco` の msize・mamt・mx・my を使う＝`mpCfg(kind)`）。`state.deco.r`＝{grass:{n,s,sec},heart:{n,s,sec}}（sanitize で前の版の n・rsize・sec から作る。sec は 3・5・8・12）。草の sec は端から端までの秒数（速さ v＝(W+2sz)/sec、1つずつ ±15%）。
- `drawManpu` は漫符ごとに頭の大きさ・中心・はみ出しのずらしを計算する。`activateChar` で `renderManpuOpts()`（`decoReady` のあとだけ）。
- テスト：t0111（56件）・t0112（54件）・t0113（62件）を設定の画面での操作に合わせて直した。t092a はテロップがボイスの下になったことに合わせた。

## 2026-11-16 追記（STUDIO 0.10.16：秋・冬の絵をあとから読み込む／保存場所の開き直し）

- 作者の報告：iPad で読み込むと何も保存されていない状態で出ることがある（読み込み直すと直る）。iPhone で 1GB 近い .live が読み込めない。動画収録の保存が不安定かもしれない。機能が多く重い。
- `openDB`（00-basics.js）：`openDBOnce(ms)` を 4・6・8 秒で最大3回。遅れて開いた分は閉じる。開き直す前に `indexedDB.databases()` を呼ぶ（Safari で返事が止まる不具合の回避として知られる方法。効くかは実機で確かめていない）。映像側（90-startup.js）は db を最大22秒待つ（前は5秒）。お試し表示になったときの文言に「読み込み直すと直ることがある」。
- 秋・冬の絵：`source/autumn-art.json`（{snow:10,leaf:5,nut:5} の data URL）。build.py が `dev/autumn-art.json` に写し、公開では `Haishin/autumn-art.json` に置く（dev のものはリポジトリに入れない）。29-autumn-art.js の `autumnNeed()`（30-drawing.js の `effects` で秋・冬のときに呼ぶ）。失敗したら30秒は読み直さない。
- テスト：zip の run.sh が `autumn-art.json` も srv に写す。`t0116.js`（8件。秋・冬以外では読み込まない、1回だけ読む、最初の indexedDB.open が返事をしなくても起動する）。
- 1GB の .live・動画の保存は、まだ直していない（原因を実機で確かめられていない）。

## 2026-11-16 追記（STUDIO 0.11.0：配信（OBS）用 obs.html と収録用 rec.html を分ける）

- 作者の決定：収録系と配信（OBS）系を分ける。PC では OBS の機能しか使わない。2つを同じ PC で同時に開くことはない（古い低スペックの PC なので最低限しか開かない）。立ち絵の位置・番組・効果音・漫符などの設定とデータは、全部のページで引き継ぎたい（.live を読み込んだら全部のページに出てほしい）。使っていない：AI観客席・ボイス録り・PC での 3:4。低頻度で使う：画像生成AI用のプロンプトの欄（残す）。基本は歌枠ライバーで、OBS ではほぼ歌枠。歌枠とトークの分離は、あとで測って決める。
- 作り：同じ source から build.py が3つ作る（`TARGETS`）。index.html は全部入り（これまでどおり）。obs.html・rec.html は、使わない js を外し、外したファイルの関数のうちほかから呼ばれるものに何もしない代わり（stub）を置く。`OTONOHA_BUILD_TARGET`（最初の script の頭に入る）→ theme.js の `OTONOHA_TARGET`、`<html data-target>`。
  - obs.html が外すもの：audio/06-takes、visual/15-audience・16-voicerec・61-capture・62-videos。
  - rec.html が外すもの：visual/10-karaoke・11-songbook・19-sheet・19s-sheet-edit・15-audience・16-voicerec・23-kakeai。
  - 05-recording・08-video-export は、ほかから使う関数（download・updateStorage・micLive・rec など）が多いので、obs.html でも外していない。24-topics は sanitize が topicSanitize を呼ぶので外していない（外すと、そのページで保存したときにお題帳が消える）。12-apps・14-bridge は企画タブが使うので rec.html でも残す。
  - 画面：`data-not="obs"`・`data-not="rec"`（base.css で `html[data-target] [data-not~=…]{display:none}`）。12-pages.js の `savedApp`・`setApp` で、obs は配信だけ、rec は動画・音声だけ。86-deck.js の `DECK_PREP` は rec で plan だけ。40-motion-prompt.js：obs で aspect が x34 なら portrait。
  - 保存のキーは `OTONOHA_NS`（file: でなければ haishin-）で決まり、ページの名前には依らないので、3つのページで共有する。
- 外すファイルを増やすとき：ほかのファイルから呼ばれる関数・値を調べて stub を足す。sanitize から呼ぶ関数を持つファイルは外さない。`t0201.js`（分けたページをひととおり動かす、44件）と `t0200.js`（分けたページで保存しても、ほかの設定が変わらない、10件）を流す。
- テスト：run.sh は渡した index.html と同じ場所の obs.html・rec.html・autumn-art.json も srv に写す。
- 確かめていないこと：実機（iPhone で rec.html、低スペックの PC で obs.html）、obs.html から開く配信用ウインドウを OBS に取り込んだときの見え方。

## 2026-11-16 追記（STUDIO 0.11.1：部屋ごとの骨格・色・マイク2つの確かめ）

- 作者の決定：色（着せ替え）は全部屋で共有、部屋ごとに変えるのは外枠・見出しの飾り・背景の模様・看板だけ。ボタンや欄の形は全部屋同じ。部屋は3つ：配信処（OBS 系）＝ダイナーあるいは洋スイーツ、ポップ／パステル。純喫茶（音声・収録系）＝喫茶店、フードモチーフ、レトロ。甘味処（AI 系）＝和スイーツ、和風キュート。筋肉室のデザイン（ボルトの枠など。添付の「筋肉室ラジオ収録」第23版がオトノハの前身）は IP 色が強いので、甘味処のデザインへブラッシュアップする方向。ダイナーは着せ替えの色として足す。プリンアラモード系の色は配信処へ。
- 作り：theme.js に `LOOK_ROOMS`（部屋ごとの色の並び）と `LOOK_ROOM_OF_TARGET`（看板の上の部屋の名前。タブの名前にも付ける）。11-look.js は部屋ごとの見出し `.look-room` を付けて並べ、開いている部屋（OTONOHA_TARGET）を先に。色を6つ（macaron・cherrycola・mintshake・anmitsu・sakuramochi・kinako）。骨格は base.css の最後の `html[data-target="obs"]`・`html[data-target="rec"]`（`.room-plate`・body の背景・`.top`・`.top::after`・`.shell`・`.section-title h2::before`）。index.html（data-target なし）は前のまま。甘味処（target "ai"）の骨格はまだない。
- `Haishin/mic2.html`（新規・ビルドしない単独のページ）：getUserMedia で違う deviceId を2つ同時に開き、2本のメーターで別々に動くかを見る。iPhone では、機材をつなぐと入力が1つにまとまる可能性が高い（確かめていない）。
- 作者の情報：IRIAM・Prism Live Studio のつなぎ方（AG03 で混ぜる）では、口パクがオケにも反応する。Prism では口パクの反応する音量をオケより少し大きめにして対応していた。オトノハの中でオケを流すとずれるなら、AG03 で混ぜる。

## 2026-11-17 追記（STUDIO 0.11.2）

- タブ：`DECK_LIVE=['se','kikaku','chara','tools','all']`。'bgm' のデッキはなくし、保存されていた 'bgm' は 'se' へ。se のデッキで BGM・環境音も出す（deck.css の隠す決まりを削除）。`#telopSec` は最後の `section[data-panel="bgm"]` の後ろ。.deck-nav は5列（先頭だけ 1.5 倍の幅）。
- 漫符（26-deck の drawManpu）：0.10.13 の「画面の端で群ごとずらす」「部品ごとに収める」をやめた。原点は `cx0=mc.x/100*hu, cy0=hu*.55+mc.y/100*hu`。y の範囲は -600〜300。
- マスコットのキャラクターごとの控え：`m.pc[cid]` は `m.pos` と同じ形（向きごと、t 付き）。`activateChar` で前のキャラクターへ `mscCharStash`（いまの値を pos[向き] に入れてから pos を丸ごと写す）、新しいキャラクターへ `mscCharApply`（pc があれば pos を置き換え、いまの向きの値を当てる）。向きの切り替え（41-aspect-memory）には関わらない。sanitize は `aspectPosClean(v,'msc')` を使う。
- 動画の共有（62-videos）：1回目で `v.shareFile` を作り、2回目で await を挟まず `navigator.share`。NotAllowedError は案内の文。
- テロップ色 'look'：`telopColor(k)` が documentElement の --accent・--paper・--on-accent を読む。
- obs の水玉の背景を削除。
- テスト：t0117（新規）。t0100d はタブ5つ・se に bgm/env を含む、に更新。t0101・t0111・t092a も更新。全体 0 失敗。
- iPhone で2つのマイクは同時に開けない（作者が mic2.html で確かめた）。口パクとオケの分け方は未着手：案は「口パクの反応する音量をオケより上に」、オトノハの中でオケを流すときは「オケの音量に合わせて口パクの基準を上げ下げする」。
- 会話の枠で話すリオ：claude.ai のアーティファクト「彼岸リオ 会話室」（https://claude.ai/artifact/Depp5D4SePtjuCN6yp42J9）。sample（Claude に書かせる・API キー不要）、tts、dictation、db（data/users/<id>/rio-room に会話80件と設定）、assets（立ち絵）、user。ソースはこのリポジトリにはない（artifact 側）。

## 2026-11-18 追記（STUDIO 0.11.3）

- 歌うときの口パク：`js/visual/27-songth.js`（新規）。`state.songTh={on,db,mode}`（sanitize は karaFadeEnv の次）。`mouthTh()`＝on かつ（mode か karaSinging）なら max(threshold, db)。60-frame.js は threshold の代わりに `mouthTh()` を使い、`micDbNow` に毎フレームのマイクの dB を入れる（測る用）。測る＝5秒・100msごと・95パーセンタイル＋4dB。設定は「自動まばたき」の前の fieldset（data-not="rec"）、本番は `#songThBar`（表情タブの立ち絵の動きの上、on のときだけ）。`renderAll` 系（03-values）から `songThRender()`。テスト用に `window.__otonohaChars.mouthTh`。
- 掛け合いの「手元のAI」：`kkConn.via='local'`、`kkConn.local={url,max}`、`kkConn.model.local`（初めは qwen3:4b、http://localhost:11434、400）。`場所/v1/chat/completions`（末尾の / と /v1 は外す）、stream:false、system に人格、qwen3 系には末尾に /no_think。`<think>…</think>` を外す。3分で打ち切り。403・モデルなし・つながらないの案内文。手引き `dev/LOCAL_AI.md`。
- テスト：t0118（歌うときの口パク、28件）、t0119（手元のAI、まねで30件）。
- claude.ai の「彼岸リオ 会話室」（artifact）を 0.2 に：キャラクター切り替え（12人まで、会話はキャラクターごとに60件）、画像なしの名札表示、設定の欄（名前・名札の文字・一人称・呼び方・人物・口調・関係・してはいけないこと・話し方の例）、メモから設定の欄を作る（sample.json）、着せ替え8色（キャラクターごと）、書き出し・読み込み（オトノハの state.ai.chars の形も読める）、全キャラ共通の決まり。db は data/users/<id>/rio-room-v2 に D を JSON 文字列で。0.1（rio-room）の会話を引き継ぐ。会話室からは手元のAIは呼べない（artifact の CSP）。

## 2026-11-18 追記（STUDIO 0.11.4）

- バグ探し：ビルドした3ページで、JS が参照する id が HTML にあるか（動的に作るもの以外はすべてあった）、全タブ・全 details を開いた横はみ出し（なし）、コンソールのエラー（フォントの読み込み以外なし）を確かめた。
- `activateChar`：切り替え先の `mscCharApply` を quiet でも行う（名義の切り替え・削除のあと）。`activateProfile`：syncChar のあとに `mscCharStash(state.charId)`。`mscCharForget(cid)`（81-mascots）を2つの削除の流れで呼ぶ。
- `songThActive`：`OTONOHA_TARGET==='rec'` なら false。
- テスト：t0120（8件）。全体 0 失敗。
- 作者向けの手引き「キャラクター対話AIのためのLLM選びと応用の手引き（開発編）」を claude.ai の Docs に作った（https://claude.ai/artifact/Eg8QpVFHs2A3pXAuri1Dsb）。

## 2026-11-18 追記（STUDIO 0.11.5）

- 08-video-export.js：`scaledCanvas(src,w,h)`（半分ずつ縮める）を thumbUrl と drawCover で使う。thumbUrl の JPEG は .92。`pickVideoFormat`：latencyMode:'realtime' を外した。bitrate＝静止画（fps≦2）1080:2.5M・720:1.5M、動きあり 1080:5M・720:3M ×(0.5＋0.5×fps/30)。keyFrame は max(2, fps×2) コマごと。
- videoFps：10・15・24・30（normalize、初めの値 15）。
- 飾り：base.css の部屋の骨格から、obs の .top::after（縞）・h2::before（丸）・.top の影、rec の body 背景（格子）・.top::after（ふち飾り）・h2::before（ひし形）を削除。index.html の見出しの英字の番号 span を削除。
- テスト：t0121（13件）。全体の実行で t092a が2件落ちたが、単独で2回流すと 0 件（負荷の高いときの時間切れと見ている）。
- PNGTuber の動きと声付き掛け合いの設計の控え：dev/PNGTUBER_PLAN.md（作者の ChatGPT 相談の引き継ぎ文を精査したもの。作者の判断待ちの点あり）。

## 2026-11-18 追記（STUDIO 0.11.6）

- cfg.rec.videoShape（'square'｜'wide'、normalize あり）。`videoDims(size,shape)`＝wide なら [round(size×16/9), size]。drawCover・drawPlainCover は第4引数に高さ。drawEffectFrame は SW（幅）と S（高さ）を分け、横の広がりと数を幅に合わせる。pickVideoFormat(width,sr,forceWebm,fps,height)、横長は bitrate ×1.4。verifyMp4Audio も高さを渡す。
- 画面：#videoShape（「動画の形」）。renderCover で #coverPreview の比率を合わせる。演出のプレビューの canvas もベースの大きさに合わせる。
- テスト：t0122（16件。横長の動画を VideoEncoder＋Mux.webm で実際に作り、1920×1080 として読めるか）。全体 0 失敗。
- 作者の答え（2026-11-18）：掛け合いの収録は全部入りと OBS（パソコン）で。音声合成エンジンの条件は「作ったデータを商用利用できる・無料か買い切り・低スペックで動く」。PNGTuber の素材に、絵師さんの Live2D 用のパーツ分け PSD（AI 学習不可・Live2D に使ってよいもの）が使えるかを質問された（使ってよい範囲は絵師さんとの約束次第と回答）。

## 2026-11-20 追記（STUDIO 0.11.7）

- 作者の報告（iPhone のスクリーンショット）：セリフの文字の大きさを変えられない・見出しが小さい／マスコットの大きさが保持されない／自作アプリのキャラクターの置き場所がおかしい（真ん中にしか置けない）／ハートの漫符が出ない・設定の場所が異様な動き。
- 12-apps.js：`appCrop()`（右往左往を使うときだけ横の余白）、`appCharRect` の幅＝切り抜きの縦横比から（マスコットありは余白込み）。`state.appCSide`（'over'｜'side'、sanitize あり）。side のとき、ページ内は #appFrame の width/left を狭め、別ウインドウは body を 'side char left|right'。appCopy の「見えているか」は、キャラクターだけのときは枠（parentElement）で判定。
- 00-state.js：visibilitychange（hidden）と pagehide で、書く前の変更を saveNow。
- 41-aspect-memory.js：aspectRestore の換算は t===0 と控えなしだけ。印なし（0.10.4 まで）はそのまま。
- 26-deco.js：ハートの drop（入りきらない分だけ下げる）と wide（左右へ広げる）を毎フレームまとめて決める。つまみの input で mpPeek（0.9秒に1回まで、2.2秒出す）。テスト用に __otonohaChars.head。
- 13-plays.js・24-topics.js・17-slot.js：`state.cardScale`（85・100・120・140・160）。見出しの札・名前の行・スロットの札を大きく。
- テスト：t0123（21件）。t0113 はつまみのあとに見本の漫符が消えるのを待つ形に、t0105 は印なしの控えをそのまま戻す形に直した。全体 0 失敗。
- 作者の言う「設定場所が異様な動き」が何を指すかは、特定できていない（漫符の位置のつまみの範囲が広い・つまみを動かしても舞台が見えていないと結果が分からない、のどちらか、と推測）。

## 2026-11-20 追記（STUDIO 0.11.8）

- 依頼：作者が ChatGPT で作った改修依頼（Otonoha_0.11.7_Claude_1.txt）。漫符の描き替え・根拠のある整理・試写の表示。デザイン見本の画像は、ChatGPT 側で生成できず届いていない。文章の指定（青いしずく＋白い反射、淡金の四芒星、ローズピンク＋細い光沢）で描いた。
- 26-deco.js：artDrop・artStar を描き替え、漫符のハートは artMHeart（新規）。ふわふわのハート（deco-heart）は artHeart のまま（light 引数は使う所がなくなったので外した）。外周 ±0.46・ふち一段濃い色。スプライトは初回だけ（artSprite）。
- manpuStart(id,ms,trial)：設定の「試しに出す」とつまみの見本だけ trial。renderManpuBar で #mpTrialNote（role=status）に「〜を試し表示中です。配信画面に出ています（OBS 用のウインドウ・動画の収録にも映ります）」。本番ボタン・表情・テロップからの漫符は trial なし。
- 整理：11-songbook.js の sessText・descText（定義のみ。build.py の stub・保存データ・HTML からも参照なし）を削除。
- run.sh（テスト）：各テストの終了コードを見る（124＝時間切れ、ほかの 0 以外＝途中終了をエラーに数える）。PASS/FAIL の行がないテスト（t0100p）には「出力を目で見る」と付ける。最後に合計が 0 でなければ 0 以外で終わる。
- テスト：t0124（24件）。全体 0 失敗・時間切れなし。t0100p は表示だけのテストで、出力を目で見て true 3つ（はじめは出ていない／重くすると知らせ／軽くすると 15fps・軽量モード）。

## 2026-11-22 追記（STUDIO 0.11.9）

- 作者の報告（iPad）：漫符のハートが途中で止まる（画面外へ抜けてよい）／✧の置き方が不自然（大きさ・位置・角度をばらばらに）／ルーレットの1文字の項目が小さすぎる／歌枠管理シートの更新に合わせた要望7件（略称・新しいチャンネルの検索・配信先ごとの音源・ドライブの音源・歌詞ページ・セトリの音源をまとめて開く・ラベルと歌枠ガチャ）。
- 26-deco.js：ハートの drop・wide を外した。ハートは hx＝左右に ±(0.6〜1.0)hu、ly＝cy0−0.15hu−t×heartRun（heartRun＝max(2.2hu, 頭のy＋1.6hu)。直線で、止まらない）。ハートだけ終わりのフェードなし。きらめきは ray（放射の線）を外し、角度 −195〜15°・半径 p.r 1.1〜1.9・大きさ 0.12〜0.40・回転 0〜90°・出る時刻と寿命も乱数。近すぎる（正規化で 0.42 未満）ときだけ最大10回置き直す。大きさに小さなまたたき（p.tw）。
- 13-plays.js：drawWheel の文字の大きさ＝min(R×0.34, 扇の長さに収まる大きさ, 文字の中ほどでの扇の幅×0.78) を3回まわして決める。最小 14px 相当。
- 11g-songdest.js（新規。build.py の rec の exclude に追加）。他のファイルから先に呼ばれるので関数宣言だけ（定数は置かない。gachaTimer は var）。state.okeDest（''｜yt｜iriam｜l17、sanitize あり）。曲に org・lu、音源に pv{yt,mon,oth}（sanitize あり）。sheetCacheSet が provs に ab・yt・mon・oth、labelInfo（name,group,mark）を持ち、sheetDetailApply・karaMergeProvs を呼ぶ。karaMergeProvs は localStorage 'otonoha-kara-offered' に一度足した名前を覚える。歌枠ガチャの設定は localStorage 'otonoha-gacha'。
- Apps Script 版5（dev/otonoha-sheet.gs・19-sheet.js の SHEET_GAS）：FIELDS_ の提供者に ab:'略称'、setup で提供者タブに略称の列を足す。19-sheet.js は SHEET_NEED=4（配信ログの機能の判定はそのまま）、SHEET_NOW=5（案内の文言だけ）。
- 作者のシート（MEL-TUNE 直下の「歌枠管理シート」）：「提供者」タブの L 列に見出し「略称（セトリ表示用・空欄なら自動）」と、Hiro・歌っちゃ王・BOX・カラオケ音源ch・Dagger Hearts を書いた（ほかの行は空欄）。作者の Apps Script はまだ版4のはずなので、略称の列が読み込まれるのは版5へ入れ替えたあと。
- テスト：t0125（漫符・ルーレット・歌枠ノート）。
- 作者の指摘（同日、PC の狭い窓）：セトリの行がばらばらで見づらい（1行か2行で形を固定してほしい）／歌詞はシートに歌詞URLがあるときだけ、絵文字だけでよい／ガチャの見出しの「でたらめに」「抜き出す」が美しくない。→ セトリ（#songList・#deckSongList）を grid に（狭いとき "sing name name" / "okes okes acts"、container が 760px 以上で1行）。曲名は1行で省略（title に全体）。音源のボタンは 8.8em 固定、📁・🗒️ は .sb-icon（2.5em）。🗒️ は r.lu があるときだけ（歌ネット検索の代わりは外した）。見出しは「🎲 歌枠ガチャ（ラベルでしぼってランダムで1曲・ラベルから選出）」。お題帳の「くじ引きにする」の説明も「ランダムに1つ」に。

## 2026-11-24 追記（STUDIO 0.11.10・軽量化）

- 作者の依頼：パーツ可動立ち絵（ChatGPT の設計依頼書と作画マニュアル）の設計の回答のあと、「本当に低スペックのノートPCでも動くレベルに。これまでの画面描画も軽量化できるなら」。パーツ可動はまだ実装していない（設計の回答のみ。作者の採用判断待ち）。
- 測り方：Playwright の chromium を --disable-gpu、CDP で CPU を6分の1、作者のデータ（縦長 720×1280・30fps）、Performance.getMetrics の TaskDuration（10秒）。描画の JS は1コマ約3〜4ms（6分の1の CPU で）、ScriptDuration は1割。負荷の大半は (program)＝ページの合成で、#studioCanvas を見えなくすると 94%→24%。opacity:0 なら描画を省き、押す操作は受けたまま。
- 70-effects-perf.js liteMirror：軽量モードで #studioCanvasLite（見えている大きさ×min(1.5,dpr)）へ125msごとに写す。CSS body[data-light] #studioCanvas{opacity:0}。配信用ウインドウ・アプリ表示・captureStream は本体のまま。
- 02-mic.js drawMeter・60-frame.js の状態表示：値が変わったときだけ書き換える（meterLast・uiLast）。音声収録の画面で 84%→7%。
- テスト：t0126。

## 2026-11-26 追記（STUDIO 0.11.11）

- 作者の報告「口パクしなくなった」は、作者側でマスコットに音声が設定されていたため（不具合ではなかった。コードは変えていない）。
- theme.js：LOOK_PRESETS に yk_ou・yk_enma・yk_shiki・yk_kou・yk_ten・yk_ryoku・yk_tei・yk_ai、LOOK_ROOMS に yukimi（雪見おとの色）。作者の衣装の段階（初期 雪の王＝黒、閻魔系アイドル＝青、紫鬼＝紫、2周年 紅王＝紅・中華ゴシック、3周年 天王＝白、4周年 緑雪王＝緑、5周年 雪魔帝王＝黒・完成、6周年 愛王＝橙）と、作者の添付の背景・武器の色から決めた。accent と paper、accent と文字のコントラスト比はどれも4.5以上。

## 2026-11-29 追記（STUDIO 0.11.12）

- 作者は Linux 環境から。Linux に Ollama を入れたので、オトノハ（リオと掛け合いの「手元のAI」）とつなげたい、設定方法と Ollama 開発の解説がほしい、という依頼。
- 23-kakeai.js：kkLocalFetchOpt（localhost 等へは targetAddressSpace:'loopback'、私設の IP・.local へは 'local'。Chrome の Local Network Access）、kkIsOllama（:11434）のとき reasoning_effort:'none'、「入っているモデルを読み込む」（#kkLocalList → /v1/models → #kkModelsLocal、入っていなければ最初のモデルへ替える）、net エラーの文に Linux の確かめ方。
- 手引き：LOCAL_AI.md に「Linux で Ollama を使う場合」（systemctl edit ollama・daemon-reload・restart・systemctl show・curl -H Origin で Access-Control-Allow-Origin を確かめる・journalctl・ollama ps）。OLLAMA_DEV.md を新規（仕組み・API 3種・オトノハが送るもの・Modelfile・環境変数の表・確かめ方・安全）。
- テスト：t0119 に reasoning_effort（11434 だけ）と「入っているモデルを読み込む」を足した。実際の HTTP のまね（11434 で CORS を絞ったもの）でも、読み込み・つながるか試す、が通ることを確かめた。

## 2026-11-29 追記（STUDIO 0.11.13）

- 作者の Linux（Core i7 の古い機・メモリ 7.6GiB・GPU なしで 100% CPU）の Ollama＋qwen3:4b で「3分たっても返事がありませんでした」。依頼文は約870字と短いので、CPU の生成の遅さで3分を超えたと見た。配信は別のパソコンで行い、Linux 機は家の中の AI 係にする方向（OLLAMA_HOST=0.0.0.0:11434、OLLAMA_KEEP_ALIVE=30m を origins.conf に入れる手順を案内）。
- 23-kakeai.js：kkCallLocal（stream:true、SSE を読み、delta.content をつなぐ。delta.reasoning・reasoning_content と閉じていない <think> は「考え中」として数える。event-stream でない返事はまとめて受け取る）。書き始めるまで5分・途中で90秒届かない・全体10分で打ち切り（timeout_first・timeout_idle・timeout）。kkProgText で経過の秒数・字数を #kkInfo・#kkConnInfo に出し、終わったら kkLastLocal の秒数・字数を出す。
- テスト：t0119（40件）に stream の確認と SSE の受け取りを足した。実際の HTTP で、1.5秒ごとに少しずつ送るまねでも、途中経過の表示と最後の字幕を確かめた。

## 2026-11-30 追記（STUDIO 0.11.14）

- 作者の報告：rec.html で PNGTuber 動画を「高画質」「最高画質」で撮っても、絵がぐちゃぐちゃに崩れ、2本ボツになった。昨日は普通に撮れていた。端末は Android の GALAXY。作者はかなり疲れている（「ぎりぎりの精神状態で何とか明るく撮ったのに」）。
- 見立て：Android Chrome の MediaRecorder＋canvas.captureStream の既知の問題（大きめの canvas で崩れる・止まる）。チヅルさんの保存データは MP4・16Mbps・30fps・縦長 720×1280。
- 61v-webcodecs.js（新規）：VcRecorder。VideoEncoder（VP9 → VP8、Android は prefer-software を先に、bitrateMode:variable・latencyMode:quality、2秒ごとのキーフレーム、encodeQueueSize>4 でコマを見送り、3秒分たまったら 15fps を勧める）。音は videoDest の音を MediaStreamTrackProcessor → AudioEncoder（opus 192k、サンプル数から時刻）。EBML を自分で書く（Segment は大きさ不明、キーフレームごとの Cluster、Info に 11バイトの Void を置き、vcPatchDur で Duration を書き込む）。60-frame.js の描き終わりで vcFrame(now)。
- 61-capture.js：vcWant()（state.vidEngine：auto＝Android だけ／webcodecs／mediarecorder）で切り替え。止めたときの rec.durMs を目録の dur に入れ、62-videos.js の videoBlob で vcPatchDur。index.html の「収録の設定」に #vidEngine。
- テスト：t0127（Android の UA で自動→WebM・VP9・Opus・長さ・30/15fps・ffmpeg で最後まで読める、PC の自動はブラウザ標準）。本物の GALAXY では未確認。

## 2026-12-02 追記（STUDIO 0.11.15）

- 作者の報告「マスコットのサイズ保持ができていない、毎回保存し直し」。1ページ内ではキャラ別・向き別（m.pos[aspect]・m.pc[cid]）に正しく残る（t0128 の1つめ）。原因は同じブラウザの別ページ（obs/rec/別タブ）が古い state を持ったまま save() し、新しい値を上書きしていたこと（t0128 の2つめで再現→修正）。
- 90-startup.js adoptSaved：storage イベントで KEY_S を取り込み（sanitize＋migrateState、applyAspect・activateChar・各 render、足りないマスコット画像は getAsset から入れる）。stateAdopting 中は save() しない。自分の保存待ち（saveTm）中は取り込まない。収録中は adoptLater に置き、終わってから。
- 音：00-basics.js cfgAdopting、13-minibar.js で KEY を取り込み（persistTm 中は見送り）。
- OBS のブラウザソースは別の保存場所なので届かない（従来どおり）。
- 本番の企画タブ：index.html の並びを deckSet → ponBar → kkLive → topicHand → pon-opts に。18-pon.js PON_GROUPS はくじ（slot・wheel・dice）を先頭に。deck.css .deck-setlist に max-height:min(44vh,440px)＋overflow-y:auto、11-songbook.js renderDeckSet で li.now を欄の中で見える位置へ。
- 整理：audio 09-board.js の save() を saveBoard() に改名（visual の save と同名だった）。86-deck.js sideSticky の matchMedia を使い回し、--side-h は値が変わったときだけ書く（ResizeObserver で毎秒数回走っていた）。字下げ5か所。未使用の関数・CSS は静的な洗い出しでは見つからず（spread で使われているものを誤検出しやすいので注意）。
- テスト：t0128（キャラ×向きの保持、別ページを開いたままの上書き）、t0129（企画タブの並び・長いセトリ・ルーレット）。t0105 はくじの組が先頭になった期待値に。

## 2026-12-02 追記（STUDIO 0.11.16）

- 作者の依頼：MediaRecorder の動画は長さが欠けていたり WebM だったりで、X に上げると3秒ほどで途切れる。ffmpeg.wasm で、録り終えたら必ず X 互換の MP4（libx264・AAC・yuv420p・-movflags +faststart）にしてからダウンロードさせる。
- 62x-xmp4.js（新規、obs は除外）：@ffmpeg/core 0.12.10（1スレッド・UMD）を jsDelivr→unpkg の順で、自前の classic Worker（Blob URL）から importScripts。createFFmpegCore({mainScriptUrlOrBlob: coreURL#btoa({wasmURL})})（@ffmpeg/ffmpeg 0.12 の worker と同じ渡し方）。入力は WORKERFS で mount（使えない版なら FileReaderSync で writeFile）。exec → ret → reset → readFile('/out.mp4')。
- 指示：fps=<収録fps>,scale（横長1920×1200・縦長1200×1900に収める・偶数・out_range=tv）,setsar=1／libx264 veryfast（速さ優先は ultrafast）crf21 maxrate10M high 4.1 yuv420p color_range tv g=fps*2／aac 160k 2ch 48k／+faststart。
- 進み具合は log の Duration と time= から（入力に長さがないときは目録の dur か rt＝収録の経過ミリ秒。61-capture.js capT0）。
- 収録の直後（addVideoRow・addVideoParts）は xmAuto(v) が真なら元の自動ダウンロードをしない。終わったら xmSave（_X.mp4）。失敗・読み込めないときは元の動画を vidDownload。収録が始まったら Worker を terminate して pause、終わったら最初から。キューが空になったら Worker を捨てる（wasm のメモリを返す）。
- state.vidX（veryfast／ultrafast／off、初期値 veryfast）、#vidX。v.x（X用 Blob、メモリだけ）、v.xs（wait／load／run／pause／fail）。
- テスト：t0130。ffmpeg.wasm は CDN にあるため、このサンドボックスからは取れない（npm・CDN とも届かない）。テストは同じ API 形のまね（xm/fakecore.js）を route で差し替え、中身は本物の ffmpeg を同じ引数で動かす（xm/server.js、8792）。本物の ffmpeg.wasm での読み込み・速度・メモリは未確認。
- 参考：Playwright の Chromium（Linux）のブラウザ標準 MP4 は、VP9＋Opus の fragmented MP4（moof あり）だった。

## 2026-12-03 追記（STUDIO 0.11.17）

- 作者の判断：配布時に揉めたくないので ffmpeg.wasm（GPL の libx264 を含む）はやめる（案B）。62x-xmp4.js・#vidX・state.vidX・行の X用MP4ボタン・capT0／rt を削除。t0130 と xm/ も削除。
- 61w-mp4.js（新規、obs は除外）：Mp4Recorder（VcRecorder を継承。frame・pumpAudio・stop を借りる）。VideoEncoder H.264（avc1.640028→4d0028→42e028→640032、avc:{format:'avc'}）＋AudioEncoder AAC（mp4a.40.2、48k→44.1k、2ch、160kbps）。収録中は fragmented MP4（ftyp に目印 'otnh'＋moov/mvex、キーフレームごとに moof＋mdat、tfdt v1・trun 0x701、映像 90kHz・音はサンプル数）を ondataavailable に出す＝途中保存がそのまま使える。
- mp4Faststart(blob)：目印のある MP4 だけ、moof を読んで stts/stss/stsc/stsz/stco（4GB 超は co64）を作り、ftyp＋moov＋mdat＋元 Blob の slice を並べる（データは読み込まない）。62-videos.js videoBlob と 61-capture.js の非永続の経路で使う。
- m4Probe(w,h,bitrate,fps,allowHw)：AAC と H.264 の isConfigSupported。61-capture.js で vidEngine が auto／xmp4 のとき収録開始時に await。auto の Android は prefer-software だけ。使えなければ従来（Android は VP9 WebM、ほかは MediaRecorder）。xmp4 で使えないときは理由を toast。
- テスト t0131：デスクトップ Linux の Chromium に AAC の圧縮部品がないため、本物の ffmpeg で作った AAC（LC・48k・2ch）のコマを出す AudioEncoder のまね（m4/fakeaac.js・m4/aac.json）を入れ、映像は本物の H.264。ffprobe／ffmpeg で h264・aac LC・長さ・ftyp,moov,mdat（moof なし）・最後まで読めることを確認。取り戻し、AAC なし、obs も。
- 未確認：実機（Windows・Mac・Android の Chrome、Safari 26+）の AAC・H.264 部品での収録。Galaxy でソフトウェアの H.264 が使えるか。出力の色の範囲が full（ffprobe で yuvj420p）になる件は、この環境の H.264 部品のふるまいで、X での扱いは未確認。

## 2026-12-05 追記（STUDIO 0.11.18）

- 作者の報告：歌枠管理シートの音源タブから歌っちゃ王の購入音源を消したのに、オトノハに出続ける（曲リストで消して YouTube を登録し直しても戻る）。シートの音源タブには、歌っちゃ王の「購入音源」の行はもうない（Hiro様の購入音源 11行・依頼制作 3行は残っている）ことを確かめた。
- 原因：sheetImport は srcAdd（足すだけ・空の項目だけ埋める）で、シートから消えた音源を外さず、直した値も入れなかった。sheetDetailApply も f を空にしなかった。
- 11g-songdest.js：sheetSrcSync(songs,srcs)（シートにある曲の音源のうち、sh の印か kind・f のある＝シートから来た音源で、いまのシートにないものを外す。srcs が空なら何もしない）、sheetSrcUpdate（同じ音源の中身をシートに合わせる）。sheetDetailApply（起動後の sheetWarm）でも sheetSrcSync、f を空にもする。シートと照合できた音源に sh:1。
- 19-sheet.js：sheetImport(songs,srcs,sync)。「シートから読み込む」（op=read）は sync。貼り付けの読み込みは従来どおり足すだけ。
- 01-sanitize.js：音源の sh:1 を残す。
- テスト：t0132（11件）。

## 2026-12-05 追記（STUDIO 0.11.19）

- 作者の依頼：配信前に、セトリに登録している動画URLや使用チャンネルをコピーしたい（使う前に概要欄に貼っておく必要があるチャンネルがある）。
- 11g-songdest.js：setlistSrcPick（useSrc→配信先で使える YouTube→使える音源→1つだけ）、chanUrl（provUrl→karaList）、setlistSrcParts、setlistSrcCopy('all'|'chan'|'url')。index.html のセトリの下に #songSrcCopy・#songChanCopy・#songUrlCopy・#songSrcInfo。'all' は state.desc（srcHead・pm・sm・sama）の書き方で、チャンネル URL は purl に関わらず付ける。
- 11-songbook.js descParts：種類が「自作」で始まる音源は使用音源に載せない（シートの音源タブの説明に合わせた）。
- テスト：t0133（10件）。

## 2026-12-05 追記（STUDIO 0.11.20・Apps Script 版6）

- 作者の報告：オトノハから何度消しても、購入音源の 📁 がなくならない。シートの「編集の記録」で原因を確かめた：17:49 にオトノハが歌っちゃ王の購入音源7行を「足した」（シートで消したものを曲リストの編集・保存で足し直し）、18:06 に紅蓮華の購入音源の行を URL・名前だけ YouTube に「直した」（種類・f が残る）。
- 19s-sheet-edit.js sxPlanSong：prev を並び順（bsrcs[i]）で決めない。外した音源は srcdel（版6のときだけ on。版5は toast で知らせる）。編集前からあったシート由来の音源がシートにないときは足さず曲リストから外す（stale）。曲リストで f を外したら srcset で f=''。sxRun に srcdel（sxCall('del')、SX.data.srcs から外し r を詰める）。sxAutoPush は sxFetch(true)（曲リストへ写さない）→ 書いたあと sheetCacheSet(SX.data)。
- 11-songbook.js srcRowUI：「📁 を外す」（o.noF → f=''）。
- otonoha-sheet.gs 版6：del_（「音源」タブだけ。曲・音源名・URL が読んだときと同じ行だけ消す。編集の記録に「消した」）。19-sheet.js の SHEET_GAS を差し替え、SHEET_NOW=6。
- テスト：t0134（gas/mock6.js、8793。リポジトリの otonoha-sheet.gs をそのまま動かす）。

## 2026-12-05 追記（STUDIO 0.11.21）

- 作者の依頼：登録できる背景画像を各名義20枚までに。85-backgrounds.js BG_MAX=20、01-sanitize.js の bgs の slice(0,20)、index.html の見出し。名義×向きごとの数え方は変えていない。テスト t0135。

## 2026-12-05 追記（STUDIO 0.11.22）

- 作者の依頼：整理（未使用のタグ・コードを削除・整形、低スペック最優先）、低いフレームレートでも滑らかに、歌枠ノートを一目で分かるUIに。
- 削除：index.html の emojiTabsModal・bgmTabsModal・textTabsModal と editEmojiTabs・editTextTabs・editBgmTabs（hidden のまま外す処理がなかった）、09-board.js の tabEditor、base.css の category-list・category-note・category-line・tab-move・rowflash。関数・CSS クラス・state の項目の静的な洗い出しでは、ほかの未使用なし。整形（字下げの全面的な書き直し）はしていない（差分が大きくなり壊れやすいため）。esbuild での縮小も、作者が書き出した HTML を ChatGPT に見せる流れがあるため入れていない。
- 60-frame.js：fpsNow（実際のコマ数の移動平均、設定 fps が上限）、animMs(ms)＝max(ms, 4コマ)、hzCap(hz)＝min(hz, fpsNow/4, 下限1.5)。dt の上限 .08→.25（10fps で演出が遅れていた）。flapLen は 1.5コマ以上、まばたきは 1.2コマ以上。30-drawing.js：dtp 上限 .1→.25、talk hop/sway・iya に hzCap。81-mascots.js の跳ね、25-telop・26-deco・13-plays・24-topics・15-audience の出入りに animMs。
- 歌枠ノート：index.html に sb-flow-box（使い方を畳む）、sbJump（#sbH1〜5 へ）、songCount、sb-tools（配信の前に／セトリ）、sb-legend。11-songbook.js：セトリに .sb-no、曲数、空のときボタン無効、曲リストは REP_PAGE=40 ずつ（探す言葉・並びが変わったら40に戻す）。studio.css にまとめて。
- テスト：t0136。

## 2026-12-09 追記（STUDIO 0.11.23）

- 作者の依頼：設定で、名義ごとの配信背景の並び順を入れ替えたい。85-backgrounds.js：bgMoveTo(id,to)（いまの名義・いまの向きの p.bgs[aspect] の中で動かす）、#bgFirst・#bgPrev・#bgNext・#bgLast と #bgPos（bgEdit の中）、.bg-item に HTML5 のドラッグ（落とした画像の前へ）。studio.css に .dragging・.drop-to・.bg-order。テスト t0137。

## 2026-12-09 追記（STUDIO 0.11.24）

- 作者の報告：Umareru Negai（ウタ・アリィ）に Hiro さんの女性キー・男性キーの YouTube を登録しても、何度もエラーになる。
- 原因（編集の記録で確認）：曲名の欄にカラオケ動画のタイトルが丸ごと入った曲（アーティスト空、選択用キー「動画タイトル／」）が先にでき、Hiro さんの女性キー（原曲キー）動画 Mfv3kJo-8m0 がその曲に付いた。そのあと本当の曲「Umareru Negai ～生まれる願い～／ウタ・アリィ」に同じ動画を同じ名前（動画タイトル）で足すと、Apps Script の save_ が「同じ名前の音源がもうあります」で断る（音源名は重ねられない）。保存のたびに再送されるので、毎回エラー。19:33 には動画タイトルの曲がもう一度シートに足されていた。
- 11-songbook.js：sbTitleGuard（songAdd・repAdd の前。アーティスト空で【】・カラオケ等を含む曲名を「曲名 / アーティスト」に分けて止める）。
- 19s-sheet-edit.js の sxPlanSong：足す音源と同じ名前の音源、またはアーティスト空の曲に付いた同じ動画が別の曲にあれば、kind:'srcset' f={s:sk,(kk)} で移す（sxSyncSrc が曲リスト側も移す）。sk の印がある曲がシートにないときは kind:'gone' を返し、sxAutoPush はお知らせして書かない。
- シートの手直し（2026-12-09、控え「控え 2026/12/09 曲／音源（Umareru Negai を直す前）」を隠しタブで作成）：音源 321 行目の曲を本当の曲へ、キーの区分を女性キーに。曲タブの動画タイトルの行（56行目）を削除。オトノハの曲リストに残った動画タイトルの曲は、作者が「削除」で消す。
- テスト：t0138（gas/mock6u.js、8794番）。前の版では 6件が落ちることを確認済み。

## 2026-12-13 追記（STUDIO 0.12.0：3D の立ち絵・VRM、3d.html）

- 作者の依頼：VRM（3D）をオトノハで動かしたい。システムが重くなるなら 3d.html のように分ける。SNS の比率でも撮りたい。いずれ OBS の歌枠でも。VRoid の衣装（購入したクリスマス衣装など）で着替えたい。カメラの顔認識は最初から欲しい（重ければ口パク）。配信と収録の両方。作者の VRM は VRoid で依頼したもの（表情の度合いは調整済み、権利はクリア済み、と作者）。
- 形：build.py に '3d.html'（全部入り＋ONLY_3D の js/visual/31-vrm.js、<head> に HEAD_3D の importmap）。ほかの3ページは 31-vrm.js を外す。HTML の 3D の欄は data-only="3d"（base.css で 3d 以外では隠す）。theme.js の LOOK_ROOM_OF_TARGET に '3d'（人形座）。
- 部品：Haishin/vendor/three（r186：three.module.js・three.core.js・addons の GLTFLoader・BufferGeometryUtils・SkeletonUtils）、Haishin/vendor/three-vrm（3.6.1 の three-vrm.module.min.js）。どちらも MIT、中身は変えていない（vendor/README.md）。顔の読み取りは MediaPipe Tasks Vision 0.10.35（jsdelivr）と face_landmarker.task（storage.googleapis.com）を使うときに読む。1.x の README には「API の利用状況を Google に送る・利用者の同意は開発者の責任」とあり、0.10.35 の README には記載がない（送らないことは確かめていない）。版を上げるときは、この点を作者に伝えること。
- 描き方：drawAvatar の頭で vrmFrame(now,talking,blink)。WebGL（alpha・premultiplied、antialias なし）に W:H の比で描き（細かさ 50/75/100%）、g.drawImage(cv,0,0,W,H)。読み込み中は何も描かず、読めなかったときは false を返していつもの立ち絵。avHead は頭のてっぺんと足もとを射影して入れる（漫符が使う）。
- 位置：カメラは固定（視野角 20°、距離 4）。state.vrm.pos[向き]={x,y,size,turn}（x：横幅の％、y：足もとの高さ＝画面の高さの％、size：全身が画面の 0.9 に入る大きさを 100）。はじめは「腰から上」。プリセットは高さで合わせ、縦長では横幅（身長×0.5）にも収める。
- 姿勢：正規化した骨（getNormalizedBoneNode）に spine・chest・neck・head・腕（下ろす角度 state.vrm.arm）。VRM 0.x は rotateVRM0 し、x と z の符号を反対に（three-vrm-animation と同じ）。更新は VRM.update を分けて呼ぶ（揺れものは state.vrm.spring のときだけ）。
- 顔：detectForVideo（決めた回数ごと）。変換行列を YXZ のオイラー角に。鏡（cam.mirror）のとき yaw・roll の符号、左右の目、目線の左右を入れ替える。上下が逆なら cam.flipV。正面は cam.zero を引く。blendshape → blinkLeft/Right（eyeLink：差が 0.35 未満なら平均）、aa・ih・ou・ee・oh（jawOpen・mouthFunnel・mouthPucker・mouthSmile・mouthStretch から）。口は cam.mouth（both のときは、声の大きさ×0.8 が カメラの「あ＋お」より大きければマイクの口パク）。顔が 0.7 秒見えなければ、正面の小さな揺れとまばたき（いつもの blink）に戻る。
- カメラの映像は、読み取りのために body の隅に 2px・ほぼ透明で置く（display:none や閉じた details の中だと、ブラウザが絵を進めないことがあるため）。「カメラの映像をここに小さく出す」のときだけ右下に出す（反転しない）。
- 設定：state.vrm（01-sanitize.js の vrmClean。全ページの sanitize が通すので、index.html で保存しても消えない。tests/checks.cjs の取り出す関数に vrmClean を足した）。VRM の実体は IndexedDB の assets 'vrm:<id>'。.live には入らない。モデルごとに meta（名前・作者・VRM の版・利用条件の短い言葉）を控える。
- テスト：t0139（pixiv の見本 VRM1_Constraint_Twist_Sample.vrm を tests の vrm/ に。swiftshader の WebGL。顔の読み取りは window.__vrmFakeFace でまねる。26件）。run.sh は 3d.html と ../vendor を srv へ写す。
- 未確認：作者の VRM（VRoid、VRM 0.x か 1.0 か）での見た目と腕・頭の向き（VRM 0.x の見本がなく、0.x の符号は three-vrm の扱いに合わせただけ）、本物のカメラ・MediaPipe での向きの符号・左右の目の対応、低スペック機・OBS での重さと見え方、Android・iPhone での WebGL と読み取り。

## 2026-12-13 追記（STUDIO 0.12.1：3d.html を VRM とマスコットだけに、位置・口の直し）

- 作者の依頼と報告：3d.html から PNGTuber の機能をなくす。上下の値がめちゃくちゃで、開き直すとリセットされる。設定の VRM の欄ではプレビューが見切れて使えない。表情（口の開き）の反応を調整したい。カメラだけでも口がぱくぱくする。
- PNG を隠す：base.css に html[data-target="3d"] [data-not~="3d"]。exprBar・char-bar・songThBar・motion-bar・quickTune、設定のキャラクターの一覧・道具・名前・studioSlots・表情差分・話すときの動き・呼吸・余白・口を閉じるまで・口の動き・位置サイズ。vrmFrame は 3d では常に true（VRM がなければ何も描かない。avHead・V.box は null）。vrmOn（立ち絵を 3D にする）はなくした（vrmClean は on:true）。83-tuning-drag.js：3d では PNG の立ち絵を当たり判定にせず、vrmHit で VRM をつかむ（target 'vrm'、vrmPosSet）。
- 位置が戻る原因（Playwright で再現）：3d.html で位置を変えたあと、別のタブの index.html が保存すると、90-startup.js の adoptSaved が「saveTm があるあいだは取り込まない」ため、そのタブの古い state.vrm で上書きしていた。3D の設定を localStorage の 'otonoha-vrm-v1'（31-vrm.js の VRM_LS・vrmSave）へ移した。初回だけ state.vrm から読む。31-vrm.js の中で save() を vrmSave() に置き換えたとき、g.save()（canvas）まで置き換えて動かなくなったので戻した（正規表現での一括置換に注意）。
- pos は v:2。y は頭のてっぺんの位置（画面の上から％、-60〜120）。v:2 でないもの（0.12.0 の足もとの高さ）は読み捨てる。
- 設定の 3D の欄（#vrmPanel）を、#studioSettings の aside（.char-panel の前）へ移した。.ss-prev が sticky なので、プレビューを見ながら合わせられる。#settingsPreview の上で pointer のドラッグ（左右・上下）と wheel（大きさ）。
- 口：vrmMouthFrom。開き＝(jawOpen−遊び)/(0.55−遊び)、口すぼめだけのときは「う」（遊び+0.2 以上）。合計＝開き×口の開きの大きさ。母音の割合（mouthFunnel→お、mouthStretch・smile→え・い、すぼめ→う、残り→あ）で分ける。cam.mouthGain（70）・mouthDead（12）・vowel・blinkSens（50。目の閉じ始め＝0.5−感度×0.4）・gaze（100）。カメラだけのとき、顔が見えなければ口を閉じる（前はマイクの口パクに切り替わっていた）。#vrmSensNow にいまの値。
- テスト：t0139 を 37件に（口の遊び・カメラだけ・両方・合計の上限・大きさ・母音なし、プレビューのドラッグとホイール、開き直し、PNG を隠す、VRM が読めないとき PNG を描かない）。試験用に window.__vrmFakeLevel（声の大きさのまね）と window.__otonohaVrmCfg。
- 未確認：本物のカメラでの値の目安（遊び 12 が作者の顔・カメラで合うか）、作者の VRoid のモデル。

## 2026-12-13 追記（STUDIO 0.13.0：お品書き・流れるテロップ・YouTube の数字と大感謝）

- 作者の依頼：わんコメのように高評価数・配信中の視聴回数を出したい。将来は100回ごと・高評価ごとに大感謝のアニメ。高評価の連打への対策。YouTube と連携できなくても、手で押して出せるボタン。セトリをスロットのように見やすく（お品書き：最上部に枠のテーマ、その下に曲が増えていく。着せ替え可、枠中に書き換え可）。上か下に流れるテロップ（例文は作者の文で、初めの文にした）。
- お品書き：setlistShow='menu'。11-songbook.js の drawSetlistMenu。state.setlistHead（40字、初め「本日のお品書き」）・setlistTheme（80字）・setlistMax（3〜20、初め10）。本番の欄 #setlistThemeLive と設定の #setlistTheme はそろえる。四隅は setlistPos。
- 28-live.js（全ページ。rec.html は歌枠ノートの欄が隠れるので設定はできない）：state.live={look:{color,colors[5]},ticker:{on,text,pos,speed,size},stats:{on,likes,viewers,views,pos,size},celeb:{auto,cool,likes,views,viewers,tLikes,tViews,tViewers,big,free,size,sec}}。
- YouTube：GET https://www.googleapis.com/youtube/v3/videos?part=statistics,liveStreamingDetails&id=…&key=…&fields=…（1回 1 単位、既定の上限は1日 10,000）。likeCount・viewCount・concurrentViewers。URL は watch?v=・youtu.be/・/live/・/shorts/・/embed/・11字の ID。間隔 15/30/60/120 秒。エラーの理由（quotaExceeded・keyInvalid・accessNotConfigured・referer）を日本語で出す。
- 区切り：動画ごとに localStorage の otonoha-yt-level-v1 に、種類ごとのいちばん大きかった段（floor(n/step)）。初めて見た段は覚えるだけで出さない。段が上がったときだけ出す。自動は celeb.cool 秒の間をあけ、待っているあいだは最後の候補（高評価を優先）を YT.pend に。
- 試験：t0140（21件。googleapis への問い合わせを差し替えて、数・区切り・付け直し・開き直し・間・手で出す・上限の知らせ）。
- 未確認：本物の API キーと配信での動き（数字の遅れ、同時視聴者が出ない配信設定）。わんコメのようなコメントの読み取りはしていない（コメントを閉じた枠という作者の運用もあり、今回は数字だけ）。

## 2026-12-13 追記（STUDIO 0.13.1：VRM の動き・表情・大感謝の札・人形座の表記）

- 作者の依頼：VRM モーションの追加。カメラで手の動き（今回は見送り、作者へ説明）。表情のバリエーションと名前の編集。YouTube API は有償か（無料・割り当て制と説明）。大感謝は「視聴回数／+100／大感謝！」の3段。人形座の「（PNGTuber）」表記、PNG だけの設定（がたがた等）、漫符の「このキャラクター」を外す。
- VRMA：vendor/three-vrm-animation（3.6.1、MIT）を足し、importmap に @pixiv/three-vrm-animation。31-vrm.js：vrmMotionGet（IndexedDB 'vrma:<id>'、VRMAnimationLoaderPlugin）、vrmMotionPlay（createVRMAnimationClip、AnimationMixer、LoopOnce/LoopRepeat、VRMLookAtQuaternionProxy を一度だけ足す）、vrmMotionStep（idle の姿勢を正規化した骨ごとに控え → mixer.update → 強さ V.mo.w で slerp。hips は位置も lerp。首・頭にはカメラの向きを w の分だけ重ねる。LoopOnce は終わり0.3秒前から戻す）。着替えたら止める。state は otonoha-vrm-v1 の motions[{id,name,loop}]。
- 表情：V.expr は ''／'r:<表情名>'／'m:<組み合わせid>'。labels{表情名:名前}・hide[表情名]・exprs[{id,name,w{表情名:0〜100}}]。口・まばたきは max で重ねる（組み合わせに blink や aa があっても、カメラ・マイクと重なる）。
- 大感謝：celebrate({label,num,kind})。celeb の tLikes 等をやめ、lLikes・lViews・lViewers・num（plus｜total）・free（手で出すときの見出し）。増えた数は「前に出した段からの差×区切り」。手で出す数は #celebManNum。
- 人形座：navLive と設定の説明（#setNoteVideo）の「PNGTuber」を、31-vrm.js が 3d のときだけ「3D」に書き換える（span で出し分けると textContent に両方が入り、t0201 が落ちたため）。fieldset.motion-set・charBg の行・専用背景・口パクの説明に data-not="3d"。漫符の見出しの「（このキャラクター：…）」は data-not="3d"、3d 用の説明文を data-only="3d" で。
- テスト：t0141（17件：表記、表情の名前・隠す・組み合わせ・開き直し、VRMA の再生・腕が動く・止める・戻る・自然に終わる）。t0139・t0140 を新しい形に合わせた。見本の動きは three-vrm の examples/models/test.vrma（tests の vrm/）。
- 未確認：作者の VRoid モデルでの動きの見え方、手に入れた VRMA（VRoid の公式の動きなど）との相性。

## 2026-12-14 追記（STUDIO 0.13.2：大感謝の画像・配信時間）

- 作者の依頼：大感謝をアニメらしく、画像（作者デザインのサイリウムのドット絵など）を振る・スタンプのように出す、差し替え可能に。高評価は1つずつでもよい。配信時間の表示。YouTube Studio の画面共有配信は Gemini と相談する（引き継ぎは Project の claude/引き継ぎ_2026-12-14_YouTube画面共有配信_Gemini向け.md）。作者の音の組み方：AG03 の音は OBS で流し、オトノハの口パクは Web カメラ内蔵のマイクで判定（オケで口が動かないように）。
- 28-live.js：celeb.imgs[{id,name,pixel,kinds{likes,views,viewers,free}}]（12枚、IndexedDB 'celebimg:<id>'、CIMG に Image を置く）、imgMotion（swing｜pop）、imgCount（1〜12）、imgSize。celebrate のときに c.imgs（画像の割り当て・揺れの位相）を作り、drawCelebImgs（札の前。swing＝画面の下に並べて H+h から 0.78h 差し上げ、絵の下の端の真ん中を軸に ±0.32rad、pop＝札の左右に散らして 0.25 秒でぽん）。画像は回転と縦横同じ倍率だけ。pixel のときは imageSmoothingEnabled=false。
- 配信時間：stats.time。liveStart＝YouTube の actualStartTime（ライブ中）→ state.live.timer.start（「⏱ 配信時間」ボタン）。H:MM:SS。drawStats は YouTube を読んでいなくても、配信時間だけなら出す。
- celeb.likes の初めは 1。
- テスト：t0142（10件。作者のサイリウムの画像は tests の img2/ に置き、リポジトリには入れていない）。

## 2026-12-14 追記（STUDIO 0.13.3：VRMA で腕が動かない件）

- 作者の報告：3D の VRMA の動きで、腕が固定されて動かない。作者のモデル（VRoid で依頼）と使った VRMA は手元になく、再現はできていない。
- 見本のモデルで分かったこと：AnimationMixer は「正規化した骨の名前.quaternion」で当てはめ、同じ名前の部品がモデルの中に先にあると、そちらに当たって骨は動かない（試験で、同じ名前の部品を足すと腕の動きが 0 になった）。正規化した骨の名前は three-vrm が "Normalized_"＋元の骨の名前で付ける。骨の名前の「.」は PropertyBinding.parseTrackName が正しく読むので原因ではなかった。
- 31-vrm.js：vrmBoneNames（動きを作る前に、正規化した骨の名前を otnh_<ボーン名> に付け直す）、vrmMotionReport（ファイルが動かす骨と、当てはまった骨の数。腕・手は別に数え、#vrmaInfo に出す。__otonohaVrm().moInfo）。試験用に window.__otonohaVrmDup。
- テスト：t0143（5件。付け直しを外した版では腕の動きが 0 で落ちることを確かめた）。3d の試験（t0139・t0141・t0143）と checks を実行。index.html などは変えていない。
- 未確認：作者のモデルで本当にこれが原因か。作者には #vrmaInfo の数を見てもらう。

## 2026-12-14 追記（STUDIO 0.13.4：VRMA のポーズで腕が固まる件・プレビューのうっかり操作）

- 作者の報告：「手ハート2」で、骨は 50／50（腕・手 6／6）当てはまっているのに、ガタっと動いて固定されたように動かない。設定のプレビューで、勝手にドラッグされたりホイールで拡大縮小したりして困る。
- 原因（試験で確かめた）：AnimationMixer の PropertyMixer.apply は、前の回と値が同じなら setValue しない。vrmMotionStep はその前に、ほかの処理がいつもの姿勢（腕を下ろす角度など）に戻した骨へ重ねるので、値が動かない区間（ポーズ・LoopOnce の最後で clamp された形）では骨がいつもの姿勢のまま残る。0.3秒のポーズのファイル（vrm/pose.vrma）で、直す前は腕の差 0.000、直した後 0.170。
- 31-vrm.js：vrmMotionPlay で clip の「otnh_*.quaternion／position」の軌跡ごとに createInterpolant を作り（V.mo.bones）、vrmMotionStep で mixer.update の後に act.time で毎回じかに当てる。1秒未満の動き、または motions[].hold（「終わりの形のまま止める」、vrmClean で通す）は V.mo.pose として自動では戻さない。__otonohaVrm().motion に pose と dur。
- プレビューの操作：#vrmPvDrag（保存しない。開くたびに切）を入れたときだけ、#settingsPreview の pointerdown・wheel が働く。切のときは preventDefault しないので、ページがスクロールする。カーソルは .vrm-pv-drag のときだけ grab。
- テスト：t0144（9件）を追加。t0139 はチェックを入れてからつかむように（チェックなしのホイールでページが動くため、プレビューの位置を測り直す）。t0141 の「動きで腕が動く」は、一瞬の値ではなく再生中のいちばん大きい差で見るように。
- 未確認：作者のモデルと「手ハート2」で直ったかどうか。

## 2026-12-14 追記（STUDIO 0.13.5：YouTube の配信をチャンネルから自動で探す）

- 作者の要望：配信ごとに URL を入れる時間はない。配信時間も YouTube から取りたい。作者の YouTube はブランドアカウントで、Google Cloud にそのアカウントではログインできない（API キーは作者の Google アカウントで作成済み）。
- API キーは公開のデータを読むだけなので、チャンネルの持ち主のアカウントで作る必要はない（OAuth は使っていない）。
- 28-live.js：otonoha-yt-v1 に ch（入れた文字）・chId・chFor（chId をどの ch から調べたか）・autoAt（開いたら自動で読むページ名の配列）を足した。ytChParse（@ハンドル／UC…／URL）、ytChannelId（channels.list forHandle、1）、ytFindLive（playlistItems UU…、1 ＋ videos.list、1。無ければ search.list eventType=live を10分に1回、100）、ytGet（エラー文の共通化）。URL があれば URL を優先。見つけた動画が終わったら（actualEndTime）また探す。
- YT.gen と YT.again：始め直し・止めたときに、走っている読み取りの結果を捨て、終わってから読み直す（前は busy のまま始め直すと、次の間隔まで読まなかった）。
- __otonohaLive.yt() に vid・wait・found。
- テスト：t0145（14件。channels・playlistItems・videos・search の返事をまねる）。
- 未確認：本物の API で、ライブ配信中の動画がアップロード一覧（UU…）にどれくらいで出るか。限定公開の配信はアップロード一覧にも検索にも出ないので、URL を入れる必要がある。

## 2026-12-14 追記（STUDIO 0.13.6：本番の歌枠の演出・3D からマイク口パクを外す・自動で軽くする）

- 作者の要望：枠のテーマ・テロップ・大感謝・配信時間・数は「本番」で押したい（前は準備の歌枠ノート内 #sbLive）。大感謝の数は高評価と視聴で別。サイリウムが下テロップに重なる。3D はカメラで動かすのでマイク口パクの項目は全部要らない。PC が重い。UI を分かりやすく。返答はすべて日本語で（英語は分からない）。
- index.html：#sbLive を消し、本番の kikaku パネルの #deckSet の後に details#liveShow（data-not="rec"、開閉は localStorage otonoha-live-show-open）。#setlistShowLive（setlistShow と同期）、#celebNumLikes／#celebNumViews／#celebNumFree（#celebManNum は廃止）。歌枠ノートには .sb-live-note で場所を案内。
- 28-live.js drawCelebImgs：swing は H-liveBand('bottom') を下端にして、その上だけに clip。
- 3d：#studioThreshold・パクパク・#studioBlink・songTh の fieldset・#studioTest を data-not="3d"。#vrmMouth を削除、vrmMicMouth を削除、口は tr.mouth だけ（顔が見えなければ閉じる）。cam.mouth は vrmClean に残るが使わない。顔が見えないときの自動まばたき（state.blink）は内部ではそのまま。
- 自動で軽くする（60-frame.js）：state.autoPerf（既定 true、sanitize あり）。perfLv（保存しない）と PERF_2D／PERF_3D の上限（q・face・outline・spring・light・fps）。fpsEff()・lightEff()・perfCap()。遅い＝1コマの時間＞予算×0.8 か fpsNow＜目標×0.7 が4秒、速い＝時間＜予算×0.35 かつ fpsNow＞目標×0.9 が20秒（下げてから30秒は戻さない、戻して30秒以内にまた下げたら5分戻さない）。収録中は fps の上限をかけない。navigator.webdriver のときは window.__otonohaAutoPerfTest があるときだけ自動で動く（遅い試験環境でほかの試験の見た目が変わらないため）。自動を切っているときは、前と同じ「軽くする」の知らせ（#perfHint）。state.light を読んでいた描画（25・26・30・81・70）は lightEff() に。
- 31-vrm.js：c.outline（既定 true）。MToon の isOutline の材質を visible で切り替え（試験環境で 43→31ms）。カメラは 480×360・frameRate は読み取る回数に合わせる。#vrmPerfBox に軽さの設定をまとめた（#vrmFps・#vrmGpu を顔の読み取りの欄から移した）。
- 試したが戻したもの：モデルのまわりだけを描く（setViewOffset）。ソフトウェア描画で測って差がなかった（42.5 と 42.7ms）。
- テスト：t0146（24件）。t0139・t0140・t0141 を合わせた。試験用：window.__otonohaPerfSet(lv)、__otonohaPerf() に lv・fpsNow、__otonohaVrm() に outline・cv。
- 未確認：作者の PC での重さと、自動で軽くしたときの見え方。MediaPipe の重さは試験では測れていない（顔はまねた値）。

## 2026-12-14 追記（STUDIO 0.13.7：3D の解像度）

- 作者の報告：3D の解像度が低すぎる。原因：映像そのものが 1280×720、3D の細かさは既定 75%（960×540）、0.13.6 の自動の軽量化で 50%（640×360）まで下がり得た。アンチエイリアスもなかった。
- 40-motion-prompt.js applyAspect：3d のときだけ state.res3d（720／1080、既定 1080、sanitize あり）で 1.5 倍。ほかの描画は Math.min(W,H)/720 や ％ で描いているので並びは変わらない。
- 31-vrm.js：vrmMakeR（アンチエイリアス c.aa を変えたら描く部品を作り直す）。quality に 150 を足し、既定 100。vrmClean の qv:2 で、qv の無い 100 未満の控えを 100 にした。150% のときは imageSmoothingQuality 'high'。#vrmRes・#vrmAa は #vrmPerfBox。
- 60-frame.js：PERF_3D から q（3D の細かさ）を外した。作者の判断。代わりに段階1から aa:false（アンチエイリアスを止める。描く部品を作り直す）。ソフトウェア描画で測ると 1080・100% で aa あり 404ms・なし 119ms、720・100% で 260ms・76ms。
- 31-vrm.js：WEBGL_debug_renderer_info の名前を #vrmGpuInfo に出し、swiftshader・llvmpipe などなら CPU で描いていると知らせる（作者の PC は Linux。Chrome がグラフィックの部品を使っていない可能性がある。未確認）。
- 3D の試験（t0139・t0141・t0143・t0144）は、始めに aa を切る（ソフトウェア描画では重すぎて、時間で見る確認がずれるため）。
- テスト：t0147（11件）、t0146 の自動の軽量化の確認を「解像度は下げない」に。見本で、前（720・75%・アンチエイリアスなし）と後（1080・100%・あり）の顔を比べた画像を作者に送った。
- 未確認：作者の PC での重さ（画素の数は前の 75% のときの約4倍）。

## 2026-12-15 追記（STUDIO 0.13.8：1枚絵の動き・3d.html から音声を外す）

- 作者の報告：1枚絵で「動かない」にしても、ずっと変な動きをする。声を検知したときの動きが不自然。3d.html に音声を録る項目は要らない。3D・軽量化・画像の美しさに特化してほしい。
- 原因：avatarPose の popS（state.bounce＝「発話時に少し弾む」、既定 true）が、1枚絵の charTalk と無関係に、talking（口の開け閉めの判定。flap で切り替わる）のたびに 7q px 跳ねていた。雑音・伴奏がマイクに入ると切り替わりが続き、ずっと跳ねる。
- 30-drawing.js：popS を廃止。tk（ばね）：音の出だし＝talking の立ち上がり、または talkRaw（60-frame.js で新設。なめらかにしない声の強さ）が基準（0.18秒で追う）より 0.2 上がったとき（0.12秒は間をあける）。弾む＝kH（0.09秒で下がる持ち上げ先）へ ω=2.4Hz・ζ0.62 で寄せる。揺れる＝0.4秒以上の間のあとに向きを決め直し（75% で反対）、声の強さぶん傾き先を寄せ、出だしで少し押す（ω=1.1Hz・ζ0.75）。口の絵があるキャラクターの「発話時に少し弾む」は kP（ω=3Hz）。1枚絵では「話すときの動き」だけ（none なら何もしない）。試験用 window.__otonohaPose()。
- 3d.html：#navRadio・.vr-block・#studioMic・#studioState・マイクの音量計・#studioMute・#setRadio と BGMの締め・窓辺の映像演出・マイクの音量・previewFull・monitorMode・outputInfo・#duckTitle・#micTitle の欄を data-not="3d"。12-pages.js で 3d の radio を live に。02-mic.js の enableMic は 3d で何もしない。61-capture.js は 3d でマイクを求めない。
- 31-vrm.js：VRM の読み込み時に、テクスチャの anisotropy を min(8, 最大) に。__otonohaVrm() に aniso。
- 作業環境：前の作業環境がなくなり、t0139〜t0147（3D・YouTube・軽量化の試験）と試験用の VRM・VRMA（pixiv の見本、自作の pose.vrma）が失われた。この環境はネットにつながらないので取り直せない。残っている試験（Gemini 向け引き継ぎの zip の t0138 まで＋0.11.9 の試験一式）と、新しい t0148（1枚絵の動き、まねのマイクに話し声に似せた音）・t0149（3d.html の音声）で確かめた。VRM を読み込む部分（異方性フィルタ）は、モデルで動かしての確認ができていない。

## 2026-12-16 追記（STUDIO 0.13.9：データを守る・向きを組ごとに・自動の軽量化で絵を粗くしない）

- 作者の報告：勝手に保存が消え、.live を読み込んだら歌枠管理シートもつなぎ直し・音量も元に戻らない。マスコットが毎回 51% になる。表示がおかしい・異様に重い・エラーのよう。PNGTuber の画像が粗い、降らせるものが不自然。
- 保存が消えた原因は特定できていない。コードに保存を消す処理（clear・deleteDatabase）はない。考えられるのは、ブラウザの判断による削除（persist していなかった）、閲覧データの削除、開き方の違い（file:// と https では OTONOHA_NS が違い、別の保存場所になる）。
- 13-minibar.js storageKeep：navigator.storage.persist() を頼み、#persistInfo に状態と前の書き出しからの日数（otonoha-last-export）。
- 10-files.js：#liveLocal（既定 入）。書き出しで head.local に otonoha／haishin-／meltune- で始まる localStorage（本体の KEY・visual-studio-v1・LOOK_KEY・sheet-cache・kara-offered を除く、2MB まで）。読み込みで戻し、音量（keepVol）もファイルの値にする。切れば前と同じ。
- 向き：00-state.js の ASP_GROUP（3d と 2d）・ASP_PREF_LS（otonoha-aspect-3d／-2d）。saveWrite で state.aspGroup を書く。adoptSaved は別の組が書いた設定なら aspectStash／aspectRestore でこちらの向きに戻して取り込む。起動時に組の向きへ戻す。
- 60-frame.js：PERF_2D=[{},{fx:true}]。lightEff() は state.light だけ。fxEff()（数を減らす）は 25・26・30 の数のところで使う。PERF_3D の light を fx に。
- 40-motion-prompt.js：state.res2d（720／1080、既定 720）。#studioRes。
- 51% は再現できていない。分かっている構造の問題（3D のページと向きを分け合っていた。縦の 28.7% を横に換算すると 51%）は直した。作者の .live があれば確かめられる。
- テスト：t0150（17件）。立ち絵のページの1コマの時間は 0.13.5 と同じ（0.37〜0.44ms）。同時に開いたページどうしで書き合いが続かないことも確かめた。

## 2026-12-17 追記（STUDIO 0.13.10：.live に 3D のモデルと動き）

- 作者の報告：別の端末で .live を「全部読み込む」で読み込んでも、3D の VRM も動きも戻らない。原因：0.12.1 の設計で、VRM・VRMA の実体（IndexedDB の 'vrm:<id>'・'vrma:<id>'）を .live に入れていなかった。0.13.9 で VRM_LS（設定）だけは head.local に入るようになったが、実体がないので空になる。
- 10-files.js：書き出しで、VRM_LS の models・motions に載っている id の実体を kind 'vrm'（key は 'vrm:<id>'／'vrma:<id>'、1つ 300MB まで）で入れ、head.vrm に VRM_LS の文字列をそのまま入れる（liveLocal を切っていても）。読み込みは head.vrm があるときだけ：実体を putAsset し、いまの設定に載っていて読み込む側にない実体を消し、VRM_LS を置き換える。3d.html で読み込んだときは開き直す。
- 31-vrm.js：VRM_LS が別のタブで変わったら（storage の知らせ）vrmC を捨て、3d.html なら開き直すよう知らせる。window.__otonohaVrmForget。
- テスト：t0151（9件。本物の VRM がないので、決まった中身のデータで実体がそのまま戻るかを見る）。
- 前に書き出した .live には 3D の中身が入っていない。元の端末で、この版から書き出し直す必要がある。

## 2026-12-17 追記（STUDIO 0.13.11：スマホで 3D の描画が止まり続ける件）

- 作者の報告：iPhone SE だと 3D のページでエラーが出続ける。軽量モードは描画が美しくなく使えない。重すぎるよう。
- 試験で確かめた原因：vrmMakeR が作り直しのたびに dispose だけして WebGL の文脈を手放していなかった。20回ほどで「Too many active WebGL contexts. Oldest context will be lost.」になり、いま使っている文脈が失われ、「3D の描画が止まりました」が出続けていた（自動の軽量化の段階1が aa を切り、軽くなると戻すので、行き来のたびに作り直していた）。もう一つ、0.13.10 の .live でパソコンの重い 3D の設定まで iPhone に持ち込んでいた。
- 31-vrm.js：vrmMakeR は前の renderer を forceContextLoss してから dispose し、新しい canvas を作る。V.aaAutoOff（自動で aa を止めたら、開き直すまで止めたまま）。vrmLost（立て直し・2分に2回で端末ごとに一段軽く）。webglcontextrestored で知らせを消す。setTimeout の vrmDeviceInit（otonoha-device-init-3d。スマホなら res3d 720・aa なし・cam.fps 15）。試験用 __otonohaVrmLoseTest、__otonohaVrm().gl。
- 10-files.js：liveKeepDevice（LIVE_DEV_STATE・LIVE_DEV_VRM・LIVE_DEV_CAM は、読み込む端末の値のまま。読み込む端末に 3D の設定がなければ、その項目を消して既定値に）。otonohaMobile()。liveLocalRestore は otonoha-vrm-v1 と device-init を戻さない（head.vrm で扱う）。
- 試験用の VRM：試験の環境で作った最小の VRM 1.0（vrm/box.vrm：箱の体と人型の骨17本）。本物の見た目・表情・揺れものはない。
- テスト：t0152（12件。Chromium の iPhone SE のまね）。t0151 は「細かさは持ち込まない」に合わせた。
- 未確認：本物の iPhone（Safari）での動き・重さ。顔の読み取り（MediaPipe）の iPhone での重さ。

## 2026-12-18 追記（STUDIO 0.13.12：今日のセトリをほかの端末とそろえる）

- 作者の要望：歌枠管理シートを使って、複数の端末から今日のセットリストを編集・追加したい（読み取りのときに毎回そろえる案）。
- otonoha-sheet.gs は版7。set（GET。{has, list:[[曲名, アーティスト]]}）と setw（POST。{base, list}。base がいまのシートと違えば書かずに conflict と list を返す）。タブ「今日のセトリ」は setw が作る。19-sheet.js の SHEET_GAS は、このファイルを JSON の文字列にしたもの（直したら入れ直す。json.dumps(…, ensure_ascii=False) と同じ）。
- 19t-set-sync.js（新設）：state.setSync＝{to:シートの印, base:[[曲名, アーティスト]]}。セトリと同じ保存（KEY_S）に置く理由は、別々に置くと、別のページが「新しい控え＋古いセトリ」を見て、足された曲を「外した」と取り違えるため。setMerge が控え・この端末・シートの3つを合わせる（試験用 window.__otonohaSetSync.merge）。setw の返事を待つ間に state.setSync が別の物に替わっていたら（adoptSaved）、控えを付けずに読み直す。
- renderSet の終わりに setSyncTouch を呼ぶ。セトリを変える所は多いが、どこも renderSet を呼ぶので、ここだけで拾える。読み込みの途中で呼ばれるので、SETS は var。
- タブがない（has が false）ときは、この端末のセトリから作り直す（全部外した、とは取らない）。タブがあって空のときは、空にしたとみなす。
- setFill：ほかの端末から来た曲が曲リストにない（か、音源がない）とき、read で読んで、その曲と音源だけを sheetImport（sync なし）する。3回まで。
- 「コードをコピー」は、保存してある合言葉を書き込んだコードを写す（sheetGasMine）。ファイルに保存するほうは素のまま。
- テスト：t0153（Apps Script のまねは、リポジトリの otonoha-sheet.gs をそのまま動かす。端末＝別々のブラウザの保存場所）。
- 本物の Google での確認（2026-12-18、作者の Chrome）：版7をデプロイし、「今日のセトリ」タブが作られて19曲が入った。読み直しは約2秒。未確認は、本物の2台での行き来と、本物の iPhone（Safari）。

### Apps Script のデプロイも Claude が済ませる（作者の指示。毎回）

- 作者の希望：マージだけでなく、Apps Script の入れ替えとデプロイまで Claude が済ませる。作者に手順だけを渡して終わりにしない。
- 作者の Chrome（Claude in Chrome）がつながっていれば、次の手順でできる。つながっていないときは、そのことと、代わりの手順を伝える。
  1. 歌枠管理シートの「拡張機能」→「Apps Script」。
  2. 編集画面の monaco のモデルを読み、合言葉の行（const OTONOHA_KEY = …）を伏せたうえで、SHA-256 をリポジトリの前の版と比べる（作者が手で直していないかの確認）。合言葉は読み出さず、画面の写しにも入れない（編集画面を開いた直後は、上のほうに見えることがある）。
  3. 合言葉の行には触れず、変わった行だけを pushEditOperations で差し替え、伏せた SHA-256 が新しい版と同じになったことを確かめて保存する。
  4. 「デプロイを管理」には動いているデプロイが4つある。オトノハがつながっているのは、localStorage の otonoha-sheet-link の url と始まりが同じもの（2026-12-18 は、いちばん上）。それを鉛筆の印 →「新バージョン」→「デプロイ」。「新しいデプロイ」にすると URL が変わり、全部の端末でつなぎ直しになる。
  5. 公開中のページを開いて、動きを確かめる。

## 2026-12-19 追記（STUDIO 0.13.13：昨日の歌枠で気づいたこと）

- 高評価が「—」のままだった件：作者のチャンネルの公開ページで、高評価の数が出ていない（「Like」の文字だけ。ほかのチャンネルの動画には数が出る）。videos.list の statistics に likeCount が入らないので、読めない。アプリ側では直せず、YouTube Studio の設定の変更が要る（作者に案内済み）。
- liveOnAir()（28-live.js）：rec.html と 3:4（x34）では false。流れるテロップ・お品書き／曲名・数字・配信時間・大感謝は、どれもこれを見る。新しく配信用の表示を足すときも、ここを見る。
- 大感謝の札の位置：celeb.place（auto／manual）と celeb.at（landscape・portrait。札の真ん中の％）。auto は celebAt が、avHead（顔のあたり）と liveRects（その1コマで描いたお品書き・数字の四角）を避けて、出し始めに一度だけ決める。
- 歌い終わった曲：markSet が歌枠ノートの行に sung・now を付ける。曲数の文は setCountText。
- YouTube の読み取り：タイマーは Worker（ytTicker）。every に 5・10 を足した。ev:2 は読み替え済みの印。
- 歌枠管理シートの「概要欄」タブは、B列・D列の数式がなくなっていた（見出しだけ）。作者の了承を得て、2026-12-19 に B1〜B22・D1〜D2 を書き戻した（B1 で配信IDを選ぶと、B17 と D2 以下に全文が出る）。
- 試験：t0154。

## 2026-12-19 追記（STUDIO 0.13.14）

- 作者の希望：シートの同期は、本番の画面に出さない（配信中に気が散る）。deckSetSync をなくし、取り込みの知らせ（toast）も、歌枠ノートの setSyncBar が見えているときだけにした。本番の画面に、裏で続く処理の状態を足さないこと。

## 2026-12-22 追記（STUDIO 0.13.15：3D のページの動画にマイク）

- 作者の報告：iPhone・iPad で 3d.html を開くと、マイクまわりがなく、動画に声が入らない（BGM・効果音だけ）。原因は 0.13.8 で、作者の「3d.html に音声を録る項目は要らない」を、動画の収録のマイクまで外すと読んだこと。作者が要らなかったのは音声（ラジオ）とボイス録り。
- 02-mic.js：3d では body.dataset.view が video のときだけ開く。61-capture.js：3d の例外をやめ、ほかのページと同じくマイクが要る。12-pages.js：3d で動画に切り替えたら enableMic(true)（起動の途中は window.__otonohaAudioUp がまだないので何もしない。起動の終わりの 13-minibar がつなぐ）。
- 表示：data-3dvideo（base.css）＝3d.html では動画のときだけ出す。マイクの接続・音量計・studioMute・マイクの設定・マイクの音量・モニター・ダッキング。setRadio（BGMの締め）・vr-block・navRadio は data-not="3d" のまま。
- 未確認：本物の iPhone・iPad で、カメラ（顔の読み取り）とマイクを同時に開いたときの動き。試験は Chromium の iPhone SE のまね（t0149）。

## 2026-12-23 追記（STUDIO 0.13.16：システムだけ sys.html と、透過で送る sysview.html）

- 作者の依頼：新しいパソコン（Windows 11）で、Live2D（nizima LIVE など）の立ち絵を OBS で重ね、オトノハは立ち絵なし・背景なし・ほかの仕組みは透過で出したい。作者の選択で「緑の背景（クロマキー）」と「本当の透過」の両方を作った。
- build.py：sys.html は obs.html と同じものを外し、OTONOHA_BUILD_TARGET='obs' と OTONOHA_BUILD_SYS=true で組む（obs の決まりがそのまま効く）。js/visual/64-syslink.js は sys.html だけに入る（ONLY_SYS）。sysview.html は組み立てずに source/ から写す。
- theme.js：OTONOHA_SYS（全部のページにある。sys 以外は false）。html[data-sys]。base.css：[data-sys-only] は sys だけ、[data-3dvideo]（マイクまわり）と #studioTest は sys で隠す。
- 60-frame.js：OTONOHA_SYS のとき drawAvatar・drawManpu を呼ばない。マスコットは sysShowMascot() のときだけ。描き終わりに sysFrame()。renderNeeded は送っているあいだ true。
- 30-drawing.js background()：OTONOHA_SYS なら sysBgNow()（送っているあいだは transparent、ほかは緑・青・透過の選択）。state.bg は書き換えない。
- 02-mic.js：OTONOHA_SYS なら enableMic しない。
- 設定は localStorage の otonoha-sys（bg・mascot・port・pw・auto）。合言葉はこのブラウザに平文で残る（OBS の WebSocket の合言葉。作者に伝えてある）。
- 送り方：OBS WebSocket 版5（Hello→Identify（eventSubscriptions=1 で CustomEvent を受ける）→Identified、BroadcastCustomEvent）。eventData.otonoha='otonoha-sys1'、k=here/hello/offer/answer、from/to。ICE は集め終わってから一度に送る（trickle なし）。STUN は stun.l.google.com を足してある。
- 並べ方：W≥H なら上下（上が黒の上の色、下が透明度の白）、縦長なら左右。受け取り側は videoWidth<videoHeight で上下と見分ける。WebGL で min(色,透明度) と透明度を出す（premultipliedAlpha）。
- 試験：t0156（20件）、mockobs.js（8792、合言葉 himitsu）。本物の OBS（Windows）では未確認。とくに Chrome→OBS の CEF への WebRTC（mDNS の候補）、裏に回ったときの captureStream、Chrome の「ローカル ネットワークへのアクセス」の確認。

## 2026-12-26 追記（STUDIO 0.13.17：企画のボタンが出ない・不具合の記録）

- 作者の報告：パソコンの 3d.html で、本番の「企画」にスロット・ルーレット・サイコロのボタン自体が出ない（「ここに並べるもの」を入れても）。試しのデータ（box.vrm、横・縦・3:4、iPhone・iPad のまね）では再現しなかった。
- 確かめた仕組み：renderValues（03-values.js）は欄を順に作り、途中で一つ投げると renderPon まで届かない。#thresholdValue を消して投げさせると、0.13.16 ではボタンが出ないことを t0157 で確かめた。作者のデータで実際にどこが投げたかは未特定。
- 直したこと：renderValues の各欄を rvTry で包む。ponItems のセリフ帳・お題帳・アプリを try で包む（くじは必ず並ぶ）。renderPon は作り終えてから ponSig を付ける（途中で失敗しても、次に作り直す）。
- 不具合の記録：audio/00-basics.js の otonohaErr(where,e)（全部のページにある）。window の error と unhandledrejection も拾う（AbortError は除く）。設定の #errSection・#errLog・#errCopy。同じ where と文は回数だけ数え、知らせは一度。
- 作者から記録の文が届いたら、それで原因の欄を特定して直す。

## 2026-12-31 追記（STUDIO 0.13.18：保存場所のつなぎ直し）

- 作者の報告（不具合の記録の文）：iPad の Chrome（CriOS 160、iPadOS 26.7）、rec.html、.live の読み込みで InvalidStateError「The database connection is closing」。記録に残っていた行は idbDel（読み込みに失敗したあとの片付け）。
- 閉じた理由は未特定。推測：ファイルを選ぶ画面でページが裏に回った、または大きいファイルで記憶が足りなくなった。
- audio/00-basics.js：dbRun(stores,mode,work) がすべての読み書きの入口。InvalidStateError・UnknownError・「closing/closed」なら、db.gone を付けて openDB し直し、2回までやり直す。db は null にしない（db.memory を見る所があるため）。db.transaction を直接呼ばず、dbRun を使う。work はやり直されるので、何度やっても同じ結果になる処理だけを入れる。
- 63-studio-files.js：.live の画像は1枚ずつ idbPut／idbDelStrict。前は1つの transaction だったので、途中で失敗すると画像は全部元のままだったが、いまは途中まで入れ替わりうる。
- 試験：t0158（db.close() してから読み込む。0.13.17 では作者と同じエラーで失敗する）。本物の iPad では未確認。

## 2027-01-02 追記（STUDIO 0.13.19：カットイン、降らせるものの前後・顔よけ）

- 作者の依頼：購入した「かんたんカットインメーカー」で作った透過動画などを、ポン出しのように登録して流したい。降らせるものは立ち絵・マスコットの裏を多めに、小さい画像も登録でき、顔にかからないように。
- 調べたこと：透過 webm を常時ループで描くと、季節の演出よりずっと重い（CPU だけの環境で、演出 22〜26% に対し 62%。なしは 16〜18%）。なのでカットインは一度だけ流す形。canvas の drawImage に動く WebP・PNG の <img> を渡しても1コマ目しか出ない。
- 26c-cutin.js：<video> か ImageDecoder（tracks.ready と completed の両方を待つ）。音は createMediaElementSource → seBus。実体は 'cut:'+id、.live では studio の 'cut-'+id。cutNow は var（25-telop.js が先に見るため）。
- 29f-fx-layers.js：state.fxLay。fxAvoid は p.ox を1コマずつ動かす（位置を直接ずらすと飛ぶため）。p.ox は画面の外へ出て respawn するまで残る。顔は avHead から見積もり、画像認識はしていない。よける範囲の点線は設定のプレビューだけに描く。
- 未確認：本物の iPhone・iPad。作者の本物の立ち絵での顔の範囲。オトノハのタブが裏に回ったときのカットイン動画（Chrome が止めることがある）。

## 2027-01-02 追記（STUDIO 0.13.20：降らせるものの動き）

- 作者の報告：動き・ばらつきかた・降りかたが不自然。軌跡を描いて確かめた原因：①春は右向きの流れが固定で、上の端からしか出さないため左下が空く（混み具合4%）②揺れが時間の sin で、全員ほぼ同じ間隔・同じ幅 ③0.13.19 の顔よけが、中央のものを全部「輪郭の線」の上へ押し出していた（立ち絵の弾みもそのまま伝わる）④大きさと速さが無関係で奥行きが出ない。
- 30-drawing.js：速度（vx・vy）を足していく形。揺れの位相 p.a は落ちた距離で進める。wob＝くり返しの見えない揺らぎ、wind＝共通の風、fxPlace＝7つの候補から一番離れた所。横は画面の外 110u まで含めた輪（出たら反対側から）。大きさ・奥行き・速さは黄金比のずらし（even）で、何個でも偏らない。
- 29f-fx-layers.js：fxAvoid は p.ox を「ずらし量」として求める。間隔を保ったまま外へずらす。よける側は近づいたときに決めて p.sd に残す。fxZonesCalm は場所を1.6秒でゆっくり追う。
- 動きを直すときは、軌跡を線で描いて見ると分かりやすい（止まった絵では分からない）。t0160 で数字も見る。

## 2027-01-02 追記（STUDIO 0.13.21：顔の場所を立ち絵ごと、四季の部品、羽）

- 作者の依頼：顔よけは立ち絵ごとに記憶／春夏秋冬も光と大きめのものを分け、使う人の画像に入れ替えられるように／羽が降る動きを追加。
- 顔：chars[id].face（2D）、VRM_LS の models[].face（3D）、chars[id].hand[向き]（sys）。faceNow() が、いまの立ち絵の読み書きをまとめる。値は avHead（頭のてっぺん・立ち絵の高さ）に対する％なので、大きさや位置を変えてもついていく。state.fxLay の size・dy・mx・my・ms は、まだ決めていない立ち絵の初期値としてだけ使う。
- プレビューで決める：facePick。31-vrm.js のドラッグより先に受けるため、29f で capture で登録し stopImmediatePropagation する。
- 部品：29g-fx-parts.js。state.fxSeason[季節].parts（big・small・roll）。定義は 01-sanitize.js の fxPartDefs。画像は 'fxs-季節-部品-0〜5'。割り当ては fxPartOf（√2 のずらしで、少ない個数でも割合どおり）。
- 羽：effect 'feather'、動き 'feather'（プリセットの imageMotion にも）。絵は featherSprite が canvas に描いて控える（4種類）。弧は vy=1-k·sin(2a)（すべり降りて勢いがつき、終わりで浮く）。葉も同じ形に直した。
- ラジオの「静止画の動画」の季節の演出（08-video-export.js）は別の作りで、羽も画像の入れ替えもない。

## 2027-01-02 追記（STUDIO 0.13.22：フォント48種）

- 作者の依頼：可愛いデザインのフォントを、オトノハ自体にできる限り追加。
- js/visual/00f-fonts.js：SCENE_FONTS（50-scenes.js から移した）・FONT_GROUPS・fontOptions（選ぶ欄を組ごとに作る）・fontPicker（見本）。鍵は英小文字16字まで（sanitize の決まり）。
- mate：漢字を持たない書体（おとまのぺは一部だけ持つ）で、漢字を補う書体の鍵。sceneFontCss が両方の様式を読み、font の並びに両方を入れる。
- font-samples.png：見本。520×960、2列、1ます 260×40、並びは SCENE_FONTS の順（system は除く）。書体を足す・並べ替えるときは、この絵も作り直す。build.py が index.html の隣に置く（autumn-art.json と同じ扱い）。
- どの書体が漢字を持つかは、google/fonts のフォントの中身（第一・第二水準）で確かめた。Google Fonts が36種すべてに応じることも確かめた。
- カットイン工房（Cutin/）は同じ一覧と見本の写しを自分の中に持つ。片方を変えたら、もう片方も合わせる。
- 試験：t0162（Google Fonts のまねと、試験用の小さなフォント fonts/）。

## 2027-01-03 追記（STUDIO 0.14.0：YouTube の読み直し、歌枠タブ、設定の小分け、変身のつなぎ、軽量化）

- 作者の依頼：フォントにぼかしのような加工はいらない／立ち絵の切り替えに変身アニメーションを合わせたい／着せ替えの色をカットインの色に全部／立ち絵（細い線・淡い氷の色・頭より高い杖）に合うタッチに／低スペックで動く／ソースの整理と軽量化／画面を直感的に／配信一覧はこのページにいらない／YouTube の数字が途中で止まり、リザルトとまるで違う／AI企画は、このあと聞き取りをして組み替える（未着手）。
- YouTube（28-live.js）で見つけた原因：①返事が来ない fetch のあいだ YT.busy が立ったままになり、二度と読まない ②入れてある URL がチャンネルより優先で、前の配信を読み続ける ③liveCfg().timer.start が前の日のまま残る ④中身の足りない返事で、終わったとみなして数字を消す。ytFetch は12秒で打ち切り、1回だけやり直す。YT.old＝古い URL を飛ばしている、YT.ended＝終わった時刻。最大の人数は動画ごとに localStorage に残す。公開の API の数字は YouTube Studio より遅れる（こちらでは直せない）。本物の配信では未確認。
- 画面：歌枠ノートは #songbookCore の data-tab と子の data-sbt、設定は #settingsShell の data-sg-cur と data-sg（空白区切りで複数）。欄へ移るときは、先に songTabOf(el)／__otonohaSetReveal(el) で、その1枚を開いてからスクロールする。覚えている場所は otonoha-songbook-tab・otonoha-set-tab。
- 変身：chars[id].cutId・cutAt。switchChar(cid) がカットインを流し、cutAt 秒後に activateChar する。charButton はこれを使う。
- 配信一覧：欄はなくしたが、id と日付の1行は送り続ける（シートの「配信ログ」の判定の式が配信一覧を見ているため）。Apps Script は変えていない。
- build.py：strip_js（注釈と字下げを落とす。文字列・正規表現・テンプレートの中は触らない）。checks.cjs で、落とす前と後の字句が同じことを確かめる。source/ の注釈は残る。otonoha-sheet.gs は source/ に移し、ページの隣に置く。
- カットイン工房 0.3.0：色の組は js/theme.js の LOOK_PRESETS から作った写し。着せ替えの色を足したら、工房の PALS も足す。
- 試験：t0163。前からある試験は allopen.js で「全部」を開いた状態で動かす。
