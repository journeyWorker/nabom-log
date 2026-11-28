#!/usr/bin/env bash
# ff.sh <branch-on-origin>: wait for every PR check, fast-forward main only when all passed.
set -u
b="$1"
cd "$(dirname "$0")/../.." || exit 1
sleep 30
gh pr checks "$b" --watch --interval 30 >/dev/null 2>&1
gh pr checks "$b" --json name,bucket --jq '.[] | "\(.name) \(.bucket)"'
ok=$(gh pr checks "$b" --json bucket --jq 'length > 0 and all(.[]; .bucket == "pass")')
if [ "$ok" = "true" ]; then
  git fetch -q origin
  git push -q origin "$(git rev-parse "origin/$b")":refs/heads/main && echo FF-PUSHED
else
  echo NOT-MERGED
fi
