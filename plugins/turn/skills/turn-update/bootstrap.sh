#!/bin/zsh
# 初めての機械に Turn を入れる。
#
#   zsh bootstrap.sh --check   揃っているものと足りないものを言うだけ
#   zsh bootstrap.sh           取ってきて、組んで、/Applications に置く
#
# 足りない道具は自分では入れない。何を入れればいいかを言って止まる。
# 人の機械に勝手に homebrew を入れたりしないため。
set -e
source "${0:A:h}/common.sh"
REPO=${TURN_REPO:-https://github.com/goto-yuta/Paradev.git}
DEST=${TURN_SRC:-$HOME/src/paradev}
CHECK_ONLY=0
[ "$1" = "--check" ] && CHECK_ONLY=1

missing=()
note() { echo "  $1"; }

echo "=== この機械 ==="
note "$(uname -s) $(uname -m)"
[ "$(uname -s)" = Darwin ] || { echo "macOS 用のアプリです（$(uname -s) では組めません）"; exit 1; }

echo "=== 道具 ==="
if xcode-select -p >/dev/null 2>&1; then note "Xcode CLT: $(xcode-select -p)"
else missing+=("Xcode のコマンドラインツール → xcode-select --install"); fi

if command -v git >/dev/null; then note "git: $(git --version | head -1)"
else missing+=("git（Xcode CLT に入っています）"); fi

if command -v brew >/dev/null; then note "brew: $(brew --version | head -1)"
else missing+=("homebrew → https://brew.sh の1行"); fi

NODE22=/opt/homebrew/opt/node@22/bin/node
if [ -x "$NODE22" ]; then note "node@22: $($NODE22 -v)"
elif command -v node >/dev/null && [ "${$(node -v)#v}" -ge 22 ] 2>/dev/null; then note "node: $(node -v)（22 以上）"
else missing+=("node 22 → brew install node@22  ※ v20 だとビルドが落ちます"); fi

if command -v bun >/dev/null || [ -x "$HOME/.bun/bin/bun" ]; then
	note "bun: $(${commands[bun]:-$HOME/.bun/bin/bun} --version)"
else missing+=("bun → brew install oven-sh/bun/bun"); fi

echo "=== ソース ==="
if SRC=$(turn_src); then note "有り: $SRC"
else
	note "無し → $DEST に取ってくる（$REPO）"
	if ! git ls-remote "$REPO" HEAD >/dev/null 2>&1; then
		missing+=("GitHub への入り口。$REPO が読めません → gh auth login か ssh 鍵")
	fi
fi

if [ ${#missing[@]} -gt 0 ]; then
	echo
	echo "=== 足りないもの ==="
	for m in "${missing[@]}"; do echo "  * $m"; done
	exit 2
fi
echo
echo "揃っています。"
[ "$CHECK_ONLY" = 1 ] && exit 0

if ! SRC=$(turn_src); then
	echo "=== 取ってくる ==="
	mkdir -p "$(dirname "$DEST")"
	git clone "$REPO" "$DEST"
	export TURN_SRC=$DEST
	SRC=$DEST
fi

echo "=== 組む（10分前後） ==="
TURN_SRC=$SRC zsh "${0:A:h}/build.sh"

APP=$(turn_built "$SRC")
echo "=== 置く ==="
if pgrep -x "Superset Turn" >/dev/null; then
	echo "すでに Turn が動いています。終了（⌘Q）してもらってから swap.sh を走らせてください。"
	exit 3
fi
[ -d /Applications/Turn.app ] && rm -rf /Applications/Turn.app
cp -R "$APP" /Applications/Turn.app
open -a /Applications/Turn.app
echo "入れました: /Applications/Turn.app"
