# Architecture: how Bob: Total Debug is put together

Written 28 December 2026 from what the first three steps measured on this Mac
(`docs/proof.md`). It says which part decides the fight, which part draws it, how
they talk and how much time each may use. The last sections are the rules later
code follows and the answers to the seven architecture questions.

Where this differs from the code, the difference is named under "Who does what"
with the step that closes it. A number marked `target` has not been measured.

## What was measured

Mac: Apple M5 Max, macOS 27.2.1, display at 120 Hz. Blood 0.0.26.

| What | Value | How measured | Step |
|---|---|---|---|
| Browser build, empty Blood cache | 4.3 s | `bash tools/build.sh` with its cache pointed at an empty folder, load average about 8.5 | 04 |
| Browser build, repeated | 0.6 s | the same command again | 04 |
| Size of the browser file, `game.wasm` | 322,465 bytes | `bash tools/build.sh` | 03, again in 04 |
| Fault 4424, default browser build | still there: answers 14558 where 6 and 2 are right | `bash tools/fault-4424.sh` | 01 |
| Fault 4424, with `BLOOD_CPU=no-simd128` | gone | `bash tools/fault-4424.sh` | 01 |
| Replays agreeing: tests, optimised tests, native program, browser file | 4 recordings, 88 checkpoints, all the same | `bash tools/test.sh` | 02 |
| The same recordings inside Chrome | 88 checkpoints and 9 probe cases passed | `node tools/draw-check.mjs` | 03 |
| Pictures a second, 300 bodies, visible window | 120.0 (the screen's limit) | `node tools/measure.mjs --take-the-screen`, run A | 03 |
| Gap between pictures, slowest 1 in 100, 300 bodies | 10.3 ms; no gap over 20 ms | `node tools/measure.mjs --take-the-screen`, run A | 03 |
| Pictures a second, 300 bodies, no rate limit | 170.3, then 380.8 the same evening | `node tools/measure.mjs`, run B | 03 |
| Processor time in Blood for one picture, 300 bodies, median | 0.3 ms (run A), 0.5 ms (run B) | `node tools/measure.mjs --take-the-screen` | 03 |
| Processor time to hand the drawing orders to Chrome, median | 0.1 ms | `node tools/measure.mjs` | 03 |
| One rules tick, 300 moving bodies, under Node | 0.169 ms median, 0.377 ms slowest | `node tools/parity.mjs --timing` | 02 |
| One rules tick, 1,200 moving bodies, under Node | 0.959 ms median, 1.313 ms slowest | `node tools/parity.mjs --timing` | 02 |
| Pictures a second, 1,200 bodies | 120.0 visible, 132.2 with no rate limit | `node tools/measure.mjs --take-the-screen` | 03 |
| Graphics chip time for one whole picture | 0.95 ms in the arena, 4.1 to 5.1 ms in the three looks (31 December 2026, part of the run with the chip busy) | `node tools/chip-time.mjs`; `docs/look.md`, "Measured: the room left" | inked items |

The rules measured so far only move bodies and push them apart. Nothing fights,
takes input, makes a sound or saves, so every share below leaves room for that.

## Browser or Mac app

| Option | What it gives | What it costs now | What it costs later |
|---|---|---|---|
| Browser, desktop Chrome | plays on this Mac with what is already here | built and measured | a Mac app needs our own link to the Mac's graphics |
| Mac app | its own window, the Mac's graphics directly | our own drawing link before anything shows | a browser version is a second drawing layer |
| A web page inside an app shell | an icon to click | an outside package, not approved | two things to keep current |

**Chosen:** browser first, because it is built and draws 300 bodies at 120 pictures a second. A Mac app later moves the rules package over unchanged. It is desktop Chrome first; a phone plays by touch, and Safari has not been tried.

## Drawing

| Option | What it gives | Licence | What it costs now | What it costs later |
|---|---|---|---|---|
| blood-web plus our own small gap code | Blood writes the WebGL2 orders | blood-web: MIT, copyright 2026 Anomaly (`vendor/blood-web/LICENSE`); gap code is our own | built: depth, edge smoothing and glow in `src/web/gap.blood` and `web/gap.js` | blood-web is marked experimental; the gap code goes when the kit catches up |
| Our own WebGPU layer from nothing | full control of the graphics chip | our own code, no outside licence; WebGPU is part of Chrome | a whole drawing layer before anything shows | ours to maintain for good |
| three.js on WebGPU | a mature drawing package | MIT, copyright 2010-2025 three.js authors (the LICENSE file of release r181, read 28 December 2026; nothing installed or copied) | an outside package that needs approval, and drawing moves out of Blood | keeping it current |

**Chosen:** blood-web plus our own gap code. It passed the picture check and the frame count, so the three.js fallback has no measured reason.

blood-web is pinned to commit `3f1b2592314d5529a44578bd515bc5dcc8f164f1`
(`vendor/blood-web/VENDOR.md`). blood-web's pull request 15, a WebGPU bridge, was
read on 28 December 2026: open, not merged and not copied in. The gap code goes
once the kit itself has depth, edge smoothing and high-range colour and the scene
passes `tools/draw-check.mjs` and `tools/measure.mjs` on it.

One picture today: the ground, the ants (264 triangles each, one instanced call)
and the lamp in a 4-sample 16-bit float target with depth, a resolve, glow at
half and quarter size, and the final picture. Meshes and shaders travel only in
the first picture. The page takes `?bodies=`, `?freeze=<tick>`, `?reverse=1` and
`?glow=0`. `bash tools/play.sh` builds, serves on the fixed port
`127.0.0.1:8377` and opens Chrome with the profile kept for playing
(`user-data/play-profile`). `tools/draw-check.mjs` and `tools/measure.mjs` are not
gates; every check starts Chrome only through `tools/chrome.mjs`, with a
throwaway profile. That start is hidden unless a window is asked for with its
word in the typed command (`--open` to play, `--take-the-screen` to measure on
the screen), and it is muted, so checks are silent with a window or
without; only `tools/play.sh` sounds, and an agent looks at the game with a
check, never with `tools/play.sh`. A check's Chrome also reaches nothing but
this Mac, because that start tells it that no other address exists and to use
no proxy, and its profile tells it not to ask why a page failed to load (it
still tries other names and finds none; `node tools/check-network.mjs`, by hand,
records its connections and fails on any other); the Chrome a person plays in is
not held to this.

Bob is green: his pictures carry their own colours, which the world pass writes
as amounts of red, green and blue and the final pass in `src/web/shaders.blood`
keeps (`docs/look.md`, "How Bob's colour reaches the screen"). Nothing else on
screen is green.

## Who does what

| Option | What it gives | What it costs now | What it costs later |
|---|---|---|---|
| Blood rules, Blood drawing and app, a small JavaScript loader | the game is Blood; the rules are provable without a picture | two packages and a few messages to keep clean | the loader grows a little with sound, input and saving |
| Blood rules, everything else in TypeScript | mature browser tools | a second language for most of the game | two sides to keep in step |
| One Blood package for everything | no boundary to design | nothing | drawing could change the fight; the rules could not move elsewhere |

**Chosen:** three parts, because the charter asks for Blood first and replays need rules that nothing else can touch. An older report put drawing, input, sound, menus and saving in TypeScript; that split no longer holds.

| Part | Where | Decides | Never does |
|---|---|---|---|
| Rules | `src/rules/`, package `rules` | movement, enemies, hits, loot, the dungeon | read a clock, a file or the network; draw |
| Drawing and app | `src/web/`, package `game` | picture, choice of sound, on-picture text, menus, storage, turning a pointer position into a place on the ground | change the rules' state except by handing inputs to a tick |
| Loader | `web/` | starts the browser file; carries graphics, sound, input, storage and counting calls | make any game decision |

A dungeon is part of the world (`rules.World.dungeon`, `src/rules/dungeon.blood`):
its tiles, rooms, lamps and where each enemy started. Ways round walls are in
`src/rules/way.blood`. `src/web/place.blood` draws the walls and lamps and writes
the words at the end.

The rules package's public surface is five kinds of call:

| Kind | Today |
|---|---|
| start | `rules.start_arena` and `rules.start_quiet` (no packs); `rules.start` and `rules.start_heap` for a crowd with no player; `rules.start_run`, `rules.start_swing` and `rules.start_pack` for the trial scenes; `rules.start_dungeon_loot`, `rules.start_dungeon_from` (with the finds of the one before), `rules.start_dungeon_worn` and `rules.start_dungeon_measure` for a dungeon; `rules.start_champions` for the champion check, and `rules.champions_on`, which the played starts call |
| step | `rules.step` with a list of `rules.Order` |
| view | reading the public fields of `rules.World` without changing them |
| save and load | not built |
| fingerprint | `rules.fingerprint`; `rules.play` runs a recording and returns fingerprints |

`rules` makes more public than those five kinds: `probe` (the answer check),
`read` and the recording types with `ReplayError` (checking a recording), `hex16`
(printing a fingerprint), the number helpers `root`, `length`, `toward` and
`clamp_i32` with `Vec2`, and the constants `ARENA`, `UNIT`, `MAX_BODIES`,
`TICKS_PER_SECOND`, `EVERY` and `CONTENT`. They stay public for the tools and
tests. Drawing and app code uses only the five kinds, the constants, `probe` and
`ReplayError`; case R4 of `tools/skeleton.test.mjs` holds that list.

Every `@export` lives in `src/web/root.blood`, because an export can only be
called from its own package. A new export goes into `ffi.symbols` in
`src/web/package.blood` and into `game.root`, so that it is not dropped. Export
only what the page or a check calls.

Where today's code differs:

- `probe`, `replay`, `crowd_new`, `crowd_tick` and `crowd_drop` are exports for
  the checks and timing, not for play. All five stay, because
  `tools/parity.mjs` and `tools/draw-check.mjs` call them; the loader may not
  (case R10).
- There is no save code yet; the sounds are made in `src/web/sound.blood`.
- The page with `?bodies=` or `?freeze=` shows the picture checks' crowd of ants,
  which walks to the middle. `?arena=1` (also `?quiet=1`, `?measure=1` and
  `?worn=`) shows Bob in the arena, and `?champions=1` the twelve still bugs of
  the champion check; otherwise the page shows a dungeon,
  `?dungeon=<number>`, or number 1. A run's seed is the time, or
  `&seed=<number>` if given. The checks' scenes outside a dungeon (`?bodies=`,
  `?freeze=`, `?quiet=`, `?measure=`, `?worn=`, `?take=`, `?carried=`,
  `?dress=`, `?pack=`, `?champions=`) keep seed 1 unless one is given.

The loader passes pointer and keys to `scene_input` and calls `scene_ask`
before `scene_frame`; `scene_state` is read only
by checks. The run's recording reaches the page a line at a time as frame parts
(`src/web/record.blood`), what a tick is told before it runs, so that it
survives a crash in that tick.

## What crosses between the parts

Inputs, events, saves and replays are flat, versioned data that we define, never
Blood's memory layout. Rules take and give whole numbers. Positions are in
1/1024 m, in a square arena of 40 m.

| Message | From | To | How often | Shape |
|---|---|---|---|---|
| Raw pointer and keys | loader | drawing and app | as they happen | numbers: kind, window position or key (W, A, S, D as a way, 1, 2, H, "every key up", a thumb's way and whether fingers steer (`web/touch.js`), and for the backpack B, X, Escape, the arrows, a press on a slot, the pointer coming to one and how much of the picture its sheet covers, from below or from the right) |
| Player inputs for a tick: move target, held, dash, skill, aim, turned number | drawing and app | rules | every tick they change | `rules.Order`: player number, target, held, dash and flare with their aim, Shift, the enemy pressed on, the way the keys push, a change of the backpack; turned numbers are not there yet |
| Tick call | drawing and app | rules | 60 a second | `rules.step` with the tick's orders |
| Read-only view of the state | rules | drawing and app | every picture | the public fields of `rules.World` |
| Events of the tick: hit, fall, warning, sweep, flare, dash, Bob hurt, down and up; drop, pick-up, a full backpack and a find gone; a champion's fall and a burst | rules | drawing and app | every tick | `rules.World.events`: kind and whole numbers, not in the fingerprint |
| Fingerprint | rules | checks | every 300 ticks of a recording and at listed ticks | one 64-bit number, stored as 16 hexadecimal digits |
| Recording | file in `replays/` | rules | in checks | plain JSON with a version: seed, inputs by tick, expected fingerprints (`docs/replay-format.md`) |
| Save bytes | rules and app | loader, browser storage | between places | our own versioned bytes |
| Settings | drawing and app | loader, browser storage | when changed | kept apart from the save: `web/settings.js`, so far whether the first-run words were seen |
| Drawing orders | drawing and app | loader | every picture | `scene_frame` writes parts, each a kind and a length: kit orders (`web.GpuBuf`), gap orders, or a fact to count |
| Finds' pictures | loader | drawing and app | a slice after a picture, until all are made | the exports `items_open`, `items_make` (the find wanted and how many spots; answers 0, or a finished picture: number, side, then red, green, blue and cover) and `items_close` (`src/web/forge.blood`); the page times the slices, since the game reads no clock |
| Sound orders | drawing and app | loader | when something sounds | a part of the frame: for each start the sound, its variant, how loud and how fast; the samples are made once at load by the export `sound_bank` (`src/web/sound.blood`, `web/sound.js`). The hum is the one sound the page starts itself, looped, at the first press |
| Words over the picture: the line about a find, what is worn, names near Bob, what the touch buttons show, the closing words, the first-run words, the backpack panel, the pictures of the finds and of dressed Bob, the numbers over heavy hits | drawing and app | loader (`web/words.js`) | when they change | a part of the frame: a slot and text |
| Counts of use | drawing and app | loader | when something happens | a part of the frame: a code and a whole number; counted in the player's browser only. An import into the browser file was not used: the linker flag it needs breaks the native test build |

Recordings are read only by `src/rules/replay.blood`: the Blood tests, the native
program in `tools/replay/` and the browser export `replay` all use it, and
`tools/parity.mjs` compares. `replays/probe.json` holds answers worked out outside
Blood. Seeds and fingerprints are text, because JavaScript numbers lose digits.
The rules' tests may read files (`test_caps: [.Fs]`); the rules themselves may
not. Expected answers are rewritten only by `tools/replay-update.sh`, which no
gate calls, and only with a stated reason. `fingerprint` folds in the whole state,
so a new field of `World` or `Body` goes into it.

### Where the game's numbers live

The thirty finds are a table of their own, `src/rules/finds.blood`.
The numbers for skills, enemies, waves and finds are compiled into package
`rules`, as constants and tables in `src/rules/content.blood` (step 08 starts it, with the movement and dash numbers;
split it into more `content` files beside it if it grows). They are not read from
files and not passed to start: the rules have `caps: []`. A number turned while
playing arrives as an input to a tick, so it is part of the recording. A
recording names the set of numbers it was made with (`content`, `rules.CONTENT`);
a change to a number that changes a fight changes that name.

## The game loop and the time budget

- The rules run in fixed ticks, 60 a second (`rules.TICKS_PER_SECOND`,
  `src/web/clock.blood`). Pictures run as fast as the screen asks, each drawn
  between the last two finished ticks. Positions become `f32` only for drawing.
- One picture catches up by at most 5 ticks. The rest is let go, so a slow moment
  slows the game instead of freezing it.
- The game pauses in a hidden tab: Chrome stops asking for pictures, and on return
  the missed time beyond 5 ticks is let go.
- The open backpack (B) pauses the game: no tick runs, and the time is not made
  up later (`Clock.still`). The picture is still drawn. What was changed becomes
  orders for the first tick after closing.
- Each input is stamped with the tick that will use it.
- A short hold on a heavy hit delays ticks in real time. It never changes what a
  tick computes.

Feel lives outside the rules. `src/web/feel.blood` and `src/web/sound.blood`
read the events of each tick (`rules.World.events`) and write nothing back; their
chance is their own. A hold (50 ms, at most one in 0.25 s and 100 ms in any
second) is `Clock.hold`: the clock lets that much picture time go by with no tick
and never makes it up, so no tick is skipped or changed, and a press made
meanwhile goes to the next one. `node tools/check-feel.mjs feedback` shows in
Chrome that a recording of such a fight plays to the same state by the rules
alone.

At 120 pictures a second one picture has 8.3 ms. The processor and the graphics
chip work side by side, so each has that time. The hard floor is 60 pictures a
second with at least 100 enemies on the picture; 120 is the aim.

| Part | Where | Milliseconds | How known |
|---|---|---|---|
| Rules | processor | 2.0 | target; step 03's run used step 02's rules, 0.169 ms median for 300 moving bodies, with no fighting |
| Preparing the picture | processor | 1.0 | target; step 03 measured 0.3 ms median for all Blood work of a picture at 300 bodies |
| Drawing orders | processor | 1.0 | target; step 03 measured 0.1 ms median to hand them over |
| Sound and input | processor | 0.5 | target; built in step 10, not timed apart: all Blood work of a picture, sound picking included, is what `node tools/check-feel.mjs smooth` prints, hidden or on the screen |
| Left free for the browser | processor | 3.8 | target; what the other shares leave |
| Graphics chip, whole picture | graphics chip | 6.5 | target; measured 0.95 to 5.1 ms on 31 December 2026 (`docs/look.md`, "Measured: the room left"); step 03 finished whole pictures of today's scene at 170.3 to 380.8 a second with no rate limit, at 3,200 by 2,000 pixels |

Step 05 divides the graphics chip's share in `docs/look.md`.

## How many at once

| Thing | Number | How known | Measured with | Step |
|---|---|---|---|---|
| Enemies alive | 300 | 300 moving bodies measured; 300 fighting enemies is a target | `node tools/measure.mjs`, `node tools/parity.mjs --timing` | 09, 10 |
| Enemies on the picture | at least 100 | target | the frame check step 10 writes | 09, 10 |
| Shots | 200 | target | the frame check step 10 writes | 10 |
| Drops on the ground | 64 | target | the loot checks and the frame check | 11 |
| Effect marks | 2,000 | target | the frame check step 10 writes | 10 |
| Lights | 1 light that casts shadow; small ones that never move are worked out once a dungeon | 1 light measured | the frame check step 10 writes | 10 |

The rules hold at most 5,000 bodies (`rules.MAX_BODIES`).

When time runs short, effects give way first: marks and sparks, then small
lights, then glow, then the level's shadow. Enemies, rules ticks and what keeps
Bob readable never give way.

## One thread

The browser file runs on one processor thread. This rules out:

- rules on a thread of their own;
- long work inside one picture: making a dungeon or sounds happens between places
  or is cut into slices;
- calls that wait.

Outside that thread are the graphics chip and the browser's own sound thread.
Large data goes in `Vec`, not in arrays on the small stack.

## Folders

`tools/skeleton.test.mjs` reads this table: a row marked `yes` has to exist, one
marked `no` must not yet, and every folder at the root (but `design/` and the
dot folders) and under `src/` needs a row.

| Path | What it holds | May use | There now |
|---|---|---|---|
| `src/rules/` | the rules and their tests | Blood's standard library only | yes |
| `src/web/` | drawing and app, the exports, their tests | `src/rules/`, `vendor/blood-web/` | yes |
| `src/web/bob/` | Bob's pictures, the one art not made by our own code | `src/web/` | yes |
| `web/` | the page, the loader and the counter | the browser file's exports | yes |
| `replays/` | recordings and expected answers | nothing | yes |
| `tools/` | gates, checks, the native replay program, the program of fault 4424 | all of the above; nothing uses `tools/` | yes |
| `vendor/blood-web/` | four unchanged files of blood-web and their fingerprints | nothing of ours | yes |
| `docs/` | this document and the others | nothing | yes |
| `design/web/` | Dark Army's design kit; the game does not use it | nothing | yes |
| `analytics/events.md` | the list of counted events | nothing | yes |

`workspace.blood` at the root lists the packages and pins the compiler. Build
output goes into `build/`, which is not committed. `tools/env.sh` holds the paths
and settings every script sources. `tools/fault-4424/` is not a workspace member,
and its narrow shift is on purpose. Before writing any `.blood` file, read
`~/.blood/toolchains/v0.0.26/share/skill/SKILL.md` and ask `blood guide <topic>`.

## Saves and settings

- A save is our own versioned bytes. A reader ignores a field it does not know,
  and gives a missing field its default.
- Settings are kept apart from the save, so a broken or removed save does not
  reset them.
- Both live in the browser's storage on this Mac. Nothing is sent anywhere.
- The proof keeps settings only. `docs/fight.md` (step 06) lists what a save holds.
- The one setting is `tutorial_seen`, under `arpg-blood.settings`
  (`web/settings.js`).
- Not built yet: if the program stops on an error in the browser, the page starts
  again, and resumes from a save once saves exist. The proof has no save to resume
  from. The game logs the seed and inputs so the run can be repeated natively.

## Playing together later

No network code is written now. Three things keep it possible:

- every input carries a player number;
- the state holds a list of players, with one entry;
- results come only from the seed and the inputs.

The first two arrive with the player in step 08. They change fingerprints, which
is a stated reason to rewrite expected answers.

## The way out

The rules sit behind start, step, view, save and load, and fingerprint. Messages
are our own flat, versioned data. Recordings are plain JSON, so rules rewritten in
another language are proved by the same files. Numbers that describe skills,
enemies and finds are kept in tables of their own, apart from the code that reads
them.

- If Blood cannot draw smoothly, drawing alone moves to three.js, after a measured
  failure and the person's approval.
- If the rules must leave Blood, they are rewritten behind the same five calls.
  The rules use only Blood's standard library, so no packages need replacing.

Three reasons to switch: a silent wrong result cannot be avoided; a Blood upgrade
costs more than a day twice; Blood stops being released.

## Rules the code follows

`tools/skeleton.test.mjs`, run by `tools/test.sh`, checks the rules that name it.
Each of its checks is also run against a planted bad example.

| Id | Rule | Check | Wired in by |
|---|---|---|---|
| R1 | The rules package declares `caps: []` | `node --test tools/skeleton.test.mjs` | exists |
| R2 | In the rules, time is only a count of ticks; no clock is read | `node --test tools/skeleton.test.mjs` | exists; `caps: []` also refuses `std.sys.Clock` at typecheck |
| R3 | Randomness is only the seeded generator, never `std.rand.below` | `bash tools/lint.sh` | exists |
| R4 | Drawing never changes rules state; it reads the state and hands inputs to a tick | `node --test tools/skeleton.test.mjs` | exists |
| R5 | No shifts on 8 or 16 bit numbers: the check refuses any shift in `src/` that is not marked as a masked 32-bit one | `node --test tools/skeleton.test.mjs` | exists |
| R6 | No `?` inside a closure | `node --test tools/skeleton.test.mjs` | exists; a closure with no parameter inside an `if` or `while` header is left to review |
| R7 | No value is changed inside another call's arguments; the check finds a `mut` argument or a draw (`.next()`) written there, review covers other methods that change their receiver | `node --test tools/skeleton.test.mjs` | exists |
| R8 | One command builds for the browser, with 128-bit SIMD off set inside it; a file with vector instructions is refused | `bash tools/build.sh` | exists |
| R9 | Every recording gives the same fingerprints in the tests, the native program and the browser file | `bash tools/test.sh` | exists |
| R10 | No game decision is made in `web/` | `node --test tools/skeleton.test.mjs` | exists |
| R11 | No game decision is made in `src/web/` | `node --test tools/skeleton.test.mjs` | exists: orders are made only from pointer, keys and fingers (`input.blood`) and by the timing export |
| R12 | Every outside package has a written reason why Blood cannot do its job | `node --test tools/skeleton.test.mjs` | exists |
| R13 | Nothing is sent over the network | `node --test tools/skeleton.test.mjs` | exists, and `node tools/play_check.mjs open` watches the requests Chrome makes; `node tools/check-network.mjs`, by hand, records every connection of a check's Chrome, its own traffic included (not the Chrome a person plays in) |
| R14 | The picture's colours are set only in `src/web/palette.blood`, all greys but the three ranks of finds, which `web/page.css` mirrors, and one set of one main colour for each dungeon level, never green, and the quiet set of what finds are made of and lit by (`MATTER_*`, `ITEM_INK`), never green, and the shaders write amounts of light; Bob's pictures, those we draw in his grid and his tongue effect are exempt and carry their own colours | `node --test tools/skeleton.test.mjs` | exists |
| R15 | No `std.ffi`, `std.hot.with_box` or `std.hot.try_with_box` | `bash tools/lint.sh` | exists |
| R16 | Vendored files stay unchanged | `bash tools/lint.sh` | exists |
| R17 | No check opens a window or takes the keyboard by itself | `node --test tools/chrome.test.mjs` | exists; `tools/chrome.mjs` also refuses a window without its word, and `node tools/check-background.mjs` asks macOS |

A check that reads source text is a net, not a proof: review still covers what it
cannot see.

The page's own black background and white error text in `web/page.css` are not
part of the picture that R14 covers. The other rules around open Blood faults are
under `## Blood` in `AGENTS.md`.

## Every question answered

| No | Question | Section |
|---|---|---|
| 1 | Browser or desktop app? | Browser or Mac app |
| 2 | How is the picture drawn, and under which licences? | Drawing |
| 3 | How is the game split, and what crosses between the parts? (also "What crosses between the parts") | Who does what |
| 4 | What are the loop and the time budget? | The game loop and the time budget |
| 5 | How many things at once, and how is that measured? | How many at once |
| 6 | What does one thread mean for the game? | One thread |
| 7 | Where does everything live, what are saves and settings, and can people play together later? (also "Saves and settings", "Playing together later") | Folders |

## Decisions and what was turned down

| Decision | Picked | Turned down |
|---|---|---|
| Blood version | 0.0.26, pinned in `workspace.blood`; a new one is its own card | following the newest release |
| Where it runs | desktop Chrome | Mac app, app shell |
| Drawing | blood-web plus our gap code, on WebGL2 | own WebGPU layer, three.js, the unmerged pull request 15 |
| Vector and matrix maths | our own few functions in `src/web/view.blood` | Blood's `math` package, which needs a download that is not approved |
| 128-bit SIMD | off, inside `tools/build.sh` only | the default build, which shows fault 4424 |
| Checks | the four gate scripts, run on this Mac and again by the one publishing workflow before it publishes (`docs/deploy.md`) | a second build by the host, which would publish files that were not checked |
| Counts of use | kept in the player's browser | any sending |
| Processor shares | rules 2.0, picture 1.0, orders 1.0, sound and input 0.5, free 3.8 | the first sketch of 1.5 each for picture and orders, five and fifteen times what was measured |
| Small lights | those that never move are worked out once a dungeon, into a picture of distances | 16 moving lights as a target |
| Skill, enemy, wave and find numbers | compiled into `rules`, in `src/rules/content.blood` | files read by the page and passed to start, which needs a format and a reader before the first fight |
