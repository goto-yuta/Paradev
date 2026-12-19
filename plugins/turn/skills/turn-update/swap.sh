#!/bin/zsh
# Turn が終わるのを待って入れ替え、開き直す。終了そのものは人の手で。
set -e
source "${0:A:h}/common.sh"
ROOT=$(turn_src) || { echo "Turn のソースが見つからない"; exit 1; }
SRC=$(turn_built "$ROOT")
APP=/Applications/Turn.app
ASIDE=$APP.claude-aside
[ -n "$SRC" ] || { echo "組んだものが無い。先に build.sh"; exit 1; }
# 入れ替える前にもう一度見る。build.sh の数字を読み飛ばしても、壊れた版が
# /Applications に入らないように（2026-12-19 に読み飛ばして1回入れた）。
BAKED=$(grep -ao "localhost:3021" "$SRC/Contents/Resources/app.asar" | wc -l | tr -d ' ')
[ "$BAKED" = 0 ] || {
	echo "組んだ版に localhost:3021 が $BAKED 個ある。入れ替えない。組み直すこと。"
	exit 2
}
# 名前で見る。pgrep -f にアプリの道を渡すと、この台本自身に当たって永久に待つ。
until ! pgrep -x "Superset Turn" >/dev/null; do sleep 1; done
echo "turn gone: $(date +%H:%M:%S)"
[ -d "$APP" ] && mv "$APP" "$ASIDE"
cp -R "$SRC" "$APP"
rm -rf "$ASIDE"
echo "swapped: $(date +%H:%M:%S)"
# この機械には Falcon（Endpoint Security）が入っていて、組み直すたびに
# 署名の変わる 655MB の束を初めて「実行」するとき、調べ終わるまで open() が
# 返らない。2026-12-18 に 5分51秒と 2分超。署名検査やファイル読みでは起きず、
# 実行で起きるので、ここで一度だけ素の node として起こして終わらせる
# （窓は開かない）。これで待ちは台本の中で終わる。失敗しても起動は妨げない。
ELECTRON_RUN_AS_NODE=1 "$APP/Contents/MacOS/Superset Turn" -e "process.exit(0)" \
  >/dev/null 2>&1 || true
cat "$APP/Contents/Resources/app.asar" > /dev/null 2>&1 || true
echo "warmed: $(date +%H:%M:%S)"
open -a "$APP"
until pgrep -x "Superset Turn" >/dev/null; do sleep 1; done
echo "opened: $(date +%H:%M:%S)"
# 窓が出るまで。長びいたら、どこで止まっているかを控える（画面は見えない）。
PID=$(pgrep -x "Superset Turn")
LOG=~/Library/Logs/Paradev-turn/main.log
WAS=$(wc -l < "$LOG" 2>/dev/null || echo 0)
for i in {1..90}; do
  NOW=$(wc -l < "$LOG" 2>/dev/null || echo 0)
  [ "$NOW" -gt "$WAS" ] && { echo "running: $(date +%H:%M:%S) (${i}s)"; exit 0; }
  [ "$i" = 60 ] && sample "$PID" 2 -file "${TMPDIR:-/tmp}/turn-slow-start.txt" >/dev/null 2>&1 &
  sleep 1
done
echo "まだ起動ログが出ない。止まっている場所は ${TMPDIR:-/tmp}/turn-slow-start.txt"
