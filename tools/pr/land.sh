#!/usr/bin/env bash
# land.sh <worktree> <land-branch> <title> <body> [chain]: put the worktree's HEAD on the public repository (journeyWorker/nabom-log)
# as the branch land/<land-branch>, open the PR there, and fast-forward main only when its check buckets allow it (ff.sh).
# The commits are the worktree's own, by journeyWorker; the PR never carries the private documents.
set -u
wt="$1"; b="${2#land/}"; title="$3"; body="$4"
here="$(cd "$(dirname "$0")" && pwd)"
repo=journeyWorker/nabom-log
author=(-c user.name=journeyWorker -c user.email=6878608+journeyWorker@users.noreply.github.com)
private='^(docs/research/|docs/reviews/|docs/architecture/reviews/)'
cd "$wt" || exit 1
git fetch -q public || exit 1
# A history with merges (a release that joined several branches) goes up as one commit: replaying it linearly would
# meet again every conflict its merges already resolved.
if [ -n "$(git rev-list --merges public/main..HEAD)" ]; then
  git merge-base --is-ancestor public/main HEAD || { echo "MERGES-NOT-ON-MAIN: merge public/main into the branch first"; exit 1; }
  git reset -q --soft public/main && git "${author[@]}" commit -q -m "$title" -m "$body" || { echo SQUASH-FAILED; exit 1; }
else
  git "${author[@]}" rebase -q --exec "git ${author[*]} commit -q --amend --no-edit --reset-author" public/main || { echo REBASE-FAILED; git rebase --abort; exit 1; }
fi
# a commit of the PR that touches a private path would publish it
if leaked=$(git diff --name-only public/main HEAD | grep -E "$private") && [ -n "$leaked" ]; then
  echo "PRIVATE-PATH-IN-PR (not pushed):"; echo "$leaked"; exit 1
fi
if leaked=$(git log --name-only --format= public/main..HEAD | grep -E "$private") && [ -n "$leaked" ]; then
  echo "PRIVATE-PATH-IN-A-COMMIT (not pushed):"; echo "$leaked" | sort -u; exit 1
fi
sha=$(git rev-parse HEAD)
git push -q -f public HEAD:refs/heads/land/"$b" || exit 1
# this repository's open PR of the branch, or a new one: `gh pr view <branch>` also finds a closed or merged PR of the same
# name, and `--head` a fork's open one, and the commit would then have no PR of its own to run its checks (ff.sh holds the
# PR's head to it)
open=$(gh pr list -R "$repo" --head land/"$b" --base main --state open --json number,isCrossRepository --jq '.[] | select(.isCrossRepository | not) | .number') || exit 1
# The machine's `gh pr create` is refused, as it records no opener. A session that holds more than one handoff chain has
# to name the PR's.
[ -n "$open" ] || forca pr create --repo "$repo" --base main --head land/"$b" --title="$title" --body="$body" ${5:+--chain="$5"} || exit 1
"$here/ff.sh" "$b" "$sha"
