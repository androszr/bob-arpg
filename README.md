# Bob: Total Debug

[![Play online in your browser](https://img.shields.io/badge/play-online-4b6b52)](https://bob-arpg.vercel.app)
[![Written in Blood 0.0.26](https://img.shields.io/badge/Blood-0.0.26-546a7b)](https://github.com/anomalyco/blood)
![Drawn with WebGL2](https://img.shields.io/badge/graphics-WebGL2-5f6368)
![Played in Chrome, on a computer or a phone](https://img.shields.io/badge/browser-Chrome%2C_computer_or_phone-5f6368)
![Build on macOS with Apple silicon](https://img.shields.io/badge/build_on-macOS%2C_Apple_silicon-5f6368)
![This is the first version](https://img.shields.io/badge/version-first-5f6368)
[![Licence: all rights reserved](https://img.shields.io/badge/licence-all_rights_reserved-6b6356)](#credits-and-licences)
[![Made with Dark Army](https://img.shields.io/badge/made_with-Dark_Army-3f5f5a)](https://github.com/androszr/dark-army)

![Bob stands in a corner behind the walls of a room and is still seen whole, with a lit lamp beyond him; the walls are laid stone in warm sand, the floor is cracked flagstones, and barrels and candles stand along the walls](docs/pictures/dungeon.png)

Walls never cover Bob: here he stands in a corner behind them.

## Play online

[![Bob leaps among ants in Bob: Total Debug](docs/pictures/play-bob-total-debug.png)](https://bob-arpg.vercel.app)

[Bob: Total Debug](https://bob-arpg.vercel.app): A fast action game about a green frog with a sword and far too many bugs. Played in Chrome on a computer or a phone.

## Contents

- [What it is](#what-it-is)
- [Play it](#play-it)
- [What works today](#what-works-today)
- [Still to come](#still-to-come)
- [Made with Blood](#made-with-blood)
- [The same run, every time](#the-same-run-every-time)
- [Frame by frame](#frame-by-frame)
- [How it was made](#how-it-was-made)
- [Credits and licences](#credits-and-licences)

## What it is

This is a **first version**. You are Bob. You run through a small dungeon, sweep
ants, beetles and wasps out of your way, pick up what they drop and light the
last lamp. A dungeon is made from its number, so the same number is always the
same place.

It runs in Chrome on a computer, with keys and mouse, or on a phone, by touch.
It has not been tried on Safari. You can [play it online](#play-online), or build it
and play it on your own Mac.

| The fight | The find |
|---|---|
| ![Bob, in armor, gloves and shoes, leaps with his sword raised while two rings run out from him into a crowd of ants](docs/pictures/fight.png) | ![A find lies on the ground near Bob with a beam of light over it and its name, Whetstone, under it](docs/pictures/find.png) |
| The leaping cry, one of the flares, with Bob dressed. | A find lies on the ground and says its name and rank. |

![The closing words over the last room: Dungeon 1 finished, with the time, falls, kills and finds](docs/pictures/finished.png)

The closing words, at the end of a recorded run of dungeon 1. The recording is an
older one, so its list calls two places by their old names, Blade and Band.

The pictures are of the game as it was on 30 December 2026.
[`tools/pictures.mjs`](tools/pictures.mjs) takes them from the built game, and
none is retouched. For the corner, the fight and the find it adds `?seed=1` to
the address, so that the run's chance is much the same each time, and for all
four `?tutorial=0`, which leaves the first-run words out; a player needs
neither. For the fight and the find it also starts Bob dressed (`?dress`, a check
address: Beetle Back, Stone Fists and Spring Leg). The closing words come from the recorded run
[`replays/dungeon-1.json`](replays/dungeon-1.json), with no seed in the address.
The small picture under "Play online" is a smaller copy of the fight. The moving
one is explained under [Frame by frame](#frame-by-frame).

## Play it

The quickest way is [online](#play-online). The second way is to
[build it on a Mac](#run-it-on-a-mac).

### Keys

| Press | What Bob does |
|---|---|
| Left click on the ground | runs there |
| Left button held on the ground | keeps running after the pointer |
| Left click or hold on an enemy | runs into reach and sweeps it |
| E | takes the nearest find within reach, without stopping; one you dropped only when no other is there |
| B | opens the backpack; the fight stands still until B or Escape closes it |
| In the backpack | point, or W, A, S, D or the arrows, to choose; E or a click wears or swaps; X, or the small X in the slot's top left corner, lets go. In a small window: a click chooses, then Wear or Drop |
| Left click on a find | takes it where he is, or farther off runs to it |
| Shift with the left button | sweeps toward the pointer without walking |
| Right button | the flare, a ring of sound all round him |
| W, A, S, D | runs up, left, down or right |
| 1 | sweeps toward the pointer, also while he runs with the keys |
| 2 | the flare, as the right button |
| Space | dashes the way the movement keys push, or with none, toward the pointer |
| H | skips the first-run words; press it again to see them |
| Escape | closes the backpack |
| M | sound on or off |
| N | the next dungeon, after you finish one; Bob keeps what he wears and carries |
| R | the same dungeon again, after you finish one; Bob keeps what he wears and carries |

Every bug that falls fills the tide. The tide makes Bob run faster, and a flare
with a full tide reaches farther. If Bob falls, he is back at the last lit lamp
in one second.

### Touch

| Touch | What Bob does |
|---|---|
| Left thumb, anywhere on the left half | runs the way you push |
| Strike | sweeps the nearest bug; held, goes on |
| Dash | dashes the way the left thumb pushes, or the way he faces |
| Flare | the flare; dim until it is ready |
| Tap a find within reach, or Take | takes it |
| Backpack | opens it as a sheet; a tap chooses a find, Wear puts it on, Drop lets it go, the cross closes it |
| Skip | skips the first-run words |
| Next dungeon, Again | after you finish one |

The buttons come with the first touch and go with the next key or mouse press.

The page opens dungeon 1. Add `?dungeon=7` to the address for another number, or
`?arena=1` for an open arena. The arena is a new fight each time the page opens
it; `?arena=1&seed=7` asks for one fight again.

### Run it on a Mac

You need:

- a Mac with Apple silicon;
- Google Chrome in the Applications folder;
- [Node](https://nodejs.org) and [Homebrew](https://brew.sh);
- `llvm` and `lld` from Homebrew (tried with 23.1.8);
- GitHub's `gh` command, signed in. The install script uses it to check the
  Blood download.

Then, in the project's folder:

```bash
brew install llvm lld gh
bash tools/install-blood.sh
bash tools/play.sh
```

`tools/install-blood.sh` puts the pinned Blood version under `~/.blood`.
`tools/play.sh` builds the game, serves it on your Mac only, at
`127.0.0.1:8377`, and opens it in Chrome.

## What works today

- Running by mouse, with WASD or with a thumb, the dash, the sweep and the flare.
- Bob runs, stops, turns, dashes and stands like a living frog, and blinks all
  the while.
- A few words at the start of a first run say how to move, attack, flare and
  dash.
- Four movements for the sweep and three for the flare, so that two attacks of a
  kind in a row never look the same.
- Walls that never cover Bob, his sword or his sweep.
- Three kinds of bug: ants, beetles and wasps, in packs.
- Champions: about one pack in five is led by a larger bug with a shape on its
  back, a hard shell, a quick one or one that bursts, and it always leaves a
  find.
- Numbered dungeons of 5 to 7 rooms, with walls, lamps and a great hall at the
  end with 100 enemies or more.
- Three places that take turns, so the next dungeon always changes the scene:
  cellars of warm sand, a cave of roots in cold blue and a burning honeycomb in
  dark red.
- A quick return after a fall.
- Thirty finds in three ranks: Pebble in slate blue, Shell in amber and Pearl in
  violet, each with its own shape and mark. Six of them change a move.
- Ten places to wear them: sword, armor, gloves, shoes, charm, helmet,
  necklace, belt and two rings.
- A backpack: a side panel with Bob dressed in what he wears, his ten places
  round him and twelve slots below, each find with its own picture; wear, swap or
  drop while the fight stands still. On a phone or in a small window it is a
  simpler sheet, and Bob stands beside it.
- Finds come along: what Bob wears and carries is his in the next dungeon, until
  you close or reload the page.
- What Bob wears shows on him as things he has on, with their own edge and
  shadow: swords, armor, gloves, shoes, a charm, helmets, necklaces and belts.
  Rings show only in the backpack. Their loose parts follow him a moment late.
- What he wears is felt: each sword swings its own way, shoes and armor change
  his step and dash, and no outfit makes him slower.
- Sound, made by the game's own code.
- An open arena, where packs keep coming.
- Counts of use kept in your browser. Nothing is sent anywhere.

## Still to come

- A boss.
- A stash for finds.
- Saves between sessions. Today a run is gone when you close the page.
- A controller.
- More heroes, and a town.
- Numbers you can turn while you play.

## Made with Blood

[Blood](https://github.com/anomalyco/blood) is the programming language the game
is written in. Version 0.0.26 is pinned in
[`workspace.blood`](workspace.blood).

**Blood does** the rules of the fight, the drawing orders for every picture and
the sound.

**Not Blood, or not our code:**

- the screen is WebGL2, reached through a small JavaScript loader in
  [`web/`](web/);
- [blood-web](vendor/blood-web/VENDOR.md), Blood's own web kit, is not our code.
  It is about half Blood, which packs the drawing orders our game asks for, and
  half JavaScript, which carries them out in WebGL2. It is marked experimental
  and is under the MIT licence;
- `clang` and `lld` build the browser file;
- Node serves the game on your Mac and runs the checks.

Share of the lines in `src/` and `web/`, counted on 30 December 2026 at commit
`9de26bc` with the fight effects added. Comments and tests are left out.

| Language | Share |
|---|---|
| Blood | 88% |
| JavaScript | 11% |
| Page and style | 1% |

`node tools/shares.mjs` counts them again. blood-web is counted by itself: 781
lines.

Blood is young, and the project works around some open faults in it, such as
wrong results from shifts on small numbers in the browser. The list is under
[`## Blood` in AGENTS.md](AGENTS.md#blood).

## The same run, every time

A recorded run holds a seed and what was pressed, tick by tick. The tests play it
again with the Blood tests, in a native program and in the browser file, and all
of them must give the same answer. The recordings are in
[`replays/`](replays/), and their form is in
[`docs/replay-format.md`](docs/replay-format.md).

Speed on the screen, measured on 30 December 2026 at 01:25 local time, on the
game with the new clothes (commit `4ace63d`), on an Apple M5 Max on mains power
with a load of 4.35, in a 120 Hz window of 1,600 by 1,000 points (3,200 by 2,000
pixels), in the great hall of dungeon 1 with a Bob nothing can harm, fully
dressed: 120 pictures a second, which is the screen's limit, with 99 in 100 gaps
between pictures at 10.3 ms or less, and at least 135 enemies in view. That is
not slower than before the clothes: on 29 December, at commit `492c855`, the
screen showed 120 too, with 9.3 to 10.2 ms. The limit of 120 can hide a small
slowdown, so the game just before the clothes (commit `fd9b1c6`) and this one
were also run by turns in a hidden Chrome, a minute before: they finished 406
and 385 pictures a second before the clothes, and 410 and 462 with them
(finished, not shown). `node tools/check-dungeon.mjs smooth` repeats the hidden
figure. Only with `--take-the-screen` after it does it measure the screen's rate,
in a window that takes the screen. What was tried of the whole game, and how it
came out, is in
[`docs/outcomes.md`](docs/outcomes.md).

## Frame by frame

![Four boxes play one frame at a time, each with its frame number: Bob runs, blinks, swings his sword wide, and makes the same swing in other clothes](docs/pictures/frame-by-frame.gif)

Bob's movements are checked one frame at a time. A check plays the built game
with real presses, in a Chrome with no window, draws one sixtieth of a second and
looks at where he is and what is shown.

- **Feet:** while he runs, from each landing until he leaves the ground, his feet
  stay on one spot. `node tools/check-steps.mjs feet`
- **Answers:** each press changes him in the very next frame.
  `node tools/check-steps.mjs quick`
- **Blinking:** standing, he blinks 2 to 5 seconds apart, now and then twice in
  a row, each time for twelve frames; his eyes also close while he runs, turns,
  dashes and strikes.
  `node tools/check-steps.mjs blink`
- **Attacks:** each of the seven movements shows from its first frame, and never
  the same one twice in a row. `node tools/check-moves.mjs show`
- **Clothes:** in every outfit tried his feet still hold, outside a swing his
  height and the way he faces never jump, and each sword swings in its own way.
  `node tools/check-gear.mjs move`

These checks are run by hand. The boxes show four of the movements, about seven
times slower than in play, taken from the game on 30 December 2026 by
`node tools/frame-boxes.mjs make`. Bob and the ground are the game's own pixels;
only the frames, names and numbers are added.

## How it was made

AI coding agents, run by [Dark Army](https://github.com/androszr/dark-army),
planned, wrote and checked this game. Dark Army is a Mac app that shows what a
person's coding agents are doing and runs the board their work is planned on. A
person decides what gets built.

## Credits and licences

- The game's own code: All rights reserved for now. No licence has been chosen.
- Bob, the green pixel frog: the author's own character. All rights reserved for
  now. All other art and every sound is made by the game's code.
- [`vendor/blood-web/`](vendor/blood-web/): MIT, copyright 2026 Anomaly. Its
  [licence](vendor/blood-web/LICENSE) travels with it.
- The security audit skill keeps its own
  [licence](.claude/skills/security-audit/upstream/LICENSE) beside it.
