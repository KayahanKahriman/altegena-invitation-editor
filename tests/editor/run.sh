#!/usr/bin/env bash
# Runs the editor test pages in headless Chrome (via cdp.mjs, Node >= 22) and the PHP checks in tests/php/.
# Usage: bash tests/editor/run.sh   (exit 1 when any run has failures)
set -u

DIR="$(cd "$(dirname "$0")" && pwd)"
CHROME="${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"
STATUS=0

# page[?query] width height
RUNS=(
	"unit.html 390 844"
	"ui.html 390 844"
	"ui.html 1280 800"
	"ui.html?theme=hostile 390 844"
)

for run in "${RUNS[@]}"; do
	read -r page w h <<< "$run"
	file="${page%%\?*}"
	if [ ! -f "$DIR/$file" ]; then
		continue
	fi
	url="file://$(printf '%s' "$DIR/$page" | sed 's/ /%20/g')"
	# cdp.mjs emulates the device size exactly (a plain --window-size cannot go below 500px).
	result="$(perl -e 'alarm shift; exec @ARGV' 90 node "$DIR/cdp.mjs" results "$url" "$w" "$h")"
	echo "== $page @ ${w}x${h}"
	if [ -z "$result" ]; then
		echo "NO RESULTS (page crashed or timed out)"
		STATUS=1
		continue
	fi
	echo "$result"
	if ! printf '%s' "$result" | grep -q 'DONE pass=[0-9]* fail=0'; then
		STATUS=1
	fi
done

# Pure PHP checks (no WordPress needed).
for t in "$DIR"/../php/*-test.php; do
	[ -f "$t" ] || continue
	echo "== php $(basename "$t")"
	if ! php "$t" | tail -1; then
		STATUS=1
	fi
done

exit $STATUS
