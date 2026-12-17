---
name: turn-update
description: "Turn（Paradev のフォーク）を機械に入れる・更新する。ユーザーが「Turn を更新して」「差し替えて開き直して」「アプリに反映して」「別の PC に Turn を入れたい」「この機械にも Turn を」と言ったとき、または /turn-update を呼んだときに使う。Turn 自身は自動更新しない（ad-hoc 署名なので macOS の Squirrel が使えない）。入れる口も更新の口もここ。"
---

# Turn を入れる・入れ替える

Turn は手元で組んで `/Applications/Turn.app` に置くだけの macOS アプリで、
**自動更新は無い**（ad-hoc 署名のため Squirrel が受け付けない。本家 Paradev の
リリースを向いた紐も切ってある）。だから入れるのも更新するのも、この skill。

* リポジトリ: `https://github.com/goto-yuta/Paradev.git`（`TURN_REPO` で変えられる）
* ソースの在りか: 開発機は `~/.paradev/worktrees/paradev-kai/land-on-the-board`、
  入れただけの機械は `~/src/paradev`。どちらも無ければ `TURN_SRC` で渡す。
* 置き場所: `/Applications/Turn.app`、設定は `apps/desktop/electron-builder.turn.ts`

台本は3つ。`<skill>` はこの SKILL.md の在る所。

| | |
|---|---|
| `<skill>/bootstrap.sh` | 初めての機械。道具を見て、取ってきて、組んで、置く |
| `<skill>/build.sh` | 組む |
| `<skill>/swap.sh` | 終了を待って入れ替え、開き直す |
| `<skill>/install.sh` | この skill 自体を、まだ知らない機械へ置く（下の「別の機械に」） |

## A. 初めての機械に入れる

```
zsh <skill>/bootstrap.sh --check
```

まず見るだけ。足りない道具があれば名前と入れ方を並べて `2` で止まる。**道具は
自分で入れない** — 何が要るかをユーザーに伝えて、入れていいか訊く。要るのは
Xcode のコマンドラインツール、homebrew、**node 22**（v20 だと落ちる）、bun、
そして GitHub への入り口（`gh auth login` か ssh 鍵）。

揃ったら:

```
zsh <skill>/bootstrap.sh
```

取ってくる → `bun install` → 組む（10分前後、`run_in_background` で）→
`/Applications` に置いて開く。すでに Turn が動いている機械では置く所で止まる
（`3`）。そのときは B の流れに移る。

入った後は、その人のログインが要る。**画面は撮れない**ので、最初の画面まで
来たかはユーザーに訊く。

## B. すでに入っている機械を更新する

### 1. 組む前に見る

* `git status --short` … `bun.lock` の未コミット分は**別セッションのもの。触らない**。
* `pgrep -fl 'electron-vite|electron-builder'` … 走っていたら待つ。同じワークツリーで
  別の Claude が作業していることがある。
* 入れ替えるものが本当に新しいか。ソースが前のビルドから動いていないなら、
  組んでも同じものが出るだけなので**組まずに言う**。

### 2. 組む

```
zsh <skill>/build.sh
```

`run_in_background` で。**最後の行が `0` であること**を必ず見る。`localhost:3021`
が焼き込まれていると、起動が「Still restoring your session」で止まる。0 でなければ
入れ替えない。

### 3. 終了を頼む（ここだけは人の手）

**Claude は Turn を終われない。** AppleScript の quit はアプリが確認を出して
`-128`（ユーザによってキャンセル）で戻り、`kill` は安全判定に止められる。だから
先に見張りを仕掛けてから、ユーザーに **⌘Q** を頼む。

```
zsh <skill>/swap.sh        # run_in_background で
```

落ちた瞬間に、退避 → コピー → 退避を消す → 開き直す、まで走る。**「開き直さないで
ください」と伝える**（見張りが開ける）。コピー直後の初回起動は Gatekeeper の検査で
40秒ほど黙る。止まったように見えても殺さない。

### 4. 入ったか確かめる

```
shasum -a 256 /Applications/Turn.app/Contents/Resources/app.asar \
  "$(zsh -c 'source <skill>/common.sh; turn_built "$(turn_src)"')"/Contents/Resources/app.asar
```

同じなら入っている。起動のログは `~/Library/Logs/Paradev-turn/main.log`。
画面の中身まで確かめたいときは、終了せずに読める（記憶の
`turn-inspect-without-restart`: `kill -USR1` で inspector を開く）。
見た目の最終確認はユーザーに頼む。

### 5. コミット・マージ・push

**頼まれたときだけ。** `land-on-the-board` でコミット →
`~/src/paradev` で `git merge --ff-only land-on-the-board` → `git push origin main`。
push が安全判定で止まることがある（特に更新機構や権限まわりを触ったコミット）。
そのときは粘らず、ユーザーにこの1行を渡す:

```
! git -C ~/src/paradev push origin main
```

## 詰まる所

1. **node は v22。** 既定の v20 だと `electron.vite.config.ts` が
   `ERR_UNKNOWN_FILE_EXTENSION` で落ちる。build.sh が PATH の先頭に置いている。
2. **`.env` は退避する。** 置いたままだとアプリがワークツリーの名前を名乗る。
   build.sh が、有るときだけ退避して、終わったら戻す。
3. **`.env` を丸ごと環境に積まない。** `NEXT_PUBLIC_API_URL=http://localhost:3021` が
   焼き込まれて起動が止まる。既定の無い必須は `SAZABI_OTLP_URL_HOST_SERVICE` の1つだけ。
4. **`adm-zip`。** upstream の `overrides` と `electron-chrome-web-store` の要求が
   噛み合わず electron-builder が落ちる。`common.sh` の `turn_patch_deps` が
   node_modules の中の要求だけ広げる（リポジトリは触らない）。`bun install` の
   たびに消えるので、build.sh が毎回通している。
5. **`pgrep -f` にアプリの道を渡さない。** 自分の台本の命令行に当たって、永久に
   「まだ動いている」と言い続ける。`pgrep -x "Superset Turn"` を使う。
6. **出来上がりの場所は機械による。** Apple Silicon は `release/mac-arm64/`、
   Intel は `release/mac-x64/`。決め打ちにしない（`turn_built` が探す）。

## 文字を足したときは

`msg()` や `<Trans>` を足したら、**焼いた版では辞書に無い id がそのまま出る**
（`-pEnP2` のような）。`packages/i18n` で `bun run extract` → 18言語すべてに訳を
入れる → `bun run compile`（`--strict` なので1つでも欠けると落ちる）。

## 別の機械に、この skill ごと

**この skill の本体はこのリポジトリ**（`plugins/turn/skills/turn-update/`）。公開
リポジトリで、ルートが marketplace を兼ねているので、clone は要らない。

Claude Code が入っている機械なら、これだけ:

```
claude plugin marketplace add goto-yuta/Paradev
claude plugin install turn@superset
```

Claude の中からなら `/plugin marketplace add goto-yuta/Paradev` →
`/plugin install turn@superset`。あとは `/turn-update` が、取ってくる所から
`/Applications` に置く所までやる。

**まだ何も無い機械**なら、1行で skill を置いて、そのまま Turn まで入れられる:

```
curl -fsSL https://raw.githubusercontent.com/goto-yuta/Paradev/main/plugins/turn/skills/turn-update/install.sh | zsh -s -- --all
```

`--all` を外せば、skill を `~/.claude/skills/turn-update/` に置くだけで止まる。
