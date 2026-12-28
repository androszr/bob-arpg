#!/bin/bash
# Test gate: the Blood tests, then the browser build and the same questions
# asked of it, the script tests, and the known fault.
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/env.sh"
cd "$ROOT"

read -r recorded _ < tools/toolchain.txt
if [ "$recorded" != "$BLOOD_PIN" ]; then
  echo "test.sh: tools/toolchain.txt says Blood $recorded, workspace.blood says $BLOOD_PIN" >&2
  exit 1
fi

"$BLOOD" test
bash tools/build.sh
node tools/parity.mjs
node --test 'tools/*.test.mjs'
bash tools/fault-4424.sh
