#!/usr/bin/env bash
set -euo pipefail

if [[ ! "$GITHUB_REF" =~ ^refs/tags/v(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$ ]]; then
  echo '::error::Expected a stable vX.Y.Z tag.'
  exit 1
fi

main=$(gh api "repos/$GITHUB_REPOSITORY/commits/main" --jq .sha)
if [[ "$main" != "$GITHUB_SHA" ]]; then
  echo '::error::Release tags must point to the current main tip.'
  exit 1
fi
