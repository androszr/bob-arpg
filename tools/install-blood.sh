#!/bin/bash
# Install the pinned Blood toolchain, from the official release only.
#
#   bash tools/install-blood.sh                 check, then install under ~/.blood
#   bash tools/install-blood.sh --verify-only   download and check, install nothing
#
# The version and the archive fingerprint come from tools/toolchain.txt, never
# from the network. Nothing that was downloaded runs before both checks of the
# archive pass. `--toolchain-file <path>` (with --verify-only) reads another
# pin file, to show that a wrong fingerprint stops the script.
#
# Writes only under build/ in this project and, when installing, ~/.blood.
set -euo pipefail

REPO="anomalyco/blood"
# The installer that was read before its first run (tag v0.0.26). A new Blood
# version is a card of its own: read its installer, then add its line here.
INSTALLER_SHA_0_0_26="274a4dcb8b763c0f565110f77aa764f26b1d46dd071cbed569ecf195ede8adb3"

die() { printf 'install-blood: %s\n' "$*" >&2; exit 1; }
sha_of() { shasum -a 256 "$1" | awk '{print $1}'; }

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
pin_file="$root/tools/toolchain.txt"
verify_only=0
other_pin=0
while [ $# -gt 0 ]; do
  case "$1" in
    --verify-only) verify_only=1; shift ;;
    --toolchain-file) [ $# -ge 2 ] || die "--toolchain-file needs a path"; pin_file="$2"; other_pin=1; shift 2 ;;
    *) die "unknown option: $1" ;;
  esac
done
[ "$other_pin" -eq 0 ] || [ "$verify_only" -eq 1 ] || die "--toolchain-file is only for --verify-only"

[ -f "$pin_file" ] || die "no pin file at $pin_file"
read -r version want extra < "$pin_file" || die "cannot read $pin_file"
[[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || die "bad version in $pin_file"
[[ "$want" =~ ^[0-9a-f]{64}$ ]] || die "bad fingerprint in $pin_file"
[ -z "${extra:-}" ] || die "unexpected text in $pin_file"
[ "$(uname -sm)" = "Darwin arm64" ] || die "this script installs the Apple silicon archive only"
command -v gh >/dev/null 2>&1 || die "gh is missing, so the release cannot be checked"

installer_var="INSTALLER_SHA_${version//./_}"
installer_want="${!installer_var:-}"
[ -n "$installer_want" ] || die "no read-and-recorded installer for $version"

mkdir -p "$root/build/download"
work="$(mktemp -d "$root/build/download/blood-$version.XXXXXX")"
trap 'rm -rf -- "$work"' EXIT

archive="blood-$version-macos-arm64.tar.gz"
echo "Downloading $archive and SHA256SUMS.txt from $REPO v$version"
gh release download "v$version" -R "$REPO" -p "$archive" -p SHA256SUMS.txt --dir "$work"

got="$(sha_of "$work/$archive")"
[ "$got" = "$want" ] || die "check 1 FAILED: fingerprint of $archive is $got, expected $want. Nothing was installed."
echo "check 1 passed: shasum -a 256 = $got"

gh release verify-asset "v$version" "$work/$archive" -R "$REPO" \
  || die "check 2 FAILED: gh release verify-asset did not pass. Nothing was installed."
echo "check 2 passed: gh release verify-asset v$version -R $REPO"

if [ "$verify_only" -eq 1 ]; then
  echo "verify only: nothing was installed"
  exit 0
fi

gh api -H 'Accept: application/vnd.github.raw' \
  "repos/$REPO/contents/tools/install/install.sh?ref=v$version" > "$work/install.sh"
installer_got="$(sha_of "$work/install.sh")"
echo "installer fingerprint: $installer_got"
[ "$installer_got" = "$installer_want" ] || die "the installer is not the one that was read. Nothing was installed."

mkdir -m 700 "$work/tmp"
# A bare environment: the installer sees system tools only, and nothing in the
# caller's shell can redirect where it installs or what it fetches.
env -i HOME="$HOME" PATH=/usr/bin:/bin TMPDIR="$work/tmp" \
  /bin/sh "$work/install.sh" --version "$version" --repo "$REPO" --root "$HOME/.blood" \
  --archive "$work/$archive" --checksums "$work/SHA256SUMS.txt"

installed="$HOME/.blood/toolchains/v$version/.archive-sha256"
[ "$(cat "$installed")" = "$want" ] || die "the installed toolchain does not carry the expected fingerprint"
echo "installed Blood $version under $HOME/.blood"
