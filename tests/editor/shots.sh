#!/usr/bin/env bash
# Headless screenshots of the editor states for visual review.
# Usage: bash tests/editor/shots.sh [state ...]   (default: trigger step3 sheet review share)
# Output: $TMPDIR/altegena-shots/<state>-<w>x<h>.png
set -u

DIR="$(cd "$(dirname "$0")" && pwd)"
CHROME="${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"
OUT="${TMPDIR:-/tmp}/altegena-shots"
mkdir -p "$OUT"

STATES=("$@")
[ ${#STATES[@]} -eq 0 ] && STATES=(trigger step3 sheet review share)
SIZES=("360 740" "390 844" "430 932" "1280 800" "1920 1080")

for state in "${STATES[@]}"; do
	for size in "${SIZES[@]}"; do
		read -r w h <<< "$size"
		url="file://$(printf '%s' "$DIR/ui.html?shot=$state" | sed 's/ /%20/g')"
		perl -e 'alarm shift; exec @ARGV' 60 node "$DIR/cdp.mjs" shot "$url" "$w" "$h" "$OUT/$state-${w}x$h.png"
		echo "$OUT/$state-${w}x$h.png"
	done
done
