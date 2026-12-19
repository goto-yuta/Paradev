#!/bin/zsh
# Turn を組む。詰まる所は SKILL.md に書いてある。
set -e
export PATH=/opt/homebrew/opt/node@22/bin:/opt/homebrew/bin:$HOME/.bun/bin:$PATH
source "${0:A:h}/common.sh"

ROOT=$(turn_src) || { echo "Turn のソースが見つからない。TURN_SRC を渡すか、bootstrap.sh で入れる"; exit 1; }
echo "src: $ROOT"
cd "$ROOT"

# 初めての機械、または upstream を取り込んだ後。
if [ ! -d node_modules ]; then
	echo "--- bun install ---"
	bun install
fi
turn_patch_deps "$ROOT"

# 2つ同時に組んではいけない。片方が .env を退避している間にもう片方が始まる
# と、退避する物が無いので何もせず、先に終わった方が .env を戻し、まだ組んで
# いる方がそれを読む。localhost:3021 が焼き込まれ、起動が途中で止まる。
# 2026-12-19 に実際にこれで1回壊した。
LOCK="$ROOT/.turn-build.lock"
if ! mkdir "$LOCK" 2>/dev/null; then
	echo "このワークツリーで別のビルドが走っている（$LOCK）。終わるのを待つこと。"
	echo "本当に残骸なら rmdir \"$LOCK\""
	exit 1
fi

# .env は置いたままだとアプリがワークツリーの名前を名乗る。新品のクローンには
# そもそも無いので、有るときだけ退避する（無いのに mv すると set -e で死ぬ）。
cleanup() {
	[ -f "$ROOT/.env.claude-aside" ] && mv -f "$ROOT/.env.claude-aside" "$ROOT/.env"
	rmdir "$LOCK" 2>/dev/null
	return 0
}
trap cleanup EXIT
[ -f .env ] && mv .env .env.claude-aside

cd apps/desktop
# URL 系には本番の既定値が入っていて、既定の無い必須はこの1つだけ。.env を
# 丸ごと積むと localhost:3021 が焼き込まれ、起動が途中で止まる。
env -u SUPERSET_WORKSPACE_NAME -u SUPERSET_HOME_DIR -u PARADEV_HOME_DIR \
    SAZABI_OTLP_URL_HOST_SERVICE=https://otlp.intake.sazabi.invalid \
    bun run prebuild:turn
env -u SUPERSET_WORKSPACE_NAME -u SUPERSET_HOME_DIR -u PARADEV_HOME_DIR \
    SAZABI_OTLP_URL_HOST_SERVICE=https://otlp.intake.sazabi.invalid \
    bun run build:turn

APP=$(turn_built "$ROOT")
[ -n "$APP" ] || { echo "組んだはずの Turn.app が見つからない"; exit 1; }
echo "built: $APP"
echo "--- asar check (0 でなければ入れ替えない) ---"
BAKED=$(grep -ao "localhost:3021" "$APP/Contents/Resources/app.asar" | wc -l | tr -d ' ')
echo "$BAKED"
[ "$BAKED" = 0 ] || { echo "localhost:3021 が焼き込まれている。この版は使えない。"; exit 2; }
