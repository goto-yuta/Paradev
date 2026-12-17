# 置き場所の決め方。3つの台本が同じ答えを出すように、ここに1つだけ置く。
#
# TURN_SRC が与えられていればそれ。無ければ、この機械に有る方を使う:
# 開発機はワークツリー、入れただけの機械は素のクローン。
# TURN_SRC が指す所も、本当にソースが有るときだけ答える。まだ取ってきて
# いない所を渡されることがある（bootstrap の行き先）ので、有無は見る。
turn_src() {
	if [ -n "$TURN_SRC" ]; then
		[ -d "$TURN_SRC/apps/desktop" ] || return 1
		printf '%s\n' "$TURN_SRC"; return 0
	fi
	for p in \
		"$HOME/.paradev/worktrees/paradev-kai/land-on-the-board" \
		"$HOME/src/paradev"
	do
		[ -d "$p/apps/desktop" ] && { printf '%s\n' "$p"; return 0; }
	done
	return 1
}

# 組み上がった Turn.app。Apple Silicon なら mac-arm64、Intel なら mac-x64 に出る。
# 名前を決め打ちにすると、片方の機械でだけ「組んだのに見つからない」になる。
turn_built() {
	ls -d "$1"/apps/desktop/release/mac*/Turn.app 2>/dev/null | head -1
}

# upstream を取り込むと、`overrides` の adm-zip 0.6.1 と
# electron-chrome-web-store の要求 ^0.5.16 が噛み合わず、electron-builder が
# 「production dependency not found」で落ちる。実際に動くのは 0.6.1 なので、
# node_modules の中の要求だけ広げる。リポジトリは触らない。
# bun install のたびに消えるので、install の後は毎回これを通す。
turn_patch_deps() {
	local found=0
	for f in "$1"/node_modules/.bun/electron-chrome-web-store@*/node_modules/electron-chrome-web-store/package.json; do
		[ -f "$f" ] || continue
		perl -pi -e 's/"adm-zip": "\^0\.5\.16"(?! \|\|)/"adm-zip": "^0.5.16 || ^0.6.0"/' "$f"
		found=1
	done
	[ "$found" = 1 ] && echo "adm-zip の要求を確かめた（狭ければ広げた）" || echo "adm-zip: 対象なし（新しい upstream なら要らない）"
	return 0
}
