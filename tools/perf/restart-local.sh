#!/bin/bash
# rebuilds the Worker (and waits for the inspector, not for a request, so that a profile can start before the first one) and restarts the local `wrangler dev` (port 18911, inspector 9229) that tools/perf/cdp-profile.ts profiles
cd "$(dirname "$0")/../../apps/api" || exit 1
pkill -f "wrangler dev --port 18911" ; sleep 1
../../node_modules/.bin/vp build > /dev/null 2>&1 || exit 1
(nohup ../../node_modules/.bin/wrangler dev --port 18911 --inspector-port 9229 > "${TMPDIR:-/tmp}/wdev.log" 2>&1 &)
for i in $(seq 1 40); do curl -s localhost:9229/json > /dev/null && exit 0; sleep 1; done
exit 1
