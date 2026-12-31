<!-- BEGIN DARK ARMY PACK — managed, edits here are overwritten -->
# Project context — arpg-blood

Ground truth for every agent in `.claude/agents/`. Read this first, before
exploring the tree. If something here contradicts the code, the code wins —
say so in your report rather than silently working around it.

Three sections here are read by machinery, not only by people, so keep their
shape: the **Identity** table (gates), the **Reviewers** table (which domain
reviewer fires on which paths) and the **Conventions** list (what the
preflight, the verifier and the reviewers enforce).

This file has been filled in for the project, so a Dark Army resync leaves it
alone, whatever the marker line above says.

## Identity

| Field | Value |
|---|---|
| `src_dir` | `src/` |
| Framework | a fast action game written in Blood, built to WebAssembly, played in desktop Chrome on this Mac, and on phones by touch |
| Package manager | none |
| `lint_gate` | `bash tools/lint.sh` |
| `typecheck_gate` | `bash tools/typecheck.sh` |
| `test_gate` | `bash tools/test.sh` |
| `build_gate` | `bash tools/build.sh` |
| Plans | `plans/<YYYY-MM-DD>-<slug>.md` |
| Scout reports | `scout/<YYYY-MM-DD>-<slug>/report.md` |
| Manual checks | `manual-check/<YYYY-MM-DD>-<slug>/check.md` |
| Taste canvas | `taste/<slug>/index.html` (committed; `source.*` git-ignored) |
| Security audits | `security-audit/run-<N>/` (git-ignored) |
| Reference docs | `docs/proof.md`, `docs/architecture.md`, `docs/look.md`, `docs/fight.md`, `docs/replay-format.md`, `docs/dependencies.md`, `docs/blood-use.md`, `docs/outcomes.md` |

**Every gate must pass before any handoff.** Run them in the order listed —
the fast ones fail first. Agents read the commands from this table; none of
them hardcodes one.

## Reviewers

One row per domain reviewer. `/buildidea` Phase 6.8 greps the changed-file list
against each regex and spawns every reviewer that matches; `/review --deep`
hands the diff to the first one. The regex is a floor — a reviewer is also
spawned on judgment when the diff touches its domain through other files.

| Agent | Fires when a changed path matches |
|---|---|
| `ab-security-reviewer` | `^\.github/|^\.gitignore$|^docs/deploy\.md|^tools/(public|public-commit|private)(\.test)?\.mjs|^web/(analytics(\.test)?\.mjs|analytics\.js|counts\.(js|html)|facts\.js)|^analytics/|\.env|\.(pem|p12|key)$` |

**Only these paths:** `ab-security-reviewer`

## Architecture

The whole of it is in [`docs/architecture.md`](architecture.md). Read it before
changing code; its rules `R1` onwards name the check for each.

- **Three parts.** `src/rules/` (package `rules`, `caps: []`) decides the game.
  `src/web/` (package `game`) draws it and is the app; it holds every `@export`.
  `web/` is a small loader with no game decisions.
- **Loop.** Fixed ticks, 60 a second, at most 5 caught up in one picture. Floor
  60 pictures a second with 100 enemies, aim 120.
- **Toolchain.** Blood, pinned once in `workspace.blood`, installed by
  `tools/install-blood.sh`. How to write Blood here is the `## Blood` section of
  `AGENTS.md`; read it before any `.blood` file.
- **Build.** Only `tools/build.sh`, into `build/web/`, with 128-bit SIMD off
  (fault 4424). Browser builds need Homebrew's llvm and lld.
- **Looking for new Blood.** `node tools/blood-look.mjs`, by hand, needs the
  network and `gh`; it installs nothing. What the game uses of Blood, what it
  could use and every fault met are in `docs/blood-use.md`.
- **Picture.** blood-web (`vendor/blood-web/`, unchanged) plus our gap code.
  `bash tools/play.sh` shows it; `tools/draw-check.mjs` and `tools/measure.mjs`
  are run by hand, hidden (`measure.mjs` makes its run in a window only with
  `--take-the-screen`). Numbers are in `docs/proof.md`.
- **Recordings.** `replays/`, in the format of `docs/replay-format.md`; answers
  are rewritten only by `tools/replay-update.sh`, with a stated reason.
- **Outside packages.** `docs/dependencies.md` lists every one, with why Blood
  cannot do it; `tools/skeleton.test.mjs` compares it with what is used.
- **Counting.** `web/analytics.js`, in the player's browser only; events in
  `analytics/events.md`, totals on `counts.html`. A fact from Blood travels as a
  part of the frame (`Frame.add_fact`) and `web/facts.js` names the event.
- **Ports and profiles.** Playing is served on the fixed port `127.0.0.1:8377`
  (browser storage belongs to the port) with the profile kept in
  `user-data/play-profile`. Checks use any free port and a throwaway profile.
- **Sound.** Checks are silent by default (`tools/chrome.mjs` mutes Chrome); only
  `tools/play.sh` sounds, so an agent looks at the game with a check, never with
  `tools/play.sh`.
- **Background.** Checks never take the screen or the keyboard: every check's
  Chrome is hidden, and `tools/chrome.mjs` refuses a window unless the typed
  command holds its word. The smoothness run on the screen (`check-feel.mjs
  smooth`, `check-dungeon.mjs smooth`, `check-loot.mjs smooth` and `measure.mjs`)
  needs `--take-the-screen`, the person's word and an hour they pick; no agent
  and no autopilot starts it by itself. A hidden run shows how fast pictures are
  finished, never how many the screen shows or how even they look.
  `node tools/check-background.mjs`, by hand, runs the four hidden and asks macOS
  all the while whether their Chrome is a background program.
- **Network check.** `node tools/check-network.mjs`, by hand, has a hidden
  Chrome play the built game with its connection log on, has a second one leave
  a page failed to load, and fails on a
  connection, DNS question or answer from anywhere but this Mac. It holds for
  the checks' Chrome only: the one a person plays in starts as any Chrome does.
- **Chrome check.** `node tools/play_check.mjs open` drives the built game,
  `move` plays it with real pointer and keys; `keep` proves that stopping play loses nothing stored. Run by hand, not gates.
- **Feel check.** `node tools/check-feel.mjs smooth | feedback | events |
  effects`, by hand, hidden. `effects` counts the numbers over heavy hits, the
  clicks before bugs strike, the hum and the flare's white flash, with pictures
  in `build/feel-effects/`. `smooth` plays the crowd three times and says how fast pictures
  are finished (at least 90 a second); with `--take-the-screen` after it (the
  person's word only) it opens a visible window three times and needs an unlocked
  screen and a Mac that is not busy. Its arena (`?measure=1`, `rules.start_measure`) has
  280 enemies, two in three too tough to fall, and a Bob nothing can harm. The
  sound key is `M`; the reduced-motion setting of the Mac stops the shake.
  Measured before the effects on 29 December 2026 (M5 Max, AC power, 120 Hz,
  3,200 by 2,000 pixels): 120 pictures a second, 99th percentile 10.3 ms,
  enemies in view never under 152. With them, the
  same day: 120, 99th percentile 10.3 ms, lowest 152 or more in view in the runs that passed, 0.2 ms of our
  code a picture (median), 15 hit pauses and about 280 sounds in 20 s; aim 120
  met. Another program's load can make Chrome's visible window stall for 0.2 s at
  a time, on an empty page too; such a run says nothing about the game.
- **Loot check.** `node tools/check-loot.mjs play | smooth | events | take | ranks`, by hand.
  `play` uses real mouse and keys and saves a picture of each rank in
  `build/loot-check/`; `take` asks for finds by E and by a press while Bob runs
  and strikes (`?take=1`, `?take=2` behind a wall) and keeps a dungeon run as
  `loot-3.json`; `ranks` reads the three colours, marks and words and saves a
  picture with and without colour; `smooth` is the feel check's run (hidden, and
  in a window only with `--take-the-screen`), whose arena now has 6
  finds lying and every move change on. `?worn=<number>` starts the arena with
  that find worn.
- **Champion check.** `node tools/check-champions.mjs [look | burst | replay]`,
  by hand, in a hidden muted Chrome with real pointer and key events: the common
  bug and the three champions of each kind told apart by shape (`?champions=1`),
  the mark of a burst with Bob staying, stepping aside and dashing out, and
  `replays/dungeon-4.json` played in the picture, with pictures in
  `build/champion-check/`.
- **Backpack check.** `node tools/check-bag.mjs pause | change | full | rings |
  point | pictures | items | replay`, by hand, in a hidden Chrome with real pointer and
  key events: the pause; each change by keys and mouse and every way through the
  panel; the whole panel at two sizes with every pair of finds that share a
  place; a third ring; pointing; the 30 pictures (look at
  `build/bag-check/sheet.png` and the panel in grey); and recordings played back.
  `?carried=<number>` starts a run with that many finds carried, and
  `?pack=<number>,<number>` (up to twelve) with those ones.
  `items` checks the finds drawn in ink (`docs/look.md`): today's picture until
  one is made, the inked one after, the three frames told apart in grey, the
  first picture no later for the making and no slice over 12 ms
  (`build/bag-check/items.png`); `?items=0` leaves the making out.
- **Gear check.** `node tools/check-gear.mjs looks | swap | open | replay`, by
  hand, in a hidden Chrome: what Bob wears, in every pose, taken in the run and
  changed with the backpack open, with sheets in `build/gear-check/` (look at
  them). `looks` also says how far each armor, gloves and shoes reaches past bare
  Bob's outline and how much ink lies on his green. `compare <folder>` makes the
  sheets of `looks` and `move` and puts each under the sheet of the same name in
  the folder (`build/gear-check/compare/`). `move` measures how each outfit runs, stops, dashes and strikes and
  `press` that each press shows in its first picture. `trail` plays the same keys with less motion and without
  and shows that what he wears trails him and comes to rest, with a sheet of each
  find (`trail-<name>.png`). `?dress=<number>,<number>` (up to ten) starts a run with those finds
  worn. `bash tools/pace.sh --outfits` gives the speeds in every outfit.
- **Dungeon check.** `node tools/check-dungeon.mjs play | fall | smooth |
  events | looks`, by hand. `play` shows that a number always gives the same place and
  that Bob wears in the next one what he wore at the finish, and
  saves pictures in `build/dungeon-check/`; `fall` times the return after a fall;
  `smooth` is the feel check's run in a full great hall
  (`?dungeon=1&measure=1`), hidden, and in a window only with
  `--take-the-screen`, in all three looks in turn or in one
  (`smooth cellars | roots | comb`). `looks` shows each level's look, measures
  its floor against Bob, the ranks of finds and ink, counts green pixels, stands
  Bob at a pool of the Roots and saves pictures. With the levels' looks, measured hidden on 30 December 2026
  (M5 Max, mains power, 3,200 by 2,000 pixels, at least 134 enemies in view):
  cellars 271, roots 333 and comb 309 pictures finished a second (middle of three
  runs), all within 18 ms. With the Cellars' laid stone, pillars and things
  (same Mac, hidden, 3,200 by 2,000 pixels, at least 134 enemies in view, 30
  December 2026): the middle of three was 273 finished a second in one run and
  166 and 208 in two more (load 6 to 17, other programs busy), all within
  18 ms and above the 154 asked of it. With the Roots' rock, roots, water and
  mist (same Mac, hidden, 3,200 by 2,000 pixels, at least 134 enemies in view,
  30 December 2026, load 6 to 16): the middle of three was 206 finished a second,
  all within 18 ms. Two later runs of the finished code gave 155 at load 9 to
  10 and 131 at load 51, the second under the 154 asked of it, so the Roots are
  the slowest look. With the Comb's columns, cells, eggs and burning floor (same
  Mac, hidden, 3,200 by 2,000 pixels, at least 134 enemies in view, 30 December
  2026, load about 20 to 38): the middle of three was 176 finished a second, all
  within 18 ms. A later run of the same work under heavy load had 98.08% within
  18 ms, under the 99% asked. The screen's rate with these looks is not measured.
- **Wall check.** `node tools/check-walls.mjs [cellars|roots|comb]`, by hand,
  with no visible window; the word puts every page in that look.
  It stands Bob against walls and counts what they hide of him, his sweep, bugs
  beside him and charge warnings, also with each find that changes the sweep
  (`?dungeon=1&worn=<number>`); it fails above 100 covered pixels of him or of a
  warning, or any of a bug beside him, and saves pictures in `build/wall-check/`.
  The full great hall with the new clothes, Bob fully dressed by `wear_most`, was
  measured on 30 December 2026 at 01:25 at commit `4ace63d` (M5 Max, mains power,
  load 4.35, 120 Hz, a window of 1,600 by 1,000 points, 3,200 by 2,000 pixels):
  120 pictures a second, 99th percentile 10.3 ms, never fewer than 135 enemies in
  view (`node tools/check-dungeon.mjs smooth --take-the-screen`). That is not
  slower than before the clothes (29 December, `492c855`: 120, 9.3 to 10.2 ms).
  Hidden, by turns with `fd9b1c6`, the version just before the clothes: 406 and
  385 finished a second before, 410 and 462 with them.
- **Attack check.** `node tools/check-moves.mjs show | keys | cut | fight |
  replay`, by hand, in a hidden Chrome with real pointer and key events: which
  movement showed (`docs/look.md`, "Attack movements"), how often, and pictures
  in `build/moves-check/`.
- **Movement check.** `node tools/check-steps.mjs feet | quick | flow | stand |
  replay | wall | blink | edge`, by hand, in a hidden Chrome with real pointer and key
  events: that Bob's feet do not slide, that a press shows in the next picture,
  that nothing jumps and that he blinks in everything he does (`docs/look.md`,
  "Movement of Bob"), with picture strips in `build/steps-check/`. `edge` measures
  that his green outline goes all the way round him standing and eight ways, bare
  and dressed, stays within 5 pixels of him and shows through bugs and a wall,
  with six sheets there.
- **Frame boxes.** `node tools/frame-boxes.mjs make | twice`, by hand, in a
  hidden Chrome with real key events: the readme's moving picture
  (`docs/pictures/frame-by-frame.gif`), four boxes of 48 ticks each, with sheets
  of its frames in `build/frame-boxes/` (look at them: Bob whole, no rock).
  `twice` films everything two times and writes nothing to `docs/`. It alone
  needs `ffmpeg`; no gate does.
- **Speed check.** `bash tools/pace.sh` plays the rules with a scripted player
  and shows the four speeds of `docs/fight.md` beside their targets and Diablo 2;
  it exits 1 on a miss. `--chrome` also times a run and a return after death in
  the built game on the real clock. By hand, not a gate; `test_gate` holds the
  same targets.
- **Touch check.** `node tools/check-touch.mjs move | strike | buttons |
  finish | record | sizes | backpack | items`, by hand: real finger events in a hidden Chrome that
  acts as a phone, upright and on its side; pictures in `build/touch-check/`.
  `backpack` uses the backpack's sheet at 390 x 844, 844 x 390, 844 x 340 and 667 x 320:
  every button by a finger, Bob free of the sheet and every pair of finds without
  cut words (look at the `sheet-*` pictures). `items` sees the inked finds
  whole in the sheet at those four sizes, kept when the full panel turns into the
  sheet, and ready within 60 s on a processor four times slower.
- **Chip time.** `node tools/chip-time.mjs`, by hand, in a hidden Chrome: what
  one picture of the game costs the graphics chip in the arena and the three
  looks, and whether the finds on the floor and the new monsters fit
  (`docs/look.md`, "Measured: the room left"). It waits up to 10 minutes for a
  quiet chip.
- **Keys check.** `node tools/check-keys.mjs keys | turns | strikes | tutorial |
  events | record`, by hand: real key events in a hidden Chrome.
- **Walk.** `node tools/walk.mjs`, by hand, plays the built game once in a hidden
  Chrome with real pointer and key events and says `ok` or `FAIL` for every
  promised behaviour. It also starts the walls check, `check-gear.mjs looks` (the
  clothes' shape) and, where `src/web/sway.blood` exists, `check-gear.mjs trail`
  (their swing). `docs/outcomes.md` holds what it and the other checks gave.
- **Online build.** One workflow, `.github/workflows/deploy.yml`, builds and
  checks each version of `main` on the public repository and publishes the one
  that passed, with no stored key; `tools/public.mjs` lays the public copy out
  and compares the public address with it. Set-up, turning off and going back
  are in [`docs/deploy.md`](deploy.md). Any other workflow a Dark Army resync
  brings is removed.
- **Planning check.** The preflight still holds template checks about money and
  sign-in, so a plan using those words makes it react. Not rules of this game.

## Conventions

The project's own non-negotiables. Each is enforced by a preflight check, a
verifier grep or a domain reviewer; a plan that breaks one is a plan that will
not pass. The planner reads these before writing, the implementer before
coding.

1. **Blood first.** Use what Blood and its own packages offer. An outside
   package needs a written reason why Blood cannot do it.
2. **The Blood version changes only in its own card**, with nothing else in it.
   Never run `blood update` or set `BLOOD_TOOLCHAIN_AUTO=1` outside it.
3. **The browser file comes only from `tools/build.sh`**, with 128-bit SIMD off.
4. **Rules are repeatable.** `caps: []`, whole numbers, fixed ticks passed in,
   and the seeded generator (`std.rand.seeded`). Never `std.rand.below`.
5. **Rules around open Blood bugs** are the list under `## Blood` in
   [`AGENTS.md`](../AGENTS.md), their one home.
6. **Blood 0.0.26's silent pattern change** is named there too.
7. **Number conversions wrap silently**, so clamp before converting.
8. **Expected replay answers change only with a stated reason.**
9. **Desktop Chrome first, and phones by touch.** A phone is checked by
   `node tools/check-touch.mjs`, by hand, in a hidden Chrome that acts as one;
   no real phone's browser is checked by anything.
10. **Nothing leaves this Mac except by one path:** a Lead pushes `main` to
    `bob-arpg` on the person's word, and GitHub's workflow checks and publishes
    it ([`docs/deploy.md`](deploy.md)). Every push needs the person's word. No
    agent and no autopilot ever pushes, publishes or runs a deploy.
11. **Nothing is installed beyond the approved list** (the goal's
    `approvals.md`). Anything else is the person's to decide.
12. **The world is our own:** no names, characters or art from Diablo, and
    nothing downloaded for art or sound.
13. **Never commit or push** unless explicitly asked. A run inside its card
    worktree commits to that card's own branch; that is asked for.
14. **Checks run in the background.** No check opens a window or takes the
    keyboard by itself. Only the person asks for a run on the screen, with
    `--take-the-screen`, at an hour they pick (`## Architecture`, "Background").


## What the tests cannot see

Green proves nothing about these surfaces:

- **Chrome itself.** The gates run the browser file under Node. Only
  `tools/draw-check.mjs` and `tools/play_check.mjs`, run by hand, draw it in
  Chrome. Only `node tools/play_check.mjs move` sends it real pointer and key
  events.
- **Frame rate and feel.** Only a real screen on this Mac shows them.
- **A fresh install.** No test installs Blood or the Homebrew tools again;
  `tools/install-blood.sh --verify-only` repeats the two download checks.
- **A tool that moved.** A Homebrew upgrade can change clang or `wasm-ld` under
  the same paths.
- **Other open Blood bugs.** The answer check asks only the questions in
  `replays/`; a fault in code no case reaches goes unseen.


## Interview branches

`/buildidea` asks at most three questions from `.claude/skills/buildidea/templates/questions.md`.
Branches that the architecture above already settles should be answered from
this file rather than asked.
<!-- END DARK ARMY PACK -->
