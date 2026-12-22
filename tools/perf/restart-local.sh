#!/bin/bash
# rebuilds the local Worker (and waits for the inspector, not for a request, so that a profile can start before the first one) and restarts it as built (`vp preview`, port 18911, inspector 9229) for tools/perf/cdp-profile.ts to profile
cd "$(dirname "$0")/../../apps/api" || exit 1
pkill -f "preview --port 18911" ; sleep 1
../../node_modules/.bin/cf build --mode development > /dev/null 2>&1 || exit 1
(nohup ../../node_modules/.bin/vp preview --port 18911 --strictPort > "${TMPDIR:-/tmp}/wdev.log" 2>&1 &)
for i in $(seq 1 40); do curl -s localhost:9229/json | grep -q webSocketDebuggerUrl && exit 0; sleep 1; done
exit 1
