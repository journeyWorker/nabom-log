#!/bin/bash
# tools/perf/dev-coldwarm.sh <label> [idle seconds]: deploys this tree to the DEV Worker, then asks the same requests cold and
# warm (tools/perf/dev-coldwarm.ts) under `cf observability tail` and prints them in order (tools/perf/tail-sequence.py).
set -e
label=${1:-cw}
root=$(cd "$(dirname "$0")/../.." && pwd)
cd "$root"
bun tools/deploy-dev.ts 2>&1 | grep -i "Startup\|Total Upload"
bun tools/dev-session.ts --out "$TMPDIR/perf-cw.cookie" --id "usr_perf$label" --email "perf-$label@example.test" > /dev/null
(timeout 300 node_modules/.bin/cf observability tail --worker nabom-log-dev --profile personal > "$TMPDIR/tail-$label.jsonl" 2>/dev/null &)
sleep 15
bun tools/perf/dev-coldwarm.ts https://nabom-log-dev.itmnext13.workers.dev "$TMPDIR/perf-cw.cookie" ${2:-}
sleep 8
python3 tools/perf/tail-sequence.py "$TMPDIR/tail-$label.jsonl"
