# Blood versions

One entry per look for a newer Blood, newest first. A look takes only an official
release of `anomalyco/blood` that was at least 48 hours old at the look. The
permission to install newer versions ends on 2 January 2027
(the goal's `approvals.md`).

`node tools/blood-look.mjs` makes the look: the newest release, the newest old
enough, what is new since ours and the state of the faults. It downloads nothing
and exits 2 when it could not look. `--at <UTC time>` sets the time of the look.
What the game uses of Blood is in [`blood-use.md`](blood-use.md).

The command for every look, with `LOOK` replaced by the time of the look in UTC:

```
gh api 'repos/anomalyco/blood/releases?per_page=100' --jq '[.[]|select((.draft or .prerelease)|not)|select((.published_at|fromdateiso8601) <= (("LOOK"|fromdateiso8601)-172800))|.tag_name]|sort_by(ltrimstr("v")|split(".")|map(tonumber))|last'
```

## Look of 2026-12-29T23:08:36Z: nothing newer than 0.0.26

- **By `node tools/blood-look.mjs`** (22:59Z): `v0.0.26` is the newest release,
  and the one pinned; it was 27 hours old and becomes 48 hours old at
  `2026-12-30T19:13:20Z`. blood-web has 4 commits after the one we copied.
- **By the command above:** `v0.0.25`, which is older than ours.
- **Result:** nothing can be taken, nothing downloaded to install or installed,
  and the pin is unchanged. 0.0.26 passes the four gates.

## Look of 2026-12-29 (afternoon): nothing newer than 0.0.26

- **By `node tools/blood-look.mjs`:** `v0.0.26` is the newest release, and the
  one pinned. blood-web has 1 commit after the one we copied.
- **The first look at what 0.0.26 offers** is in [`blood-use.md`](blood-use.md).
- **Result:** nothing downloaded or installed, and the pin is unchanged.

## Look of 2026-12-29T09:58:16Z: none newer, stayed on 0.0.26

- **Newest release old enough:** `v0.0.25`, published 2026-12-27T06:47:00Z,
  51 hours old at the look.
- **Pinned:** 0.0.26, published 2026-12-28T19:13:20Z, under 15 hours old at the
  look. The person approved it by name, so the 48 hours do not apply to it.
- **Fingerprint** of `blood-0.0.25-macos-arm64.tar.gz`, as GitHub's release data
  gives it:
  `sha256:d480f13c805a11a829297fd5dcc9cb0cef71fbcbbacae87725dd3edaabdbe566`.
- **Download checks:** neither was run, because nothing was downloaded. That
  means no `shasum -a 256` against the fingerprint and `SHA256SUMS.txt`, and no
  `gh release verify-asset`. The line above is what GitHub states, not a check of
  a file.
- **Before and after answers:** none taken, because the version did not change.
- **Result:** nothing downloaded or installed, and the pin is unchanged. `v0.0.25`
  is older than 0.0.26.
