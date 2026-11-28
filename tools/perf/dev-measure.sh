#!/bin/bash
# tools/perf/dev-measure.sh <label>: deploys this tree to the DEV Worker, makes two fresh test persons (usr_perf…), runs
# tools/perf/dev-run.ts under `wrangler tail` and prints the CPU of each kind of request (tools/perf/tail-report.py).
# Needs TMPDIR, NABOM_DEV_SECRET_FILE (the dev Worker's BETTER_AUTH_SECRET in a file) and the `personal` cf profile.
set -e
label=${1:-run}
root=$(cd "$(dirname "$0")/../.." && pwd)
cd "$root"
run() { (cd "$root/apps/api" && bun "$root/tools/perf/with-profile.ts" "$@"); }
run ../../node_modules/.bin/vp build > /dev/null
run ../../node_modules/.bin/wrangler deploy 2>&1 | grep -i "Startup\|Total Upload"
for p in a b; do bun tools/perf/with-profile.ts bun tools/dev-session.ts --out "$TMPDIR/perf-$p.cookie" --id "usr_perf$label$p" --email "perf-$label$p@example.test" > /dev/null; done
(cd apps/api && timeout 600 bun "$root/tools/perf/with-profile.ts" ../../node_modules/.bin/wrangler tail nabom-log-dev --format json > "$TMPDIR/tail-$label.jsonl" 2>/dev/null &)
sleep 12
bun tools/perf/dev-run.ts https://nabom-log-dev.itmnext13.workers.dev "$TMPDIR/perf-a.cookie" "$TMPDIR/perf-b.cookie" "${BUNDLE:-$TMPDIR/bundles/b600.json}"
sleep 8
python3 tools/perf/tail-report.py "$TMPDIR/tail-$label.jsonl"
