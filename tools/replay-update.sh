#!/bin/bash
# The only way the expected answers in replays/crowd-*.json are rewritten. It
# takes them from the native program. No gate calls it: a changed fingerprint
# hides a real difference unless its reason is known, so write the reason in the
# commit text.
#
#   bash tools/replay-update.sh [<recording.json> ...]
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/env.sh"

files=()
for file in "$@"; do files+=("$(cd "$(dirname "$file")" && pwd -P)/$(basename "$file")"); done
cd "$ROOT"
if [ "${#files[@]}" -eq 0 ]; then files=(replays/crowd-*.json); fi

mkdir -p build/native
"$BLOOD" build replay.main -o build/native/replay

for file in "${files[@]}"; do
  printed=$(build/native/replay "$file")
  node -e '
    const fs = require("node:fs");
    const [file, printed] = process.argv.slice(1);
    const recording = JSON.parse(fs.readFileSync(file, "utf8"));
    recording.checkpoints = printed.trim().split("\n").map((line) => {
      const [tick, fingerprint] = line.split(" ");
      return { tick: Number(tick), fingerprint };
    });
    // One order and one checkpoint a line, so that a change reads well.
    const { orders = [], checkpoints, ...head } = recording;
    const list = (items) => items.length ? `[\n    ${items.map((i) => JSON.stringify(i)).join(",\n    ")}\n  ]` : "[]";
    const lines = Object.entries(head).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)},`);
    fs.writeFileSync(file, `{\n${lines.join("\n")}\n  "orders": ${list(orders)},\n  "checkpoints": ${list(checkpoints)}\n}\n`);
  ' "$file" "$printed"
  echo "updated $file"
done
