# Everything from outside

Every package and program this project uses that it did not write, and why Blood
cannot do its job. `tools/skeleton.test.mjs` reads the table below: every folder in
`vendor/`, every package named in a `package.blood` and every program the scripts
in `tools/` run needs a row, and every row needs a reason. A new outside package
also needs the person's approval first.

Versions were read from this Mac on 29 December 2026. What the online build uses
is pinned in `.github/workflows/deploy.yml`, by commit or exact version.

## Packages and programs

| Name | Version or commit | Used for (build, run or check) | Licence | Why Blood cannot do it | We can drop it when |
|---|---|---|---|---|---|
| Blood (`blood`) | 0.0.26, pinned in `workspace.blood` | build, run, check | MIT | it is Blood | never; a new version is its own card |
| blood-web (package `web`, `vendor/blood-web/`) | commit `3f1b2592314d5529a44578bd515bc5dcc8f164f1` | build, run | MIT | Blood's standard library has no browser drawing; this is Blood's own web kit, not in the toolchain | Blood ships WebGL2 drawing in its toolchain |
| llvm (`clang`, `llvm-objdump`) | 23.1.8, Homebrew | build, check | Apache-2.0 with LLVM exception | Blood needs a clang that makes browser code, which Apple's does not; the build also reads its own file back | Blood ships its own WebAssembly back end |
| lld (`wasm-ld`) | 23.1.8, Homebrew | build | Apache-2.0 with LLVM exception | Blood does not link browser files itself | Blood ships a linker |
| z3 | 5.5.0, Homebrew | build (llvm loads it) | MIT | not ours to replace: Homebrew's llvm requires it | llvm no longer needs it |
| zstd | 1.6.0, Homebrew | build (llvm loads its library) | BSD-3-Clause or GPL-2.0 | not ours to replace: Homebrew's llvm requires it | llvm no longer needs it |
| xz | 5.8.5, Homebrew | build (loaded by the `zstd` program, which comes with llvm's zstd; llvm's own library does not load it) | 0BSD and GPL-2.0-or-later | not ours to replace: Homebrew's zstd requires it | zstd or llvm no longer needs it |
| lz4 | 1.11.1, Homebrew | build (loaded by the `zstd` program, which comes with llvm's zstd; llvm's own library does not load it) | BSD-2-Clause (library), GPL-2.0 (program) | not ours to replace: Homebrew's zstd requires it | zstd or llvm no longer needs it |
| Node (`node`) | 26.14.0, Homebrew | build, check, serving on this Mac | MIT | Blood cannot run its own browser file or drive Chrome; the checks must run outside the code they check | Blood can run WebAssembly and drive a browser |
| Google Chrome | 159.0.8154.113 | run, check | Google's terms (not open source) | the game is played in a browser, and Blood is not one | the game becomes a Mac app |
| `python3` | 3.15.3, Homebrew | check (the project's own scripts in `.claude/skills/`) | Python-2.0 | those scripts come with the project's tooling and are not ours to rewrite | the tooling stops using Python |
| `ffmpeg` | 9.1, Homebrew | by hand: the moving picture of the readme (`tools/frame-boxes.mjs`); no build, gate or check needs it | GPL-3.0-or-later (this Homebrew build, as `ffmpeg -L` states it) | Blood has no picture encoder | that moving picture goes |
| `git` | 2.56.1, Homebrew | check (which files the project holds) | GPL-2.0 | Blood does not keep the project's history | never |
| `gh` | 2.108.0, Homebrew | install, check (checking Blood's release; `tools/blood-look.mjs`) | MIT | it checks the release's signature before any Blood runs, and reads Blood's release list and issues with the person's sign-in | the release can be checked and read without it |
| macOS command tools (`sh`, `bash`, `cp`, `rm`, `mkdir`, `mktemp`, `cat`, `sed`, `awk`, `grep`, `tr`, `wc`, `shasum`, `uname`, `dirname`, `basename`, `env`, `chmod`, `sips`) | macOS 27.2.1 | build, check, install | Apple's macOS licence | the scripts that run Blood need a shell and file tools before and around Blood, and `sips` makes the small picture of the front page, which Blood has no library for | a Blood program replaces the scripts |
| macOS measuring tools (`sysctl`, `pmset`, `ioreg`, `system_profiler`, `caffeinate`, `ps`, `lsappinfo`) | macOS 27.2.1 | check (`tools/measure.mjs`, `tools/smooth.mjs`, `tools/check-background.mjs`) | Apple's macOS licence | they read the screen and power state of this Mac and whether the checks' Chrome stays in the background, for which Blood has no library | the measurement no longer needs them |
| Homebrew | 7.0.23 | install (of llvm, lld, z3) | BSD-2-Clause | Blood installs no system programs | llvm and lld are no longer needed |
| GitHub's machines (`macos-26`, `ubuntu-24.04`) | GitHub's images, pinned by name in `.github/workflows/deploy.yml` | build, check and publish online | GitHub's terms | Blood hosts no build machine | the game is no longer published |
| `actions/checkout` | v7.0.1, commit `3d3c42e5aac5ba805825da76410c181273ba90b1` | check online | MIT | Blood cannot fetch the project onto GitHub's machine | the game is no longer published |
| `actions/setup-node` | v7.2.0, commit `8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce` | check and publish online | MIT | Blood cannot put Node on a machine | the checks no longer need Node |
| `actions/upload-artifact` | v7.0.2, commit `cf430e030ddbb5b0abf93d22962f4752f3646cd9` | publish | MIT | Blood cannot hand files from one GitHub job to the next | one job can build and publish safely |
| `actions/download-artifact` | v8.0.2, commit `9000827ccba6bdab643e8b6fd33ac0654aef8333` | publish | MIT | Blood cannot hand files from one GitHub job to the next | one job can build and publish safely |
| `vercel/authenticate-cli-action` | v1.0.0, commit `1d60c0e74a487523ecfe0345df7d8045e187d70a` | publish (swaps GitHub's pass for a ten-minute one) | MIT | Blood knows nothing of Vercel's sign-in | the game moves to another host |
| `vercel` program, installed with `npm` | 69.10.0 (`npm` comes with Node) | publish | Apache-2.0 | Blood cannot upload to a host | the game moves to another host |
| Vercel's hosting | a service, no version | run (serves the public copy) | Vercel's terms | Blood serves nothing on the public web | the game moves to another host |

## Our own JavaScript

None of these is a package. A browser starts a WebAssembly file and reaches
graphics, storage and the screen only through JavaScript, and Blood 0.0.26 makes
no such code for our functions.

| File | Why the browser needs it |
|---|---|
| `web/main.js` | starts `game.wasm` and hands each frame to the graphics |
| `web/gap.js` | carries out the drawing orders blood-web lacks, and splits a frame into its parts |
| `web/facts.js` | turns a reported fact into a counted event |
| `web/sound.js` | hands the samples Blood made to Chrome's sound output |
| `web/words.js` | shows the words Blood sends over the picture; which words, and when, is Blood's choice |
| `web/analytics.js` | the counter, kept in the browser's storage |
| `web/counts.js` | fills the totals page |
| `web/touch.js` | hears the fingers: the stick and the buttons, turned into inputs; nothing about the game |
| `web/settings.js` | keeps the one setting, whether the first-run words were seen, in the browser's storage |

`web/index.html`, `web/counts.html` and their style sheets are the two pages.
`tools/*.mjs` are checks that run under Node and import only Node's own modules.
