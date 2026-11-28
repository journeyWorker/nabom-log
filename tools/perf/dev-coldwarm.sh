#!/bin/bash
# tools/perf/dev-coldwarm.sh <label> [idle seconds]: deploys this tree to the DEV Worker, then asks the same requests cold and
# warm (tools/perf/dev-coldwarm.ts) under `wrangler tail` and prints them in order (tools/perf/tail-sequence.py).
set -e
label=${1:-cw}
root=$(cd "$(dirname "$0")/../.." && pwd)
cd "$root"
(cd apps/api && bun "$root/tools/perf/with-profile.ts" ../../node_modules/.bin/vp build > /dev/null && bun "$root/tools/perf/with-profile.ts" ../../node_modules/.bin/wrangler deploy 2>&1 | grep -i "Startup\|Total Upload")
bun tools/perf/with-profile.ts bun tools/dev-session.ts --out "$TMPDIR/perf-cw.cookie" --id "usr_perf$label" --email "perf-$label@example.test" > /dev/null
(cd apps/api && timeout 300 bun "$root/tools/perf/with-profile.ts" ../../node_modules/.bin/wrangler tail nabom-log-dev --format json > "$TMPDIR/tail-$label.jsonl" 2>/dev/null &)
sleep 15
bun tools/perf/dev-coldwarm.ts https://nabom-log-dev.itmnext13.workers.dev "$TMPDIR/perf-cw.cookie" ${2:-}
sleep 8
python3 tools/perf/tail-sequence.py "$TMPDIR/tail-$label.jsonl"
