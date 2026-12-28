# Proof: measurements and records

Step 01, 28 December 2026, macOS 27.2.1 on Apple silicon, Node 26.14.0.

## Tools

| Tool | Approved | Installed | Size on disk |
|---|---|---|---|
| Blood | 0.0.26 | 0.0.26 (`blood 0.0.26 (#26b18274, store vintage #33f2e756)`) | 240 MB (`~/.blood`) |
| llvm | 23.1.8 | 23.1.8 (`Homebrew clang version 23.1.8`), pinned | 1.6 GB (`/opt/homebrew/Cellar/llvm`) |
| lld | 23.1.8 | 23.1.8 (`Homebrew LLD 23.1.8`), pinned | 5.8 MB (`/opt/homebrew/Cellar/lld`) |
| z3 | 5.5.0 | 5.5.0, pinned | 47 MB (`/opt/homebrew/Cellar/z3`) |

Blood's cache, `~/.cache/blood`, was 127 MB after the runs below (capped at
2 GB by `tools/env.sh`).

### The install of Blood

Archive `blood-0.0.26-macos-arm64.tar.gz`, 139,697,893 bytes, from the release
`v0.0.26` of `anomalyco/blood` (published 2026-12-28T19:13:20Z, marked immutable).

- Check 1, `shasum -a 256`: passed,
  `d057a989731a975d68da322a5cee546b72dff5a0553ae9a7df0bf3cdbe2bf028`.
- Check 2, `gh release verify-asset v0.0.26`: passed, tag at
  `5e39bf1df33b6f948a10ad29dc8060682bf0233d`.
- Installer `tools/install/install.sh` at tag `v0.0.26`, read in full before it
  ran, SHA-256
  `274a4dcb8b763c0f565110f77aa764f26b1d46dd071cbed569ecf195ede8adb3`
  (`tools/install-blood.sh` refuses any other).
- With one digit of the fingerprint changed, `--verify-only` stopped at check 1
  and `~/.blood` did not exist afterwards.

Commands, in order:

```
bash tools/install-blood.sh --verify-only --toolchain-file <copy with one digit changed>
bash tools/install-blood.sh --verify-only
bash tools/install-blood.sh
```

The installer's own output:

```
installer fingerprint: 274a4dcb8b763c0f565110f77aa764f26b1d46dd071cbed569ecf195ede8adb3
Installed blood 0.0.26 to /Users/robertandrosz/.blood/toolchains/v0.0.26
Set default toolchain to 0.0.26 (/Users/robertandrosz/.blood/bin/blood)
installed Blood 0.0.26 under /Users/robertandrosz/.blood
```

It ran with a bare environment and its temporary folder under `build/download/`,
which the script removes on exit. In the home folder the only new entry right
after the install was `.blood`; the shell profiles had the same fingerprints
before and after. No profile was edited and no `curl … | sh` or `blood update`
was run. `gh` and Homebrew keep their own download caches.

`cat ~/.blood/toolchains/v0.0.26/.archive-sha256` prints the fingerprint above.

### The Homebrew three

With `HOMEBREW_NO_AUTO_UPDATE=1`, `HOMEBREW_NO_INSTALL_UPGRADE=1`,
`HOMEBREW_NO_INSTALLED_DEPENDENTS_CHECK=1` and `HOMEBREW_NO_INSTALL_CLEANUP=1`,
`brew install --dry-run llvm lld` offered the three approved versions and one
upgrade that the approvals file did not cover:

```
==> Would install 2 formulae:
llvm  23.1.8  (422.1MB)
lld   23.1.8  (1.9MB)
==> Would install 1 dependency for llvm:
z3 5.5.0
==> Would upgrade 1 dependency for llvm:
lz4 1.11.1 -> 1.12.0
```

The first run stopped there and installed nothing. **On 28 December 2026 the
person approved the `lz4` upgrade** (answer "A, yes" to the question on the
card). The dry run was repeated, listed the same, and then these ran, with the
same four settings:

```
brew install llvm lld
brew pin llvm lld z3
```

**`lz4` was not upgraded after all: 1.11.1 before, 1.11.1 after.** Homebrew
announced the upgrade and then poured only `z3`, `llvm` and `lld`. llvm and lld
record 1.12.0 as the version their package was built with, and
`brew linkage --test llvm lld z3` passed with 1.11.1. It was not upgraded by hand
and is not pinned. After the install `node --version` gave v26.14.0, and `zstd`
1.6.0 packed and unpacked a line.

`brew linkage` switches Homebrew's developer mode on by itself. It was switched
back off (`brew developer off`) right after.

### `brew list --versions` before and after

Before: the 71 lines below. After: the same, plus `lld 23.1.8`, `llvm 23.1.8` and
`z3 5.5.0`. Pinned before: nothing. Pinned after: `lld`, `llvm`, `z3`.

```
abseil 20260817.0
ada-url 4.1.1_1
autoconf 2.73
brotli 1.2.1
c-ares 1.34.9
ca-certificates 2026-12-03
certifi 2026.11.20
cffi 2.1.1_1
cmake 4.5.2
curl-impersonate 2.4.2
dav1d 1.5.5
deno 2.9.9
ffmpeg 9.1_1
flyctl 0.5.27
fmt 12.2.1
gettext 1.0
gh 2.108.0
giflib 6.1.3
git 2.56.1
hdrhistogram_c 0.12.1
icu4c@79 79.1
jpeg-turbo 3.2.2
json-c 0.19
lame 4.1
libffi 3.8.3
libnghttp2 1.71.0
libpng 1.6.59
libtiff 4.7.2
libunistring 1.5
libuv 1.53.0
libvmaf 3.2.1
libvpx 1.17.0
little-cms2 2.20
llhttp 9.5.0
lz4 1.11.1
m4 1.4.21
merve 1.2.2_6
mlx 0.33.0
mlx-c 0.8.0_3
mpdecimal 4.0.1
mpg123 1.34.1
nbytes 0.1.5
node 26.14.0_2
ollama 0.40.25
openssl@3 3.5.10
openssl@4 4.1.1
opus 1.6.1
pcre2 10.49
pkgconf 3.0.11
pnpm 12.29.0
pycparser 3.12
pyenv 2.8.15
pyenv-virtualenv 1.4.1
python@3.12 3.12.16
python@3.15 3.15.3
readline 8.3.6
sdl2-compat 2.32.76
sdl3 3.4.22
simdjson 5.4.1
simdutf 9.5.1
sqlite 3.54.1 3.55.0
svt-av1 4.3.0
trafilatura 2.4.0
uvwasi 0.0.23
webp 1.6.0
x264 r3222
x265 4.4
xz 5.8.5
yt-dlp 2026.12.12
zstd 1.6.0
claude-code 2.1.352
```

### Removing what was installed

```
chmod -R u+w ~/.blood && rm -rf ~/.blood ~/.cache/blood
brew unpin llvm lld z3
brew uninstall lld
brew uninstall llvm
brew uninstall z3
```

## Fault 4424

`bash tools/fault-4424.sh`, Blood 0.0.26. **The fault is still there**, and
`BLOOD_CPU=no-simd128` avoids it.

| Build | Answer | Verdict |
|---|---|---|
| native | `out[0]=6 out[1]=2 out[31]=2` | right |
| browser, default | `out[0]=14558 out[1]=14558 out[31]=14558` | fault shown |
| browser, no-simd128 | `out[0]=6 out[1]=2 out[31]=2` | right |

The default browser file holds 21 lines with `v128` in its disassembly, the
`no-simd128` one none, so the check in `tools/build.sh` can tell them apart. The
script's fallback (the program exactly as reported, built for `wasm32-wasip1`)
was forced once in a throwaway copy and also printed 14558.

## The browser build

`build/web/game.wasm` is 3,371 bytes, needs no imports, and exports `probe`,
`game_root`, `memory`, `__wasm_call_ctors`, `blood_alloc`, `blood_free` and
`__blood_last_trap_ptr`. `node tools/parity.mjs`: 9 of 9 the same. With the rule
changed by one line (31 to 33) and rebuilt, it reported 6 of 9 different and
exited 1.

## Build times

`/usr/bin/time -p` on a throwaway copy of the project with an empty Blood cache
(`XDG_CACHE_HOME` pointed into a build folder), Homebrew clang 23.1.8. The build
is the whole of `tools/build.sh`, including the `v128` check.

| Run | `tools/build.sh`, real | `blood test` (5 tests when measured, 8 now), real |
|---|---|---|
| first, empty cache | 3.10 s | 1.03 s |
| repeat | 0.16 s | 0.00 s (5 from cache) |
| after a one-line change to the rule | 0.23 s | 0.31 s (3 red, as they should be) |

The two columns come from separate copies, each with its own empty cache.

## Same answers

Step 02, 28 December 2026. The crowd of `src/rules/crowd.blood`, four recordings
in `replays/`, **88 checkpoints**, each the same four ways: `blood test`
(unoptimised), `blood test --release`, the native program `tools/replay`, and
`build/web/game.wasm` under Node 26.14.0.

| Recording | Bodies | Ticks | Checkpoints | Result |
|---|---|---|---|---|
| `crowd-chase` | 300 | 1,800 | 7 | same four ways |
| `crowd-turns` | 300, 48 goals | 1,800 | 7 | same four ways |
| `crowd-dense` | 300, all on one spot | 1,500 | 6 | same four ways |
| `crowd-long` | 100 | 20,000 | 68 | same four ways |

With one checkpoint, or one order, of a copy of `crowd-chase` changed,
`node tools/parity.mjs` exits 1 and names the first tick that differs
(`tools/parity.test.mjs`).

The browser side here is Node, not Chrome.

## Crowd cost

`node tools/parity.mjs --timing`: one call of `crowd_tick` in the browser file
(SIMD off) under Node 26.14.0 on this Mac, 1,800 ticks for each size, the goal
moved every 300 ticks.

| Bodies | Median | Slowest |
|---|---|---|
| 100 | 0.047 ms | 0.341 ms |
| 300 | 0.169 ms | 0.377 ms |
| 600 | 0.405 ms | 0.607 ms |
| 1,200 | 0.959 ms | 1.313 ms |

300 bodies are well under the 2 ms mark. Bodies are pushed apart four times a
tick: with one pass a heap of 300 chasing one point stayed squeezed into itself
(closest pair 1 to 5 cm), with four the closest pair was about 30 cm (one seed;
`crowd_tests.blood` asks for at least 25 cm after 600 ticks, and only for its own
seed). A goal in a corner packs the crowd tighter than a central one.

On a busy machine (load about 10) the same timing gave medians of up to 0.29 ms
and a slowest tick of 0.81 ms for 300 bodies, and 1.46 ms and 4.96 ms for 1,200.

## Pull request 15

Read 28 December 2026, before any code of ours for the gaps.
anomalyco/blood-web pull request 15, "add descriptor-driven WebGPU bridge", by an
outside contributor: **open, not merged**, in conflict with its base branch, head
`b93ad67cc4b6ab832416916ba49a63f9c455246c`. Read: `pkg/web/webgpu.blood` and
`js/blood-webgpu.js`.

- **Reach.** It calls any WebGPU method by name, so depth, edge smoothing
  (multisampling) and high-range colour targets (`rgba16float`) would all be
  reachable. It is a second drawing API beside the kit's WebGL2 writer: shaders
  would be WGSL and `web.GpuBuf` would not be used.
- **Crowd data each picture.** Every argument of every call is JSON text, numeric
  arrays included (`{"$f32": [...]}`). The crowd's numbers would be written as
  decimal text in Blood and parsed with `JSON.parse` in the browser for each
  picture. Each call is awaited, and the canvas is set up asynchronously, so a
  picture cannot be read back in the task that asked for it. It reports no
  drawing speed.
- **Choice.** Not copied in: it is unreviewed code that may still change. Our own
  few orders (`src/web/gap.blood`, `web/gap.js`) fill the gaps.
- **Removal rule.** The gap code goes once the kit itself has depth, edge
  smoothing and high-range colour and the scene passes `tools/draw-check.mjs` and
  `tools/measure.mjs` on it.

## Drawing

Step 03, 28 December 2026, Blood 0.0.26, Chrome on this Mac. **Blood draws the
crowd**: blood-web's order writer (vendored, unchanged) plus our own few gap
orders, and no outside drawing package.

One picture holds: the ground, the ants (264 triangles each, one instanced call)
and the lamp in a 4-sample 16-bit float target with 24-bit depth, a resolve, six
small glow passes at half and quarter size and the final pass. Hatching is fixed
to the ground and to each body and is worked out in the scene shader; the final
pass adds the glow and turns paper amounts into greys.

The kit under 0.0.26 (its makers check 0.0.23): it compiles and works unchanged.
`blood lint` gives one advice line about it (`bool_param_flag` on
`create_texture_rgba`).

### Picture check

`node tools/draw-check.mjs`, headless Chrome, 1280 by 800, frozen pictures of
300 bodies:

| Check | Result |
|---|---|
| depth | passed: bodies drawn in reverse order differ in 0.0001% of pixels (limit 0.1%) |
| lamp | passed: ground by the lamp 224 grey, corners 9 |
| glow | passed: around 2,924 eye pixels 92.1 with glow, 75.5 without |
| movement | passed: 60 ticks later 13.9% of pixels differ |
| recordings | passed: 4 recordings, 88 checkpoints and 9 probe cases inside Chrome |
| errors | passed: no shader, WebGL or page error |

With depth testing switched off in a throwaway edit, the depth check failed
(5.96% of pixels differed), so it does test near and far.

### Sizes

| File in `build/web/` | Bytes |
|---|---|
| `game.wasm` | 322,345 |
| `blood-gpu.js` (the kit, unchanged) | 16,833 |
| `gap.js` (ours) | 4,948 |
| `main.js` (ours) | 3,379 |
| `index.html` | 764 |

Our own JavaScript in the page is 229 lines (`web/gap.js` 127, `web/main.js`
102). The wasm grew from a few kB with the drawing code and `std` maths; the
page needs no package and loads nothing from the network.

`math`, Blood's own vector and matrix package, is not used: it would need a
download that is not on the approved list. `src/web/view.blood` holds the few
functions needed; step 04 may look again.

## Pictures a second

`node tools/measure.mjs`, 28 December 2026, Apple M5 Max, on AC power, display
at 120 Hz, density 2, canvas 3,200 by 2,000 pixels (1600 by 1000 CSS; the
window itself showed 1600 by 977, as the screen is smaller than the canvas).
5 s of warm-up, 20 s counted. Graphics: `ANGLE (Apple, ANGLE Metal Renderer:
Apple M5 Max)`. Other programs were running (load average about 7).

Run A is a visible window at the display's rate. Run B is no window, no rate
limit, one tick of the rules in every picture and one pixel read back. Run A is
"not measured" only for a locked or sleeping display or a hidden window (Run B
alone must then reach 90); pictures that stop otherwise fail the run.

| Bodies | Run A a second | Run A 99th gap ms | Run A gaps over 20 ms | Run B a second | Run B 99th gap ms | Blood ms (A / B) | Browser side ms |
|---|---|---|---|---|---|---|---|
| 100 | 120.0 | 10.3 | 0 | 219.3 | 8.2 | 0.2 / 0.2 | 0.1 |
| 300 | 120.0 | 10.3 | 0 | 170.3 | 9.5 | 0.3 / 0.5 | 0.1 |
| 600 | 120.0 | 10.4 | 0 | 174.8 | 9.3 | 0.6 / 1.0 | 0.1 |
| 1,200 | 120.0 | 10.3 | 0 | 132.2 | 12.9 | 1.8 / 2.2 | 0.1 |

Times are medians; Chrome rounds its clock to 0.1 ms. "Browser side" is the time
to hand the orders over, not the time the graphics chip works.

**300 bodies pass** (at least 59.5 a second with a 99th gap of at most 20 ms in
Run A, at least 60 in Run B), as do 1,200. Nothing had to be made smaller, and
three.js is not needed for this.

A second run of 300 bodies the same evening, on the final code: Run A 120.0 a
second (99th gap 10.2 ms, none over 20 ms), Run B 380.8 a second (99th gap
4.1 ms). Run B moves a lot with what else the Mac is doing, so read it as room
to spare, not as a fixed figure.
