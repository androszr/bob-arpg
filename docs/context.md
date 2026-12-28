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
| Framework | a fast action game written in Blood, built to WebAssembly, played in desktop Chrome on this Mac |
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
| Reference docs | `docs/proof.md` |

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
| `ab-security-reviewer` | `^vendor/|^tools/(install-blood|toolchain|env)|workspace\.blood|package\.lock|^\.github/` |

## Architecture

The full architecture is a later step (`docs/architecture.md`). What exists now:

- **Toolchain.** Blood, pinned once, in `workspace.blood`. It is installed by
  `tools/install-blood.sh` under `~/.blood`, from the official release, after
  two fingerprint checks against `tools/toolchain.txt`. Browser builds also need
  clang from Homebrew's llvm and `wasm-ld` from Homebrew's lld. Read
  `~/.blood/toolchains/v<pin>/share/skill/SKILL.md` before writing any `.blood`
  file, and ask `blood guide <topic>`.
- **Layout.** A root `workspace.blood` with small packages below it (decided
  28 December 2026, step 01), not one `package.blood` at the root: `caps` is set
  per package and the workspace pins the compiler.
  - `src/rules/` (package `rules`): the game's rules, `caps: []`, no outside
    packages. Tests sit beside the code in `*_tests.blood`.
  - `src/web/` (package `game`): the browser side, the drawing included. Every
    `@export` lives here, because an export can only be called from its own
    package, and calls plain functions of `rules`. `game.root` is the build entry and names each export
    so that none is dropped. A new export goes into `ffi.symbols` and `root`.
- **Build.** `tools/build.sh` writes `build/web/`: `game.wasm` with 128-bit SIMD
  off (a file that still holds vector instructions is refused), the page from
  `web/` and the vendored `blood-gpu.js`. `tools/env.sh` holds
  the paths and settings every script sources.
- **Frame path, rules to picture.** Each picture `web/main.js` calls the export
  `scene_frame` with page time and window size. `src/web/clock.blood` turns the
  time into at most 5 fixed ticks and a blend amount; `scene.blood` steps
  `rules.World`, places each body between its last two positions (whole numbers
  become `f32` only there) and writes a frame: parts, each a kind (kit or gap)
  and a length. Kit parts are blood-web's `web.GpuBuf` orders (`applyGpu`); gap
  parts are our own (`gap.blood`, `web/gap.js`). The first part is always the
  kit's resize, so the kit creates the WebGL2 context. Order of a picture: scene
  into a 4-sample 16-bit float target with depth (ground, ants in one instanced
  call, lamp), resolve, glow at half and quarter size, final picture. Meshes and
  shaders travel only in the first frame. Colours are in `palette.blood`. The
  page takes `?bodies=`, `?freeze=<tick>`, `?reverse=1` and `?glow=0`.
- **Vendored kit.** `vendor/blood-web/` holds four unchanged files of blood-web
  at commit `3f1b2592314d5529a44578bd515bc5dcc8f164f1` (`VENDOR.md`);
  `tools/lint.sh` checks their fingerprints.
- **Removal rule for the gap code.** `src/web/gap.blood` and `web/gap.js` go once
  the kit itself has depth, edge smoothing and high-range colour and the scene
  passes `tools/draw-check.mjs` and `tools/measure.mjs` on it.
- **Running and checking the picture.** `bash tools/play.sh` builds, serves on
  127.0.0.1 and opens Chrome with a new profile. `node tools/draw-check.mjs`
  reads pixels in headless Chrome; `node tools/measure.mjs` counts pictures a
  second (it opens visible windows). Neither is a gate. Both start Chrome only
  through `tools/chrome.mjs`. Numbers are in `docs/proof.md`.
- **The crowd.** `src/rules/crowd.blood` is a `World` that moves one tick at a
  time, 60 a second, in a square arena of 40 m. Positions are whole numbers of
  1/1024 m (`src/rules/fixed.blood`). `fingerprint` folds the whole state into
  one 64-bit number; a new field of `World` or `Body` goes into it.
- **Recordings.** `replays/crowd-*.json` hold a seed, the orders and expected
  fingerprints. `src/rules/replay.blood` is the only reader: the Blood tests,
  the native program (`tools/replay/`) and the browser export `replay` all use
  it, and `tools/parity.mjs` compares. `tools/test.sh` checks them four ways.
  Expected answers are rewritten only by `tools/replay-update.sh`, which no gate
  calls, and only with a stated reason. The `rules` tests may read files
  (`test_caps: [.Fs]`); the rules themselves still have `caps: []`.
- **Answer check.** `replays/probe.json` holds seeds, draw counts and expected
  answers worked out outside Blood (the JavaScript copy in
  `tools/parity.test.mjs`). The Blood tests assert the same values and
  `tools/parity.mjs` asks the browser file. 64-bit numbers are stored as text.
  `tools/wasm.mjs` is the small loader.
- **Known fault.** `tools/fault-4424/` is the program of Blood issue 4424, built
  three ways by `tools/fault-4424.sh`. It is not a workspace member, and its
  narrow shift is on purpose.
- **No online build, on purpose.** The template's two workflows were removed: the
  goal forbids publishing. If a Dark Army resync brings `.github/workflows/`
  back, remove it again.
- **Planning check.** The preflight still holds template checks about money and
  sign-in, so a plan that uses those words makes it react. They are not rules of
  this game.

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
5. **Rules around open Blood bugs:**
   - No shifts on `u8`, `u16`, `i8` or `i16` in game code; use `u32` and mask
     after shifting left (4424).
   - Never change a value inside another call's arguments (917).
   - No `?` in closures (5652); no returned `Result` in rules, use `fails` and
     `catch` (5452).
   - No custom `Eq` or `Ord` on a range-limited type (5180).
   - No `std.ffi` in game code (3706).
   - Keep the rules in one package, and pass no failing closure to an `@inline`
     function (9078, 8515).
   - No `std.hot.with_box` or `try_with_box`; use `try_box_take` and
     `try_box_put` (5102).
   - Large data goes in `Vec`, not in arrays on the stack (7101).
   - Log the replay seed and inputs, because a crash in the browser says little
     (4421, 2316).
   - Export only what the page calls (8224).
6. **Blood 0.0.26's silent pattern change:** a constant's name inside a struct
   pattern binds a new local, so write `{ CONST: CONST }`.
7. **Number conversions wrap silently**, so clamp before converting.
8. **Expected replay answers change only with a stated reason.**
9. **Desktop Chrome only.** There is no mobile behaviour.
10. **Nothing leaves this Mac.** No push, no deploy, no publishing.
11. **Nothing is installed beyond the approved list** (the goal's
    `approvals.md`). Anything else is the person's to decide.
12. **The world is our own:** no names, characters or art from Diablo, and
    nothing downloaded for art or sound.
13. **Never commit or push** unless explicitly asked. A run inside its card
    worktree commits to that card's own branch; that is asked for.


## What the tests cannot see

Green proves nothing about these surfaces:

- **Chrome itself.** The gates run the browser file under Node. Only
  `tools/draw-check.mjs`, run by hand, draws it in Chrome. Nothing takes input
  yet.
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
