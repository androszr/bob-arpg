# Vendored from blood-web

- Source: `anomalyco/blood-web` on GitHub.
- Commit: `3f1b2592314d5529a44578bd515bc5dcc8f164f1`, copied 28 December 2026.
- Licence: MIT, in `LICENSE`, unchanged. blood-web marks itself experimental.
- Why: it is Blood's own web kit. It writes WebGL2 orders from Blood, so the
  game needs no outside drawing package.

## What is used

| File | Use |
|---|---|
| `pkg/web/package.blood`, `pkg/web/gpu.blood` | `web.GpuBuf`, the order writer (workspace member) |
| `js/blood-gpu.js` | `applyGpu`, copied into `build/web/` by `tools/build.sh` |
| `LICENSE` | travels with the three above |

No file is changed. Blood 0.0.26 accepts the kit as it is (its makers check it
with 0.0.23). `SHA256SUMS` holds the fingerprints and `tools/lint.sh` checks
them.

## What it lacks, and our own code for it

No depth, no edge smoothing, no high-range colour targets. `src/web/gap.blood`
and `web/gap.js` add those. Drop them once the kit has all three and the scene
passes `tools/draw-check.mjs` and `tools/measure.mjs` on it (see `docs/proof.md`,
"Pull request 15").

## Moving to a newer commit

1. Fetch the same four files at the new commit into an empty folder and read the
   difference.
2. Copy them over these, unchanged, and rewrite `SHA256SUMS`
   (`shasum -a 256 LICENSE pkg/web/package.blood pkg/web/gpu.blood js/blood-gpu.js`).
3. Write the new commit above and run every gate, `tools/draw-check.mjs` and
   `tools/measure.mjs`.
