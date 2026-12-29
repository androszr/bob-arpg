#!/bin/bash
# Test gate: the Blood tests, unoptimised and optimised, then the browser build
# and the same questions asked of it, the recordings in the native program, the
# script tests (the skeleton and counting tests among them), and the known fault.
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/env.sh"
cd "$ROOT"

read -r recorded _ < tools/toolchain.txt
if [ "$recorded" != "$BLOOD_PIN" ]; then
  echo "test.sh: tools/toolchain.txt says Blood $recorded, workspace.blood says $BLOOD_PIN" >&2
  exit 1
fi

# The names of the Blood tests, so that the output shows what ran.
"$BLOOD" test --list
"$BLOOD" test
"$BLOOD" test --release
bash tools/build.sh
node tools/parity.mjs
mkdir -p build/native
"$BLOOD" build replay.main -o build/native/replay
node tools/parity.mjs --native build/native/replay
echo "script tests:" tools/*.test.mjs web/*.test.mjs
node --test 'tools/*.test.mjs' 'web/*.test.mjs'
bash tools/fault-4424.sh
