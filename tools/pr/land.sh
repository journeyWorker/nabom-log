#!/usr/bin/env bash
# land.sh <worktree> <pr-branch> <title> <body>: rebase the worktree's HEAD on origin/main, open the PR, merge only when every check passed.
set -u
wt="$1"; b="$2"; title="$3"; body="$4"
here="$(cd "$(dirname "$0")" && pwd)"
cd "$wt" || exit 1
git fetch -q origin
git rebase -q origin/main || { echo REBASE-FAILED; git rebase --abort; exit 1; }
git push -q -f origin HEAD:refs/heads/"$b"
cd "$here/../.." || exit 1
gh pr view "$b" >/dev/null 2>&1 || gh pr create --base main --head "$b" --title "$title" --body "$body" | tail -1
"$here/ff.sh" "$b"
