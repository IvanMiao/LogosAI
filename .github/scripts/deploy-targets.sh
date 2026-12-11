#!/usr/bin/env bash
set -euo pipefail

# Include failed or superseded releases, even when a later commit reverts them.
base=${1:-}
changed() {
  if [[ -z "$base" ]]; then
    echo true
    return
  fi
  local commits
  commits=$(git log --first-parent -1 --format=%H "$base..HEAD" -- "$@")
  if [[ -n "$commits" ]]; then echo true; else echo false; fi
}

if [[ -n "$base" ]]; then
  git merge-base --is-ancestor "$base" HEAD
fi
fly=$(changed backend fly.toml .dockerignore)
worker=$(changed frontend cloudflare packages/shared)
echo "fly=$fly"
echo "worker=$worker"
