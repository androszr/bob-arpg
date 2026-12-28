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
| Reference docs | `docs/proof.md`, `docs/architecture.md`, `docs/look.md`, `docs/fight.md` (the last two are written by the next two steps) |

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

The whole of it is in [`docs/architecture.md`](architecture.md). Read it before
changing code; its rules `R1` onwards name the check for each.

- **Three parts.** `src/rules/` (package `rules`, `caps: []`) decides the game.
  `src/web/` (package `game`) draws it and is the app; it holds every `@export`.
  `web/` is a small loader with no game decisions.
- **Loop.** Fixed ticks, 60 a second, at most 5 caught up in one picture. Floor
  60 pictures a second with 100 enemies, aim 120.
- **Toolchain.** Blood, pinned once in `workspace.blood`, installed by
  `tools/install-blood.sh`. Before writing any `.blood` file, read
  `~/.blood/toolchains/v<pin>/share/skill/SKILL.md` and ask `blood guide <topic>`.
- **Build.** Only `tools/build.sh`, into `build/web/`, with 128-bit SIMD off
  (fault 4424). Browser builds need Homebrew's llvm and lld.
- **Picture.** blood-web (`vendor/blood-web/`, unchanged) plus our gap code.
  `bash tools/play.sh` shows it; `tools/draw-check.mjs` and `tools/measure.mjs`
  are run by hand. Numbers are in `docs/proof.md`.
- **Recordings.** `replays/`; answers are rewritten only by
  `tools/replay-update.sh`, with a stated reason.
- **No online build, on purpose.** If a Dark Army resync brings
  `.github/workflows/` back, remove it again.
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
