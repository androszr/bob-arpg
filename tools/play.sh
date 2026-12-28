#!/bin/bash
# Build, serve on this Mac only, and open the scene in Chrome with a new, empty
# profile. Quit that Chrome, or press Control-C, to stop.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
bash tools/build.sh
exec node tools/serve.mjs --open
