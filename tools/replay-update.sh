#!/bin/bash
# The only way the expected answers in the recordings in replays/ are rewritten. It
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
if [ "${#files[@]}" -eq 0 ]; then files=(replays/crowd-*.json replays/move-*.json replays/fight-*.json replays/loot-*.json replays/dungeon-*.json); fi

mkdir -p build/native
"$BLOOD" build replay.main -o build/native/replay

for file in "${files[@]}"; do
  printed=$(build/native/replay "$file")
  node --input-type=module -e '
    const [reader, file, printed] = process.argv.slice(1);
    const { readFileSync, writeFileSync } = await import("node:fs");
    const { readRecording, writeRecording } = await import(reader);
    const text = readFileSync(file, "utf8");
    // Refuses a file of a format this project does not know, before writing.
    readRecording(text);
    const recording = JSON.parse(text);
    recording.expect = printed.trim().split("\n").map((line) => {
      const [tick, fingerprint] = line.split(" ");
      return { tick: Number(tick), fingerprint };
    });
    writeFileSync(file, writeRecording(recording));
  ' "$ROOT/tools/replay-file.mjs" "$file" "$printed"
  echo "updated $file"
done
