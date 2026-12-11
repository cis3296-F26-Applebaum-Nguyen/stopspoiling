#!/usr/bin/env bash
# Publishes to the gh-pages branch without erasing the other workflow's files (#35).
#
#   scripts/publish-gh-pages.sh docs <build-dir>       replace the docs, keep schedule.json
#   scripts/publish-gh-pages.sh schedule <file.json>   replace schedule.json, keep the docs
#
# Both modes start from the latest gh-pages commit and push without --force. If the other
# workflow pushed in between, the push is rejected and the script starts over from the new
# commit, so neither deployment can overwrite the other's files.
set -euo pipefail

mode="${1:-}"
source_path="${2:-}"
branch="gh-pages"
schedule_name="schedule.json"
max_attempts=5

if [[ "$mode" != "docs" && "$mode" != "schedule" ]] || [[ -z "$source_path" ]]; then
  echo "Usage: $0 docs <build-dir> | schedule <schedule.json>" >&2
  exit 2
fi
if [[ "$mode" == "docs" && ! -f "$source_path/index.html" ]]; then
  echo "::error::Docs build not found: $source_path/index.html is missing." >&2
  exit 2
fi
if [[ "$mode" == "schedule" && ! -f "$source_path" ]]; then
  echo "::error::Schedule file not found: $source_path" >&2
  exit 2
fi
source_path="$(cd "$(dirname "$source_path")" && pwd)/$(basename "$source_path")"

git config user.name "github-actions[bot]"
git config user.email "41898282+github-actions[bot]@users.noreply.github.com"

work="$(mktemp -d)"
cleanup() { git worktree remove --force "$work" 2>/dev/null || true; rm -rf "$work"; }
trap cleanup EXIT

for attempt in $(seq 1 "$max_attempts"); do
  echo "Publishing $mode to $branch (attempt $attempt of $max_attempts)"
  git worktree remove --force "$work" 2>/dev/null || true
  rm -rf "$work"

  if git fetch --quiet --depth=1 origin "$branch"; then
    git worktree add --quiet --detach "$work" FETCH_HEAD
  else
    # First publish ever: start an empty branch.
    git worktree add --quiet --detach "$work"
    git -C "$work" checkout --quiet --orphan "$branch-new"
    git -C "$work" rm -rf --quiet . 2>/dev/null || true
  fi

  if [[ "$mode" == "docs" ]]; then
    # Remove everything except git data and the schedule, then copy in the new build.
    find "$work" -mindepth 1 -maxdepth 1 ! -name .git ! -name "$schedule_name" -exec rm -rf {} +
    # The docs build must never carry its own schedule.json over the published one.
    (cd "$source_path" && tar --exclude="./$schedule_name" -cf - .) | (cd "$work" && tar -xf -)
    touch "$work/.nojekyll"
    message="Deploy docs from ${GITHUB_SHA:-local}"
  else
    cp "$source_path" "$work/$schedule_name"
    touch "$work/.nojekyll"
    message="Update schedule.json (run ${GITHUB_RUN_ID:-local})"
  fi

  git -C "$work" add -A
  if git -C "$work" diff --cached --quiet; then
    echo "Nothing changed on $branch; no commit needed."
    exit 0
  fi
  git -C "$work" commit --quiet -m "$message"

  if git -C "$work" push --quiet origin "HEAD:refs/heads/$branch"; then
    echo "Published $mode to $branch: $(git -C "$work" rev-parse --short HEAD)"
    exit 0
  fi
  echo "Push rejected (another deployment probably published first). Retrying from the new $branch."
  sleep $((attempt * 5))
done

echo "::error::Could not publish $mode to $branch after $max_attempts attempts." >&2
exit 1
