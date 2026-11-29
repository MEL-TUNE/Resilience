# Ollama をもっと使うための手引き（開発編）

書いた日：2026年11月29日（配信処オトノハ STUDIO 0.11.12 のとき）
Ollama は更新が速く、この日の公式の説明（docs.ollama.com）と、そのころの版（0.40 台）を元にしています。名前や既定の値は変わることがあります。
入れ方とオトノハへのつなぎ方は [LOCAL_AI.md](LOCAL_AI.md) にあります。この手引きは、その先の「仕組みを知って、自分で調整する」ための話です。

「確かめた」と書いたもの以外は、公式の説明を読んだ範囲のことで、このパソコン（作者の Linux）では動かしていません。

## 1. Ollama の形

- **サーバー**：裏で動くプログラムです。Linux の公式の入れ方では systemd のサービス「ollama」として動き、`http://localhost:11434` で呼びかけを待ちます。モデルを読み込み、文を作るのはこのサーバーです。
- **ollama コマンド**：端末で打つ `ollama pull` `ollama run` `ollama list` `ollama ps` `ollama stop` などは、サーバーに頼みごとをする道具です。
- **モデル**：ollama.com/library から落とします。Linux の公式の入れ方では `/usr/share/ollama/.ollama/models` に入ります（場所は OLLAMA_MODELS で変えられます）。
- **名前の「:」の後ろ**（`qwen3:4b` の `4b` など）は、大きさや種類の違いです。同じモデルでも、量子化（数字を粗くして小さくする形式）の違う版が並んでいることがあります。小さいほど速く軽く、質は少しずつ落ちます。

## 2. 呼び出し口（API）

Ollama には、呼び出しの口が大きく3種類あります。

| 口 | 主な場所 | 向いている使い方 |
| --- | --- | --- |
| Ollama 独自の口 | `/api/chat`、`/api/generate`、`/api/tags`（入っているモデル）、`/api/ps`（読み込み中のモデル）、`/api/show`（モデルの詳しい情報）、`/api/version` | Ollama の機能を全部使いたいとき（考えるかどうか・文脈の長さ・メモリに残す時間を、呼び出しごとに決められる） |
| OpenAI 互換の口 | `/v1/chat/completions`、`/v1/models` など | OpenAI 向けに作った道具をそのまま向けたいとき。オトノハはこちらを使っています（LM Studio も同じ形なので、両方に同じ作りで送れるため） |
| Anthropic 互換の口 | Messages API の形 | Claude 向けに作った道具（Claude Code など）を、手元のモデルへ向けたいとき（2026年1月に公式が発表） |

### 独自の口で話す例（端末から）

```
curl http://localhost:11434/api/chat -d '{
  "model": "qwen3:4b",
  "messages": [
    {"role": "system", "content": "あなたは落ち着いた口調の案内役です。"},
    {"role": "user", "content": "こんばんは。今日の配信の始め方を一言で。"}
  ],
  "stream": false,
  "think": false,
  "options": {"num_ctx": 4096, "temperature": 0.8},
  "keep_alive": "10m"
}'
```

- `stream`：`true`（既定）だと、文ができた端から少しずつ届きます（1行ずつの JSON）。`false` だと、できあがってから一度に届きます。
- `think`：考える機能のあるモデルで、考えるかどうか。
- `options.num_ctx`：一度に覚えておける長さ（文脈の長さ）。既定は 4096 トークンです。
- `keep_alive`：使い終わってから、モデルをメモリに置いておく時間。既定は5分。`0` ならすぐ外し、負の数なら外しません。

### OpenAI 互換の口での違い

- 考える機能は `reasoning_effort` で決めます。`"none"` で考えるのを止めます（オトノハが Ollama に送っているのはこれです）。
- 文脈の長さ（num_ctx）は、OpenAI 互換の口からは変えられません。変えたいときは、下の Modelfile で長さを決めたモデルを作り、その名前で呼びます（または、サーバー全体の既定を OLLAMA_CONTEXT_LENGTH で変えます）。
- `max_tokens`（返事の長さの上限）は効きます。オトノハの「返事の長さの上限」はこれです。

## 3. オトノハが送っているもの

「リオと掛け合い」で「手元のAI」を選ぶと、オトノハは `場所/v1/chat/completions` に次を送ります（0.11.12）。

- `model`：「モデルの名前」の欄の名前
- `messages`：最初に人格・口調・掛け合いの決まりをまとめた文（system）、続いて直近の会話（「依頼文に添える会話の数」の分）と、いまの発言
- `max_tokens`：返事の長さの上限（200・400・800）
- `stream: false`：できあがってから一度に受け取る
- `reasoning_effort: "none"`：場所の番号が 11434（Ollama）のときだけ
- qwen3 系のモデルには、system の最後に `/no_think` も付けます

「入っているモデルを読み込む」は `場所/v1/models` を尋ねて、返ってきた名前を「モデルの名前」の候補にします。

キー（パスワードのようなもの）は送りません。手元の Ollama は、キーなしで呼べるためです。その代わり、OLLAMA_ORIGINS で「どのページから呼んでよいか」を決めています。

## 4. 自分用のモデルを作る（Modelfile）

Modelfile は「元のモデル＋決まりごと」を書いた設計図です。`ollama create` で、その設計図から新しい名前のモデルを作れます。中身（重み）は元のモデルと共有されるので、ほとんど場所を取りません。

```
FROM qwen3:4b

# 一度に覚えておける長さ。長いほどメモリを使う
PARAMETER num_ctx 8192
# 言葉の選び方の揺らぎ。低いと固く安定、高いと自由
PARAMETER temperature 0.8

# 端末で ollama run したときの人格（ここに口調指定などを書く）
SYSTEM """
（ここにキャラクターの人格・口調の文を入れる）
"""
```

```
ollama create my-chara -f Modelfile
ollama run my-chara
```

- できたモデルは `ollama list` に並び、オトノハの「モデルの名前」にも `my-chara` と書けば使えます。
- オトノハは毎回、自分で人格の文（system）を送ります。呼び出しで送った system と、Modelfile の SYSTEM のどちらが効くかは、Ollama の作りによります（ここでは確かめていません）。オトノハから使う目的なら、Modelfile では num_ctx や temperature だけを決め、人格はオトノハの「人格・口調」の欄に書くほうが、どこで何が効いているかが分かりやすくなります。
- 元にしたモデルの決まりは `ollama show --modelfile qwen3:4b` で見られます。
- 人格の文を書いた Modelfile は、公開の場所（GitHub の公開の倉庫など）には置かないほうが安全です。

## 5. 速さとメモリの調整

サーバー全体の設定は、Linux では `sudo systemctl edit ollama` の `[Service]` に `Environment="名前=値"` の行を足して、`sudo systemctl daemon-reload` と `sudo systemctl restart ollama` で効かせます（LOCAL_AI.md の Linux の節と同じ手順）。

| 設定 | 既定 | 効き目 |
| --- | --- | --- |
| OLLAMA_CONTEXT_LENGTH | 4096 | 文脈の長さの既定。長くすると、長い会話を覚えられる代わりにメモリを使い、遅くなる |
| OLLAMA_KEEP_ALIVE | 5分 | 使い終わってからモデルを置いておく時間。配信中ずっと置くなら長めに、メモリを空けたいなら短めに |
| OLLAMA_FLASH_ATTENTION | 自動 | 速く・軽くする計算の方法。使える機械なら自動で使う |
| OLLAMA_KV_CACHE_TYPE | f16 | 文脈を覚えておく領域の細かさ。`q8_0` でおよそ半分、`q4_0` でおよそ4分の1のメモリになる（Flash Attention が効いているときだけ。少し質が落ちることがある） |
| OLLAMA_NUM_PARALLEL | 1（多くの機械） | 同時に作る返事の数。1人で使うなら1のままでよい |
| OLLAMA_MAX_LOADED_MODELS | GPU の数×3（CPU だけなら3） | 同時にメモリに置くモデルの数。低スペックなら1にすると、取り違えでメモリが埋まるのを防げる |
| OLLAMA_HOST | 127.0.0.1:11434 | 待つ場所。ほかの機械から呼ばないなら、そのままにする（0.0.0.0 にすると家の中のほかの機械からも呼べるようになる） |
| OLLAMA_ORIGINS | （このパソコンの中のみ） | どのページから呼んでよいか。オトノハは `https://mel-tune.github.io` |

低スペックのノートパソコンで、配信と同時に動かすときの考え方：

- いちばん効くのは、モデルを小さくすること（4b → 2b → 1b）です。
- 次に効くのは、送る文を短くすること（オトノハの「依頼文に添える会話の数」を減らす、人格の文を短く具体的にする）と、返事の長さの上限を短めにすることです。
- 文脈の長さ（num_ctx）は、オトノハの使い方なら 4096 で足りることが多いはずです（人格の文と数回分の会話なら、この範囲に収まる見込み。長い人格の文を使う場合は別）。
- `ollama ps` の「PROCESSOR」が「100% CPU」なら、GPU は使われていません。そのときの速さは CPU の力だけで決まります。

## 6. うまくいかないときの見方

- `systemctl status ollama`：動いているか
- `journalctl -u ollama -f`：サーバーの記録をその場で見る（403 が並ぶなら、呼び出し元のページが OLLAMA_ORIGINS で許されていない）
- サーバーの記録をもっと詳しく出す：`Environment="OLLAMA_DEBUG=1"` を足して起動し直す
- `curl http://localhost:11434/api/version`：サーバーが返事をするか
- `curl http://localhost:11434/api/tags`：入っているモデルの一覧
- `ollama ps`：いま読み込まれているモデルと、GPU・CPU のどちらで動いているか
- 更新：`curl -fsSL https://ollama.com/install.sh | sh` をもう一度実行（Linux の公式の入れ方の場合。設定の上書き（systemctl edit で足した行）は残ります）

## 7. 安全のための決まり

- OLLAMA_ORIGINS に `*`（どこからでも）を入れない。開いた別のサイトからも、手元のAIを呼べるようになります。
- OLLAMA_HOST を 0.0.0.0 にしない（家の中やカフェの同じネットワークの機械から呼べるようになります）。必要になったときは、ファイアウォールで相手を絞ります。
- 手元のAIは、オトノハが送った文だけを受け取り、標準では保存しません。会話の記録を残したいときは、オトノハの側（字幕の行・掛け合いの記録）で残ります。
