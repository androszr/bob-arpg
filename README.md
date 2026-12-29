# Bob: Total Debug

A fast action game about a green frog with a sword and far too many bugs.

![Bob stands beside a lit lamp in a walled room of the dungeon, drawn in black ink on pale paper](docs/pictures/dungeon.png)

## What it is

This is a **first version**. You are Bob. You run through a small dungeon, sweep
ants, beetles and wasps out of your way, pick up what they drop and light the
last lamp. A dungeon is made from its number, so the same number is always the
same place.

It runs in desktop Chrome. There is no version to play on the web: you build it
and play it on your own Mac.

| The fight | The find |
|---|---|
| ![A column of ants runs at Bob while the arc of his sweep goes round him](docs/pictures/fight.png) | ![A find lies on the ground near Bob with a beam of light over it and its name, Whetstone, under it](docs/pictures/find.png) |
| A sweep goes into a pack of ants. | A find lies on the ground and says its name. |

![The closing words over the last room: Dungeon 1 finished, with the time, falls, kills and finds](docs/pictures/finished.png)

The closing words, at the end of a recorded run of dungeon 1.

The pictures are of the game as it was on 29 December 2026.
[`tools/pictures.mjs`](tools/pictures.mjs) takes them from the built game, and
none is retouched. For the first three it adds `?seed=1` to the address, which a
player does not need, so that the run's chance is the same each time. The
closing words come from the recorded run
[`replays/dungeon-1.json`](replays/dungeon-1.json), with no seed in the address.

## Play it

### Keys

| Press | What Bob does |
|---|---|
| Left click on the ground | runs there |
| Left button held on the ground | keeps running after the pointer |
| Left click or hold on an enemy | runs into reach and sweeps it |
| Left click on a find | runs to it and takes it |
| Shift with the left button | sweeps toward the pointer without walking |
| Right button | the flare, a ring of sound all round him |
| Space | dashes toward the pointer |
| M | sound on or off |
| N | the next dungeon, after you finish one |
| R | the same dungeon again, after you finish one |

Every bug that falls fills the tide. The tide makes Bob run faster, and a flare
with a full tide reaches farther. If Bob falls, he is back at the last lit lamp
in one second.

The page opens dungeon 1. Add `?dungeon=7` to the address for another number, or
`?arena=1` for an open arena.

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

- Running, clicking and holding, the dash, the sweep and the flare.
- Three kinds of bug: ants, beetles and wasps, in packs.
- Numbered dungeons of 5 to 7 rooms, with walls, lamps and a great hall at the
  end with 100 enemies or more.
- A quick return after a fall.
- Twelve finds in three ranks. Six of them change a move.
- Sound, made by the game's own code.
- An open arena, where packs keep coming.
- Counts of use kept in your browser. Nothing is sent anywhere.

## Still to come

- Champions, the stronger enemies.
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

Share of the lines in `src/` and `web/`, counted on 29 December 2026 at commit
`5c582a4`. Comments and tests are left out.

| Language | Share |
|---|---|
| Blood | 89% |
| JavaScript | 10% |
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

Speed, measured on 29 December 2026 on an Apple M5 Max on mains power, in a
120 Hz window of 3,200 by 2,000 pixels, in a test arena with a Bob nothing can
harm: 120 pictures a second, which is the screen's limit, with 99 in 100 gaps
between pictures at 10.3 ms or less, and at least 152 enemies in view in the runs that passed.

## How it was made

AI coding agents, run by Dark Army, planned, wrote and checked this game. A
person decides what gets built.

## Credits and licences

- The game's own code: All rights reserved for now. No licence has been chosen.
- Bob, the green pixel frog: the author's own character. All rights reserved for
  now. All other art and every sound is made by the game's code.
- [`vendor/blood-web/`](vendor/blood-web/): MIT, copyright 2026 Anomaly. Its
  [licence](vendor/blood-web/LICENSE) travels with it.
- The security audit skill keeps its own
  [licence](.claude/skills/security-audit/upstream/LICENSE) beside it.
