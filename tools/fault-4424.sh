#!/bin/bash
# Shows Blood issue 4424: a narrow shift left then right, in a loop, gives wrong
# numbers in a browser build with 128-bit SIMD on. Builds one program three ways
# and prints one line for each. This is the only place that builds without the
# setting; tools/build.sh always builds the game with it.
#
# Exit 0 means native and no-simd128 are right. The default line says whether
# this Blood version still has the fault.
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/env.sh"

out="$ROOT/build/fault-4424"
rm -rf "$out"
mkdir -p "$out"
cd "$ROOT/tools/fault-4424"

right="out[0]=6 out[1]=2 out[31]=2"

build() { # <log name> <blood build arguments…>
  local log="$out/$1.log"
  shift
  "$BLOOD" build "$@" >"$log" 2>&1 || { cat "$log" >&2; exit 1; }
}

browser_answer() { # <wasm file>
  node --input-type=module -e '
    const { load } = await import(process.argv[1]);
    const exports = await load(process.argv[2]);
    const item = (i) => exports.fault_item(i) >>> 0;
    console.log(`out[0]=${item(0)} out[1]=${item(1)} out[31]=${item(31)}`);
  ' "$ROOT/tools/wasm.mjs" "$1"
}

unset BLOOD_CPU
build native repro.main -o "$out/native"
native=$("$out/native" | sed 's/ (.*//')

build default repro.fault_item --target wasm32-unknown-unknown --emit cdylib -o "$out/default.wasm"
default=$(browser_answer "$out/default.wasm")

BLOOD_CPU=no-simd128 build off repro.fault_item --target wasm32-unknown-unknown --emit cdylib -o "$out/off.wasm"
off=$(browser_answer "$out/off.wasm")

# Before saying the fault is gone, try the program exactly as reported.
wasi=""
if [ "$default" = "$right" ]; then
  build wasi repro.main --target wasm32-wasip1 -o "$out/wasi.wasm"
  wasi=$(node --no-warnings --input-type=module -e '
    import { readFileSync } from "node:fs";
    import { WASI } from "node:wasi";
    const wasi = new WASI({ version: "preview1", args: ["repro"], env: {}, returnOnExit: true });
    const module = await WebAssembly.compile(readFileSync(process.argv[1]));
    const instance = await WebAssembly.instantiate(module, wasi.getImportObject());
    process.exitCode = wasi.start(instance);
  ' "$out/wasi.wasm" | sed 's/ (.*//')
fi

verdict() { if [ "$1" = "$right" ]; then echo right; else echo WRONG; fi; }
# The default line says "not shown" only if nothing that ran showed the fault.
if [ "$default" = "$right" ] && { [ -z "$wasi" ] || [ "$wasi" = "$right" ]; }; then shown="fault not shown on $BLOOD_PIN"; else shown="fault shown"; fi

printf '%-20s %-34s %s\n' "native" "$native" "$(verdict "$native")"
printf '%-20s %-34s %s\n' "browser, default" "$default" "$shown"
if [ -n "$wasi" ]; then
  printf '%-20s %-34s %s\n' "wasip1, unchanged" "$wasi" "$(verdict "$wasi")"
fi
printf '%-20s %-34s %s\n' "browser, no-simd128" "$off" "$(verdict "$off")"

[ "$native" = "$right" ] && [ "$off" = "$right" ]
