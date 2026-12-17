#!/bin/zsh
# Turn が終わるのを待って入れ替え、開き直す。終了そのものは人の手で。
set -e
source "${0:A:h}/common.sh"
ROOT=$(turn_src) || { echo "Turn のソースが見つからない"; exit 1; }
SRC=$(turn_built "$ROOT")
APP=/Applications/Turn.app
ASIDE=$APP.claude-aside
[ -n "$SRC" ] || { echo "組んだものが無い。先に build.sh"; exit 1; }
# 名前で見る。pgrep -f にアプリの道を渡すと、この台本自身に当たって永久に待つ。
until ! pgrep -x "Superset Turn" >/dev/null; do sleep 1; done
echo "turn gone: $(date +%H:%M:%S)"
[ -d "$APP" ] && mv "$APP" "$ASIDE"
cp -R "$SRC" "$APP"
rm -rf "$ASIDE"
echo "swapped: $(date +%H:%M:%S)"
open -a "$APP"
until pgrep -x "Superset Turn" >/dev/null; do sleep 1; done
echo "opened: $(date +%H:%M:%S)"
