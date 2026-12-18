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
# 初めて実行する束は、署名検査が済むまで起動が待たされる。655MB あるので、
# 運が悪いと数分になる（2026-12-18 に 5分51秒）。先に検査を済ませ、asar を
# 一度読んでおくと、その待ちはここで終わる。失敗しても起動は妨げない。
codesign --verify --quiet "$APP" 2>/dev/null || true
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
