#!/bin/bash
# Build, serve on this Mac only (127.0.0.1:8377), and open the scene in Chrome
# with the profile kept for playing (user-data/play-profile), so that the counts
# on counts.html add up. Quit that Chrome, or press Control-C, to stop.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
bash tools/build.sh
exec node tools/serve.mjs --open
