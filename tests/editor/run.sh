#!/usr/bin/env bash
# Runs the editor test pages in headless Chrome and prints their results.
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
	profile="$(mktemp -d)"
	# perl alarm: a hung page (e.g. navigated away) fails the run instead of blocking.
	out="$(perl -e 'alarm shift; exec @ARGV' 90 "$CHROME" --headless=new --disable-gpu --no-first-run --no-default-browser-check \
		--user-data-dir="$profile" --window-size="$w,$h" --allow-file-access-from-files \
		--virtual-time-budget=20000 --dump-dom "$url" 2>/dev/null)"
	rm -rf "$profile"
	result="$(printf '%s' "$out" | sed -n '/<pre id="altegena-test-results">/,/<\/pre>/p' \
		| sed -e 's/.*<pre id="altegena-test-results">//' -e 's/<\/pre>.*//' \
		-e 's/&lt;/</g' -e 's/&gt;/>/g' -e 's/&quot;/"/g' -e 's/&amp;/\&/g')"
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

exit $STATUS
