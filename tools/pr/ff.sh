#!/usr/bin/env bash
# ff.sh <land-branch> [sha]: wait for every check of the PR land/<land-branch> on journeyWorker/nabom-log, and fast-forward
# main to the commit only when every check's state is `pass` or `skipping` (a job only a release runs), with at least one
# `pass`. The state column of `gh pr checks` decides, not its exit code; `no checks` and an HTTP 5xx mean wait.
set -u
b="land/${1#land/}"
repo=journeyWorker/nabom-log
cd "$(dirname "$0")/../.." || exit 1
sha="${2:-$(git rev-parse "public/$b" 2>/dev/null)}"
[ -n "$sha" ] || { echo NO-SHA; exit 1; }
sleep 30
while :; do
  out=$(gh pr checks "$b" -R "$repo" 2>&1)
  if grep -qiE 'no checks|HTTP 5[0-9][0-9]|could not resolve|timeout' <<<"$out"; then sleep 30; continue; fi
  # the state is the second column: pass, fail, pending, skipping, cancel
  if awk -F'\t' 'NF>=2 && ($2=="pending"||$2=="queued"||$2=="in_progress"){f=1} END{exit !f}' <<<"$out"; then sleep 30; continue; fi
  break
done
awk -F'\t' 'NF>=2{print $1" "$2}' <<<"$out"
if awk -F'\t' 'NF>=2{n++; if($2=="pass")p++; else if($2!="skipping")bad=1} END{exit !(p>0 && !bad)}' <<<"$out"; then
  git fetch -q public
  git push -q public "$sha":refs/heads/main && echo FF-PUSHED
else
  echo NOT-MERGED
fi
