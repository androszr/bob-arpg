# Outcomes: what was promised and what is seen

The final walk through the goal "A fast action game proved in Blood", made in the
night of 29 to 30 December 2026 on this Mac (Apple M5 Max, mains power, 120 Hz
screen, Blood 0.0.26), on the game at commit `a811728` with this walk's changes to
the checks and the pages. Every result below comes from a command run then on this
tree, not from an earlier note. The screen's own rate and the hidden figures
beside it were measured after the walk, on 30 December at 01:24 to 01:26, at
commit `4ace63d`. Older figures are marked with their date.

Four words are used:

- **met**: the command showed it in this walk, or after it on the date its row
  gives;
- **not met**: the command showed that it does not hold;
- **not proved**: it could not be seen in this walk;
- **not built**: it was left out.

Run the commands from the project's folder, one at a time: most of them build
into `build/`. Every check starts Chrome muted, and no check opens a window or
takes the keyboard by itself. `check-dungeon.mjs smooth`, `check-feel.mjs
smooth`, `check-loot.mjs smooth` and `measure.mjs` are hidden runs;
`node tools/check-background.mjs` runs all four.

## The five outcomes

| Outcome | Result |
|---|---|
| Build and same answers | met |
| Architecture | met |
| Outside packages | met |
| Blood version | met |
| The game in Chrome | met |

### 1. "one command builds the game for the browser and that build gives the same answers as the tests"

**Met.**

| Command | Result |
|---|---|
| `bash tools/build.sh` | exit 0; writes `build/web/game.wasm` |
| `bash tools/test.sh` | exit 0; 510 Blood tests pass, unoptimised and optimised; the browser file gives `30 of 30 the same`, the native program `21 of 21 the same`; 237 script tests pass |
| the same build in a fresh copy of the project, without git-ignored files | `bash tools/build.sh` exit 0 |

The front page's way to run it on a Mac was followed in that fresh copy:
`bash tools/install-blood.sh --verify-only` passes and installs nothing,
`brew list --versions llvm lld gh` shows all three, the build works, and
`node tools/play_check.mjs open` serves and opens the game with sound off.
`bash tools/play.sh` itself was not run, because it plays sound.

### 2. "the architecture is written and the code follows it"

**Met.** It is written in [`architecture.md`](architecture.md). Saves are written
there as not built, and they are not.

| Rule | What shows the code follows it | Result |
|---|---|---|
| Folders are the ones named | `node --test tools/skeleton.test.mjs`, case 1 | pass |
| R1, R2: the rules declare `caps: []` and read no clock | the same file, cases 2 and R2; `grep -n caps src/rules/package.blood` | pass; `caps: []` |
| No drawing inside the rules | the same file, case 2 (the rules use nothing from the drawing) | pass |
| R3, R15, R16: seeded chance only, no `std.ffi` or `with_box`, copied files unchanged | `bash tools/lint.sh` | exit 0 |
| R4 to R7: drawing changes no rules state; no narrow shifts, `?` in closures or changes inside a call | `node --test tools/skeleton.test.mjs` | pass |
| R8: one build command, 128-bit SIMD off | `bash tools/build.sh` | exit 0 |
| R9: recordings answer the same everywhere | `bash tools/test.sh` | exit 0 |
| R10, R11: no game decision in the loader or the drawing | `node --test tools/skeleton.test.mjs` | pass |
| R12 to R14: every package has a reason, nothing is sent, colours only in the palette | `node --test tools/skeleton.test.mjs` | pass |
| R17: no check opens a window or takes the keyboard by itself | `node --test tools/chrome.test.mjs` (part of `bash tools/test.sh`), `node tools/check-background.mjs` | pass; no Chrome of the checks came to the front |

`node --test tools/skeleton.test.mjs` gives `pass 46`, `fail 0`.

### 3. "each outside package has a written reason why Blood cannot do it"

**Met.** The list is [`dependencies.md`](dependencies.md).

| What is there | How seen | Result |
|---|---|---|
| Copied code | `ls vendor` | `blood-web` only; it has a row |
| Packages Blood builds with | `workspace.blood` and every `package.blood` | `rules`, `game`, the replay runner and `web` (blood-web); no other dependency |
| Our own scripts in `web/` | `node --test tools/skeleton.test.mjs`, case 6 | each has a row |
| Imports in `web/` and `tools/` | `node --test tools/skeleton.test.mjs`, case 6 | only our own files and Node's own modules |
| Package files of other languages | `git ls-files \| grep -cE '(^\|/)(package\.json\|package-lock\.json\|pnpm-lock\.yaml\|yarn\.lock\|requirements\.txt)$'` | `0` |
| Programs the scripts start, `sips` among them | the same file, case 4 | each has a row |
| Approved installs: Blood 0.0.26, llvm, lld, z3, lz4 | `brew list --versions llvm lld z3 lz4`, `bash tools/install-blood.sh --verify-only` | llvm 23.1.8, lld 23.1.8, z3 5.5.0, lz4 1.11.1 (already here; the approved upgrade to 1.12.0 was not needed, `docs/proof.md`); the Blood download passes both checks; each has a row |
| Every row has a reason | `node --test tools/skeleton.test.mjs`, cases 4 and 5 | pass |

### 4. "Blood is on the newest release at least 48 hours old that passes every check"

**Met.** `node tools/blood-look.mjs`, run at `2026-12-29T22:59:14Z`, answers that
nothing newer than ours can be taken and that nothing newer exists: 0.0.26 is the
newest release there is. It was 27 hours old then and becomes 48 hours old at
`2026-12-30T19:13:20Z`; the person approved it by name. The command at the top of
[`blood-versions.md`](blood-versions.md), run at `2026-12-29T23:08:36Z`, answers
`v0.0.25`, older than ours. 0.0.26 passes the four gates.

Newest look at what Blood offers ([`blood-use.md`](blood-use.md)): 0.0.26 does
the game's rules, pictures and sound; fuzzing, allocation limits and benchmark
comparison were tried and are worth their own cards; the open faults listed
there are all still open and worked around.

### 5. "a proof of concept plays in Chrome: click to move, dash, two skills, a crowd of enemies, loot, one small dungeon, smooth and clearly faster than Diablo 2"

Part by part:

| Part | What shows it | Result |
|---|---|---|
| Click to move | the walk: a click moves him to the spot, a held button keeps him moving | met |
| Dash | the walk: 7.29 m in the time a run makes 1.50 m | met |
| Two skills | the walk: the sweep and the flare both hurt | met |
| A crowd | the walk: 266 to 280 enemies in the picture over 5 s | met |
| Loot | the walk: a find drops, is picked up, shows on him | met |
| One small dungeon | the walk: numbers 1 and 2 give different places; `check-dungeon.mjs play` and `fall` | met |
| Faster than Diablo 2 | `bash tools/pace.sh`: 9.02 m/s, 0.25 s between attacks, 2.30 s to clear a pack, 1.00 s from death to play, against 5.49, 0.6, 6.6 and 2.22 | met |
| Smooth: finishes its pictures fast enough, hidden | `node tools/check-background.mjs` with the Mac busy (load about 14 to 24): arena 259 finished a second, hidden, at least 142 enemies in view; arena of the loot check 282, at least 148; great hall 328, at least 134. On 30 December, load about 4, the great hall by turns with `fd9b1c6`, before the clothes: 406 and 385 before, 410 and 462 with them | met |
| Smooth: the screen's own rate with the new clothes | `node tools/check-dungeon.mjs smooth --take-the-screen`, 30 December 01:25, commit `4ace63d`, mains power, load 4.35, 120 Hz window of 1,600 by 1,000 points: 120 pictures a second, 99th percentile 10.3 ms, never fewer than 135 enemies. Not slower than before the clothes (29 December, `492c855`: 120, 9.3 to 10.2 ms) | met |

Whether it feels good to play is the person's own judgement and has not been made.

| Command | Result |
|---|---|
| `node tools/walk.mjs` | exit 0, no `FAIL`: the tutorial, moving by click and keys, the dash, both skills, a crowd, the dungeon, a fall and the return, loot, the backpack and what he wears (not the comparison with Diablo 2 nor smoothness, which the parts table takes from other commands), the walls (17 `ok`), the clothes' shape (56 `ok`) and their swing (16 `ok`); the game's page asks for nothing outside this Mac, no error in Chrome |
| `node tools/walk.mjs` with `tools/check-gear.mjs` replaced in a copy by a script that fails | exit 1, `FAIL` for both clothes lines |
| `node tools/walk.mjs` in a copy that looks for a swing source of another name | exit 0, `-- clothes that move after him: not built` |
| `node tools/walk.mjs` with the dash key taken out of a copy | exit 1, `FAIL dash` |
| `node tools/walk.mjs` with the key A taken out of a copy | exit 1, `FAIL keyboard A` |
| `node tools/check-background.mjs` | exit 0: in 310 looks none of the checks' Chromes was in front; 300 bodies passed, 345.8 finished a second, hidden; `SCREEN RATE NOT MEASURED` |
| `bash tools/pace.sh --chrome` | exit 0: 9.14 m/s and 1.00 s on the real clock |
| `node tools/check-dungeon.mjs play`, `fall`, `events` | exit 0 |
| `node tools/play_check.mjs open`, `move` | exit 0 |
| `node tools/check-feel.mjs feedback`, `events` | exit 0 |
| `node tools/draw-check.mjs` | exit 0 |
| `node tools/check-network.mjs` | exit 0: the checks' Chrome got no connection, DNS question or answer from anywhere but this Mac. It tried names of Google's and none was answered. It says nothing of the Chrome a person plays in |

One fault was found and fixed on the way, in the checks and not in the game.
`node tools/check-loot.mjs take` failed: since the checks' Chrome is held to this
Mac, it lays a warning bar over the page, 56 pixels high, so a press near the
bottom of the picture fell outside the window and Bob stood still. The windows of
the loot, dungeon and keys checks, of the walk and of the page the moves,
movement and clothes checks share (`tools/bob-page.mjs`) are now opened taller. No
recording's answer changed.

## The ten later wishes

The words are the person's, of 29 December 2026. The first eight came while the
game was built, the last two after the first walk.

| Wish | Result |
|---|---|
| Seen at walls | met |
| Keyboard and tutorial | met |
| Attacks that vary | met |
| A living Bob | met |
| Finds: easy to take, rarity shown | met |
| Backpack | met |
| Blinking | met |
| What he wears | met |
| Clothes that look worn | met for shape and swing; how they feel, not proved |
| Tests in the background | met |

`node tools/walk.mjs` has a line for each of the first nine; the checks below
look closer. All of them exit 0.

### Walls

> "when bob is near the wall - texture gets over him, it shoild not happen, he
> should be visible over walls."

**Met.** `node tools/check-walls.mjs` (one run covers standing at four sides and
four corners, moving, and the finds): 17 `ok`, 0 `FAIL`.

### Keyboard and tutorial

> "add WASD support to the game and attack actions on 1 and 2 buttons." "at
> start - give short tutorial how to move."

**Met.** `node tools/check-keys.mjs keys`, `turns`, `strikes`, `tutorial` and
`events`: all `ok`. The tutorial is skipped with H.

### Attacks

> "prioritize also attack animations on pressing buttons, offer at least few
> that randomly shows."

**Met.** `node tools/check-moves.mjs show`, `keys`, `cut`, `fight` and `replay`:
all `ok`. The walk sees 4 movements over 24 sweeps and 3 over 6 flares, none
twice in a row.

### Movement

> "for blood - not only fighting animations, but include also movement animation
> of the character."

**Met.** `node tools/check-steps.mjs feet`, `quick`, `flow`, `stand`, `replay`
and `wall`: all `ok`. The walk sees him stand, start, run, turn, stop and dash.

### Finds

> "also easier picking up items, the classification of rarity items"

**Met.** `node tools/check-loot.mjs play`, `take`, `ranks` and `events`: all
`ok`. The walk takes a find by E and by a click without stopping, and reads the
three ranks as Pebble, Shell and Pearl, each with its own mark and colour, none
green.

### Backpack

> "some inventory and backpack basic mechanism."

**Met.** `node tools/check-bag.mjs pause`, `change`, `full` and `replay`: all
`ok`. The walk opens it, wears, swaps, drops, closes, and sees "Backpack full"
with twelve carried.

### Blinking

> "bob character eye should blink."

**Met.** `node tools/check-steps.mjs blink`: all `ok`. The walk sees him blink
while standing and while running.

### What he wears

> "while wearing different things - armor, different sword, gloves, shoes etc.
> they should reflect in how bob looks and how his movements behave."

**Met.** `node tools/check-gear.mjs looks`, `swap`, `open`, `move`, `press` and
`replay`, and `bash tools/pace.sh --outfits` (every outfit `met`): all `ok`. The
walk sees each of the five places show on him, and feels shoes (a faster run, a
longer dash), armor (a lower hop), gloves (more sweeps) and another sword
(other movements). In the five single finds it tries, none runs a shorter way,
dashes a shorter way or sweeps less often than Bob without it.

### Clothes that look worn

> "the blood clothes on bob - make them look something more than just paint on
> his "body". so it feels like he is wearing them more."

- **The shape: met.** `node tools/check-gear.mjs looks`: every armor, gloves and
  shoes, standing and from behind, reaches past bare Bob's outline and lays ink
  on his green. `compare` made the sheets beside those from before the change.
- **The clothes that move after him: met.** `node tools/check-gear.mjs trail`:
  what he wears trails him in the start, the dash, the stop and the strike and
  comes to rest.

On 29 December the person saw pictures of the new look and said "looks good".
They have not judged it in motion.

### Tests in the background

> "also make sure the blood tests run in the background and not foreground."

**Met.** `node tools/check-background.mjs` runs the four speed checks hidden and
asks macOS all the while; none of their Chromes came to the front.
`node --test tools/chrome.test.mjs` holds that a window needs its word in the
typed command.

### Smooth with all of it in

On 30 December at 01:25, commit `4ace63d`, mains power, load 4.35, in a 120 Hz
window of 1,600 by 1,000 points (3,200 by 2,000 pixels),
`node tools/check-dungeon.mjs smooth --take-the-screen` showed 120 pictures a
second, 99th percentile 10.3 ms, never fewer than 135 enemies in view. The game
is not slower than before the clothes (29 December, `492c855`: 120, 9.3 to
10.2 ms). Hidden, by turns with `fd9b1c6`, the version just before the clothes,
load about 4: 406 and 385 pictures finished a second before, 410 and 462 with the
clothes (finished, not shown). The hall dresses Bob in the outfit drawn with the
most corners (`wear_most` in `src/rules/dungeon.blood`).

## What is not proved

- **How the game feels, and whether the clothes feel worn.** Only the person can
  say.
- **The traffic of the Chrome a person plays in.** `check-network.mjs` covers the
  checks' Chrome only.
- **A fresh install.** Blood and the Homebrew tools were not installed again; the
  download checks alone were repeated.
