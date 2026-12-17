#!/bin/zsh
# Claude がまだこの skill を知らない機械に、skill だけを置く。
#
#   curl -fsSL https://raw.githubusercontent.com/goto-yuta/Paradev/main/plugins/turn/skills/turn-update/install.sh | zsh
#
# そのまま Turn まで入れるなら、末尾に --all:
#
#   curl -fsSL .../install.sh | zsh -s -- --all
#
# Claude Code が入っている機械なら、こちらの方が筋が良い（更新も効く）:
#
#   claude plugin marketplace add goto-yuta/Paradev
#   claude plugin install turn@superset
set -e
RAW=${TURN_RAW:-https://raw.githubusercontent.com/goto-yuta/Paradev/main/plugins/turn/skills/turn-update}
DEST=$HOME/.claude/skills/turn-update
mkdir -p "$DEST"
for f in SKILL.md common.sh build.sh swap.sh bootstrap.sh install.sh; do
	curl -fsSL "$RAW/$f" -o "$DEST/$f"
done
chmod +x "$DEST"/*.sh
echo "置きました: $DEST"
if [ "$1" = "--all" ]; then
	exec zsh "$DEST/bootstrap.sh"
fi
echo "次: claude を起こして /turn-update、または zsh $DEST/bootstrap.sh --check"
