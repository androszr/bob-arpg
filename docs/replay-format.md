# The recording format

A recording is one run of the rules, written so that it can be played back with
the same result: the seed, what was asked and when, and the fingerprint the state
had at several moments. Recordings are plain JSON in
`replays/crowd-*.json`, `replays/move-*.json`, `replays/fight-*.json` and
`replays/loot-*.json`.

Two readers follow this page: `src/rules/replay.blood` (the Blood tests, the
native program in `tools/replay/` and the browser file) and
`tools/replay-file.mjs` (the Node scripts).

## Fields

| Key | Type | Needed | Meaning |
|---|---|---|---|
| `format` | whole number | yes | the version of this format; it is 1 |
| `name` | text | no, `""` | what the recording is called |
| `scene` | text | no, `"crowd"` | `crowd`: bodies walking to a point; `arena`: Bob among the arena's posts, with packs arriving; `quiet`: the same with no packs; `run`, `swing`, `pack`: the trial scenes of `docs/fight.md` |
| `seed` | text of a whole number up to 64 bits | yes | the seed of the run |
| `ticks` | whole number up to 108,000 (30 minutes) | yes | how many ticks the run has, 60 a second |
| `content` | text | no, `"crowd-1"` | the set of numbers the run was made with; left out means the first set, `crowd-1`, whatever the rules hold now. Every scene with Bob needs `fight-1` |
| `bodies` | whole number up to 5,000 | yes | how many bodies start |
| `heap` | true or false | no, `false` | every body starts on one spot |
| `loot` | true or false | no, `false` | finds drop and are taken. Left out, the run has none, and its state, chances and fingerprints are those of before there were finds |
| `bag` | true or false | no, `false` | with `loot`: finds are carried in a backpack, and wearing gives no life. Left out, the older rule of wearing holds, and the fingerprints are those of before there was a backpack |
| `gear` | whole number | no, 0 | with `loot`: the set of places. 0 or left out is three places and twelve finds, as before there were five; 1 is Sword, Armor, Gloves, Shoes and Charm with seventeen finds; 2 is the same, and Whetstone, Nicked Edge, Twin Cut, Spring Leg and Ink Wake also change the fight (`docs/fight.md`, "Finds"), with the running dash's step and the running sweep's sword in the fingerprint; 3 is ten places (helmet, necklace, belt and two for rings after the five) and thirty finds, with Heron Brow's count of blows and Still Pond's wait in the fingerprint. A number above the known ones is refused. Written only when not 0 |
| `dungeon` | whole number 1 to 999,999 | no, 0 | the number of the dungeon played, with `scene` `arena` (another scene with it is refused). 0 or left out is no dungeon: the state and fingerprints are those of before there were dungeons. A number above the range is clamped into it |
| `champions` | true or false | no, `false` | with `scene` `arena`: champions lead packs (`docs/fight.md`, "Enemies"), with their stream, each enemy's change and the marks waiting to burst in the fingerprint. Left out, the run has none, and its state, chances and fingerprints are those of before there were champions. Written by a live run beside `loot` |
| `worn` | list of `{at, no, roll}` | no, empty | the finds worn at the start: the place `at` (0 or left out is the first), the find `no` and its `roll` (0 or left out for a find with none). Written only when there is one |
| `carried` | list of `{no, roll}` | no, empty | the finds carried at the start, in their order. Written only when there is one |
| `inputs` | list of `{tick, x, y, …}` (below) | no, empty | what was asked, in tick order, only at ticks where something changed |
| `expect` | list of `{tick, fingerprint}` | no, empty | the fingerprint after `tick` steps, in tick order |

- A recording kept in `replays/` expects at least its last tick.
- `worn` and `carried` are refused when either holds a find and one of these is
  so: no `loot`, no `bag` or no `dungeon`; more worn than the set has places, or
  more than 12 carried; a `no` the set does not hold; a `roll` outside the find's
  range (refused, never clamped); a worn `at` that is not the find's place in the
  set (from set 3 a ring may be at 8 or 9), two at one `at`, or one find worn
  twice; a carried one with an `at`. A reader older than these
  keys starts him bare and already differs at tick 0, because the finds are in
  the fingerprint.
- `inputs` are whole numbers in the rules' own units (1/1024 m in the 40 m
  arena), never positions on the screen. An input at tick `t` is taken by the step
  from `t` to `t + 1`, and `t` is below `ticks`.
- A fingerprint is 16 hexadecimal digits. The rules also take one every 300 ticks,
  so `expect` has to list those ticks and the last one for a replay to match.

`seed` and fingerprints are text, because a 64-bit whole number does not survive
as a JavaScript number. The Node side reads them with `BigInt`.

## An input

`tick`, `x` and `y` are needed; the rest may be left out. In a `crowd` only
`x` and `y` count.

| Key | Left out | Meaning with Bob |
|---|---|---|
| `x`, `y` | | where to run |
| `player` | 0 | whose input |
| `held` | false | the button is down; it stays so until an input says otherwise |
| `stay` | false | `x` and `y` are not a new target |
| `dash` | false | a press of the dash |
| `ax`, `ay` | 0 | where the dash and the flare are aimed; it may lie outside the arena |
| `stand` | false | Shift is down: `x` and `y` say where to sweep, not where to run; stays until an input says otherwise |
| `flare` | false | a press of the right button |
| `flare_held` | false | the right button is down; it stays so until an input says otherwise |
| `foe` | 0 | the number of the enemy the left press began on; 0 for the ground |
| `find` | 0 | the serial of the find on the ground the left press began on; 0 for none |
| `take` | 0 | the serial of a find asked to be taken, by E or by a press near it; the same as `find` for a press on a find farther off, which also lays the worn one down there. Written only when not 0 |
| `bag` | 0 | a change of the backpack: 1 wear the carried find at `slot`, 2 drop it, 3 drop the find worn in the place `slot`; from set 3, 4 and 5 wear the carried ring at `slot` in the first or the second ring place, or where the same ring already is. Such an input steers nothing. Written only when not 0 |
| `slot` | 0 | the carried find's place in the list, or the worn place, from 0. Written only when not 0 |
| `gx`, `gy` | 0 | the way the movement keys push, about 1024 long; both 0 for none; it stays so until an input says otherwise. Written only when one is not 0 |

The game records its own run in this format (`src/web/record.blood`), with a
fingerprint every 300 ticks, and stops after 30 minutes. One logged after a
crash runs to the ticks that were about to run, past its last expected answer.

## Not in the format yet

`docs/fight.md` also asks for turned numbers. No rules read them today, so they
are not defined here. The step that adds the rules adds them: a turned number is
an input of its tick (`docs/architecture.md`), and a new key is optional with a
default, so the recordings kept now stay readable.

## Reading rules

- A missing optional key takes the default above.
- A key a reader does not know is ignored.
- A higher `format` than the reader knows is refused, with a message saying so.
  It is never guessed at.
- A `content` other than the one the rules hold is refused: the numbers have
  changed, so the old fingerprints cannot be expected to match.

## When an answer changes

A test run never rewrites an expected fingerprint. Accepting a new answer is a
separate command, and the commit that carries it says in one line why the answer
changed:

```
bash tools/replay-update.sh [<recording.json> ...]
```

## The probe cases

`replays/probe.json` is not a recording. It holds `format` (1) and `cases`, each a
`name`, a `seed` and an `answer` as text, and a number of `draws`. The answers are
worked out outside Blood (`tools/parity.test.mjs`).

## Example

```json
{
  "format": 1,
  "name": "two-goals",
  "seed": "18446744073709551557",
  "ticks": 600,
  "content": "crowd-1",
  "bodies": 100,
  "heap": false,
  "inputs": [
    {"tick":0,"x":2048,"y":5120},
    {"tick":300,"x":15360,"y":28672}
  ],
  "expect": [
    {"tick":0,"fingerprint":"0000000000000000"},
    {"tick":300,"fingerprint":"0000000000000000"},
    {"tick":600,"fingerprint":"0000000000000000"}
  ]
}
```

The fingerprints in this example are placeholders: `tools/replay-update.sh` writes
the real ones.
