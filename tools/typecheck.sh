#!/bin/bash
# Typecheck gate.
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/env.sh"
cd "$ROOT"
"$BLOOD" check
