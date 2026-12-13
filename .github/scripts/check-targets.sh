#!/usr/bin/env bash
set -euo pipefail

base=${1:-}
if [[ -z "$base" || "$base" =~ ^0+$ ]] || ! git rev-parse --verify "${base}^{commit}" >/dev/null 2>&1; then
  echo 'checks=true'
  echo 'migrations=true'
  echo 'base=origin/main'
  exit 0
fi

echo "base=$base"
if git diff --quiet "$base" HEAD -- . ':(exclude,glob)docs/**/*.md' ':(exclude)README.md' ':(exclude)AGENTS.md'; then
  echo 'checks=false'
  echo 'migrations=false'
  exit 0
fi

echo 'checks=true'
if git diff --quiet "$base" HEAD -- \
  'backend/migrations/**' 'backend/scripts/check-d1-migrations.mjs' \
  'backend/tests/fixtures/migration-*' 'backend/wrangler.jsonc' \
  backend/package.json package.json package-lock.json \
  .github/workflows/ci.yml .github/scripts/check-targets.sh .github/actions/prepare; then
  echo 'migrations=false'
else
  echo 'migrations=true'
fi
