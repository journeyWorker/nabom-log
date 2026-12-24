#!/usr/bin/env bash
# ff.sh <land-branch> [sha]: wait for every check of the open PR land/<land-branch> on journeyWorker/nabom-log, and
# fast-forward main only when `check` and `atip` pass and every other bucket is `pass` or `skipping`. `agent-review` is
# another agent's answer: it is not waited for (it stays pending until one is given), and one that says no holds main.
# The JSON buckets decide, not the table's display or the exit code alone. Allow six retries for unreported checks.
# The PR is the open one whose head is the commit: a branch name also names every closed or merged PR that once had it,
# and `gh pr checks <branch>` falls back to one of those, whose checks are another commit's (PR #43, merged at d87f88db,
# let bd46e543 onto main with no CI), and `--head` names a fork's PR of the same branch name too (GitHub takes no owner
# there). So the PR is found among the open ones of this repository, its checks are read by its number, and its head is
# held to the commit before the checks are read and again before main moves; anything else stops with the reason.
set -u
b="land/${1#land/}"
repo=journeyWorker/nabom-log
cd "$(dirname "$0")/../.." || exit 1
sha="${2:-$(git rev-parse "public/$b" 2>/dev/null)}"
[ -n "$sha" ] || { echo NO-SHA; exit 1; }
transient='HTTP 5[0-9][0-9]|could not resolve|timeout'

# sets `pr` to the number of this repository's open PR of the branch on main, once its head is the commit; stops otherwise
hold_head() {
  local found head
  while :; do
    found=$(gh pr list -R "$repo" --head "$b" --base main --state open --json number,headRefOid,isCrossRepository --jq '.[] | select(.isCrossRepository | not) | "\(.number) \(.headRefOid)"' 2>&1) && break
    grep -qiE "$transient" <<<"$found" || { echo "PR-UNREAD: $found"; exit 1; }
    sleep 30
  done
  [ -n "$found" ] || { echo "NO-OPEN-PR: $b has no open PR on main (a closed or merged one of that name is another commit's)"; exit 1; }
  read -r pr head <<<"$found"
  [ "$head" = "$sha" ] || { echo "HEAD-NOT-PUSHED: PR #$pr of $b is at $head, not $sha: its checks are not this commit's"; exit 1; }
}

sleep 30
hold_head
empty_retries=0
while :; do
  if ! out=$(gh pr checks "$pr" -R "$repo" --json name,bucket --jq '.[] | [.name, .bucket] | @tsv' 2>&1); then
    if [[ "$out" == *"no checks reported"* ]]; then
      out=
    elif grep -qiE "$transient" <<<"$out"; then
      sleep 30
      continue
    else
      echo "NOT-MERGED: $out"
      exit 1
    fi
  fi
  if [ -z "$out" ]; then
    if [ "$empty_retries" -ge 6 ]; then echo "NOT-MERGED: no checks reported"; exit 1; fi
    empty_retries=$((empty_retries + 1))
    sleep 30
    continue
  fi
  check_passed=false atip_passed=false pending=false failed=false dispatch=false
  while IFS=$'\t' read -r name bucket; do
    [ -n "$name" ] || continue
    case "$bucket" in
      pass)
        case "$name" in
          check) check_passed=true ;;
          atip) atip_passed=true ;;
        esac
        ;;
      skipping) if [ "$name" != main-failed ]; then dispatch=true; fi ;;
      pending) if [ "$name" != agent-review ]; then pending=true; fi ;;
      fail | cancel) failed=true ;;
      *) echo "NOT-MERGED: unknown check bucket '$bucket' for $name"; exit 1 ;;
    esac
  done <<<"$out"
  if [ "$pending" = true ]; then sleep 30; continue; fi
  break
done
awk -F'\t' 'NF>=2{print $1" "$2}' <<<"$out"
if [ "$check_passed" = true ] && [ "$atip_passed" = true ] && [ "$failed" = false ]; then
  # a push to the branch while the checks ran makes them another commit's
  hold_head
  git fetch -q public
  git push -q public "$sha":refs/heads/main && echo FF-PUSHED || exit 1
  # main's push starts no run on this repository (its CI history has no push event), so a PR whose release-only jobs
  # (e2e, web-dawn) were skipping lands with them never run. A manual run is a run of every job, and main is now this
  # very commit: one that already ended in success on it (the branch's) is that run, and its address is printed. With
  # none, or when the list cannot be read, they run on main now, by hand, as the nightly would.
  # `main-failed` skips on every PR (it only reports a run on main) and says nothing about what ran.
  dispatched=0
  if [ "$dispatch" = true ]; then
    full=$(gh run list -R "$repo" --workflow CI --commit "$sha" --event workflow_dispatch --status success --limit 1 --json url --jq '.[0].url // empty') || full=
    if [ -n "$full" ]; then
      echo "MAIN-CI-ALREADY-PASSED: $full"
    else
      gh workflow run CI -R "$repo" --ref main && echo "MAIN-CI-DISPATCHED: gh run list -R $repo --event workflow_dispatch --limit 1" || dispatched=1
    fi
  fi
  # The commit is main's now, so the branch goes. Not before GitHub says the PR is merged (a head deleted earlier closes
  # the PR instead), not while an open PR is to be merged into it (GitHub closes that one with its base), and not when it
  # has moved on since. A branch that stays is named with why.
  state=
  for _ in 1 2 3 4 5 6; do
    state=$(gh pr view "$pr" -R "$repo" --json state --jq .state) || state=
    [ "$state" = MERGED ] && break
    sleep 10
  done
  onto=$(gh pr list -R "$repo" --base "$b" --state open --json number --jq length) || onto=
  if [ "$state" != MERGED ] || [ "$onto" != 0 ]; then
    echo "BRANCH-KEPT: $b (PR #$pr is ${state:-unread}, open PRs onto it: ${onto:-unread})"
  elif git push -q --force-with-lease="refs/heads/$b:$sha" public ":refs/heads/$b"; then
    echo "BRANCH-DELETED: $b"
  else
    echo "BRANCH-KEPT: $b (it is no longer at $sha, or the push was refused)"
  fi
  # main has the commit either way; a full run that did not start is still the caller's to know
  exit "$dispatched"
else
  echo NOT-MERGED
  exit 1
fi
