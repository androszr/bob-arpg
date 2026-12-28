# Paths and settings for every script here. Source it, do not run it:
#   source "$(dirname "${BASH_SOURCE[0]}")/env.sh"
# It does not set BLOOD_CPU: that belongs to tools/build.sh.

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"

# The pin in workspace.blood is the one place the version is written.
BLOOD_PIN="$(sed -n 's/^[[:space:]]*toolchain:[[:space:]]*"\([0-9][0-9.]*\)".*/\1/p' "$ROOT/workspace.blood")"
if [ -z "$BLOOD_PIN" ]; then
  echo "No Blood version is pinned in workspace.blood." >&2
  exit 1
fi

# Settings in the caller's shell must not pick another compiler or library.
unset BLOOD_TOOLCHAIN BLOOD_STD_STORE

export BLOOD="$HOME/.blood/toolchains/v$BLOOD_PIN/blood"
export BLOOD_CC=/opt/homebrew/opt/llvm/bin/clang
export BLOOD_WASM_LD=/opt/homebrew/opt/lld/bin/wasm-ld
export LLVM_OBJDUMP=/opt/homebrew/opt/llvm/bin/llvm-objdump
export BLOOD_CACHE_MAX_GB=2
export BLOOD_TOOLCHAIN_AUTO=0
export BLOOD_OFFLINE=1

require_tool() {
  if [ ! -x "$1" ]; then
    echo "$2 is missing: expected it at $1." >&2
    exit 1
  fi
}
require_tool "$BLOOD" "Blood $BLOOD_PIN"
require_tool "$BLOOD_CC" "clang from Homebrew's llvm"
require_tool "$BLOOD_WASM_LD" "wasm-ld from Homebrew's lld"
require_tool "$LLVM_OBJDUMP" "llvm-objdump from Homebrew's llvm"
command -v node >/dev/null 2>&1 || { echo "Node is missing: no node on PATH." >&2; exit 1; }
