#!/bin/bash
# Lint gate: Blood's own lints, a syntax check of every script, and a search of
# src/ for the calls with a known open fault or system randomness.
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/env.sh"
cd "$ROOT"

"$BLOOD" lint

for script in tools/*.sh; do bash -n "$script"; done
for module in tools/*.mjs; do node --check "$module"; done

# grep: 0 found, 1 not found, anything else is a failure of the search itself.
status=0
grep -rnE 'std\.ffi|std\.hot\.with_box|std\.hot\.try_with_box|std\.rand\.below' src || status=$?
case "$status" in
  0) echo "lint.sh: src/ uses a banned call (see docs/context.md, Conventions)" >&2; exit 1 ;;
  1) echo "lint.sh: ok" ;;
  *) echo "lint.sh: could not search src/" >&2; exit 1 ;;
esac
