#!/bin/bash
# How fast the game is beside Diablo 2: plays the rules with a scripted player
# and prints four lines, each with ours, the target and the Diablo 2 figure
# (docs/fight.md). Exit 1 when a target is missed. With --chrome it also builds the
# game and times a straight run and one death-to-first-move on the real clock,
# and fails when either is more than 10% slower than the ticks. Not a gate.
#
# With --outfits it prints instead one line each for Bob bare, in each find alone
# and in four full outfits: speed, time between attacks, time for a pack, dash
# length and time between dashes. Exit 1 when one is worse than bare or misses a
# target.
#
#   bash tools/pace.sh [--chrome | --outfits]
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/env.sh"
cd "$ROOT"

mode=table
if [ "${1:-}" = "--chrome" ]; then mode=chrome
elif [ "${1:-}" = "--outfits" ]; then mode=outfits
elif [ -n "${1:-}" ]; then
  echo "usage: bash tools/pace.sh [--chrome | --outfits]" >&2
  exit 2
fi

mkdir -p build/pace
if [ "$mode" = outfits ]; then
  log=build/pace/outfits.log
  BLOOD_NO_VERDICT_CACHE=1 "$BLOOD" test -k "pace: every outfit" --show-output > "$log" 2>&1 || true
  if ! grep -q 'PACEOUTFIT outfit 4' "$log"; then
    echo "pace.sh: the rules test printed no outfits:" >&2
    cat "$log" >&2
    exit 2
  fi
  node tools/pace.mjs outfits "$log"
  exit
fi
log=build/pace/ticks.log
# The test also fails on a missed target; the numbers it printed are judged below.
BLOOD_NO_VERDICT_CACHE=1 "$BLOOD" test -k "pace: the four" --show-output > "$log" 2>&1 || true
if ! grep -q 'PACE death' "$log"; then
  echo "pace.sh: the rules test printed no numbers:" >&2
  cat "$log" >&2
  exit 2
fi
if [ "$mode" = chrome ]; then bash tools/build.sh; fi
node tools/pace.mjs "$mode" "$log"
