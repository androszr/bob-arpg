#!/bin/bash
# The one command that builds the game for the browser: build/web/, holding
# game.wasm and the page that draws it.
#
# 128-bit SIMD is off, because of the fault shown by tools/fault-4424.sh. It is
# set here, over anything the caller has, and nowhere else.
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/env.sh"
cd "$ROOT"
export BLOOD_CPU=no-simd128

out=build/web/game.wasm
now() { node -e 'process.stdout.write(String(Date.now()))'; }
started=$(now)

mkdir -p build/web
rm -f "$out"
"$BLOOD" build game.root --target wasm32-unknown-unknown --emit cdylib -o "$out"
[ -s "$out" ] || { echo "build.sh: the build left no $out" >&2; exit 1; }

listing=$("$LLVM_OBJDUMP" -d "$out") || { echo "build.sh: could not read $out back" >&2; exit 1; }
[ -n "$listing" ] || { echo "build.sh: $out has no code to check" >&2; exit 1; }
vectors=$(grep -c v128 <<<"$listing" || true)
if [ "$vectors" -gt 0 ]; then
  rm -f "$out"
  echo "build.sh: $vectors lines use 128-bit SIMD, which must be off. Removed $out." >&2
  exit 1
fi

cp web/index.html web/page.css web/main.js web/gap.js web/facts.js web/analytics.js web/sound.js web/words.js web/settings.js web/touch.js \
  web/counts.html web/counts.css web/counts.js vendor/blood-web/js/blood-gpu.js build/web/
cp vendor/blood-web/LICENSE build/web/blood-web.LICENSE

took=$(( $(now) - started ))
printf '%s: %s bytes, built in %d.%03d s\n' "$out" "$(wc -c < "$out" | tr -d ' ')" $((took / 1000)) $((took % 1000))
