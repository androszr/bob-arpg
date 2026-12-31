# Publishing the game

The game is online at the address behind the "Play online" badge of
[`README.md`](../README.md). Each push to `main` of `androszr/bob-arpg` runs
`.github/workflows/deploy.yml`, which builds and checks that version and
publishes the one that passed. No key or password is stored anywhere.

**Every push needs the person's word.** One more push is agreed, the first
update below, and there is no standing permission for later ones. No
autopilot and no card agent ever pushes, publishes or runs a deploy: it is a
Lead's separate step.

## Set-up

Done on 29 December 2026 by Lead Agents: the project `bob-arpg` exists, the game
was first uploaded by hand, the policy `bob-arpg-github-deploy` and both
variables are set, and the address is in `README.md`. The commands are kept here
for the record. A `<...>` is a value that is not written in this repository.

1. **The Vercel project** (a Lead): `vercel project add bob-arpg --scope <team>`,
   and a first deployment by hand if wanted. `vercel link` can write a
   `.env.local` with a short-lived token: never commit or upload it.
2. **The policy** (a Lead), which lets only `deploy.yml`, on a push to `main` of
   this repository, deploy this one project. The policy of 29 December was made
   without the `workflow_ref` claim; see
   [Tying the permission to the one workflow file](#tying-the-permission-to-the-one-workflow-file):

   ```bash
   vercel oidc-policies create --name bob-arpg-github-deploy --issuer https://token.actions.githubusercontent.com --claim aud=https://github.com/androszr --claim repository=androszr/bob-arpg --claim ref=refs/heads/main --claim event_name=push --claim workflow_ref=androszr/bob-arpg/.github/workflows/deploy.yml@refs/heads/main --command deploy --project bob-arpg
   vercel oidc-policies inspect <policy id>
   ```

3. **The two IDs** (a Lead), from `.vercel/project.json` or the dashboard. They
   are variables, not secrets:

   ```bash
   gh variable set VERCEL_ORG_ID --repo androszr/bob-arpg --body <team id>
   gh variable set VERCEL_PROJECT_ID --repo androszr/bob-arpg --body <project id>
   ```

4. **The address** (a Lead) into `README.md`, behind the "Play online" badge.

## Tying the permission to the one workflow file

**Not switched on yet.** The live policy still holds the first four claims, so
any workflow file on `main` could ask to deploy.

**Who and when:** a Lead or the person, signed in to Vercel, before an agreed
push. Never a card agent.

The command changes the policy in place. `--claim` replaces all the claims, so
all five are passed. Never create a second policy.

The `<policy id>` is the one of `bob-arpg-github-deploy` in this list (add
`--scope <team>` if the team is not the default):

```bash
vercel oidc-policies list
```

```bash
vercel oidc-policies update <policy id> --claim aud=https://github.com/androszr --claim repository=androszr/bob-arpg --claim ref=refs/heads/main --claim event_name=push --claim workflow_ref=androszr/bob-arpg/.github/workflows/deploy.yml@refs/heads/main
```

**The check:**

```bash
vercel oidc-policies inspect <policy id>
```

It shows the five claims, the command `deploy` and the one project. Once it does,
the Lead replaces the status paragraph at the top of this section with the day of
the change, and after the next good run adds that it published. The proof is
the next agreed push: `publish` is green and says "Published". Vercel's pages do
not name the `workflow_ref` claim, so until that run it is unproven.

**The way back:** run the same update command without its `workflow_ref` claim,
keeping the other four, then use "Re-run all jobs" on that run, on the person's
word. Then set the status at the top of this section back to not switched on.

**What remains:** whoever may write to `main` can still edit `deploy.yml`
itself. This narrows the permission to one reviewed file and does not replace
guarding `main`.

## The first update

A fixed order, all of it a Lead's work on the person's word. The public page
shows things the game online does not have yet, and GitHub shows the page at
once while the game follows only after its checks. So for this one update the
game goes up first, by hand.

1. **History:** the person cleans the public history of `bob-arpg`. The new
   public `main` is then the parent of the push.
2. **One version:** this work and the public page are merged, and one version of
   local `main` is named. It stays the one for all the rest, whatever is merged
   later.
3. **Smoothness:** on that version, on a quiet Mac, at an hour the person picks,
   `node tools/check-dungeon.mjs smooth --take-the-screen` (the run without that
   word is hidden and does not count here). A failure stops everything: nothing
   goes online, and the numbers are reported. Any other measurement that
   [`context.md`](context.md) still owes before publishing comes here too.
4. **Upload and `live`:** build that version from an empty `build/web/`, run
   `node tools/public.mjs`, and send `build/public/` to the existing project
   `bob-arpg` by hand, from a folder linked to the project that is outside any
   git repository, so that the upload carries no commit author details. In it,
   remove `.vercel/output` first (else the copy lands inside the old one), copy
   `build/public` to `.vercel/output` and run
   `vercel deploy --prebuilt --prod`. Then
   `node tools/public.mjs live` must pass, and the game is opened once, signed
   out.
5. **Push:** only then the one public commit, from that version, and one plain
   push, as below. The workflow publishes the same version again; if the set-up
   is off it says "Not published" and the upload of step 4 stands.

A later version may be pushed instead only when nothing but `docs/` and
`README.md` changed since the checked one, so that the smoothness figures can be
written down first. If the push came before the set-up, use "Re-run all jobs" on
the last run.

## The agreed way to push

Local `main` is never pushed as it is: its commits can carry a private mail
address. One update is **one new commit**: local `main`'s files, the current
public `main` as its only parent, GitHub's hidden address
(`<number>+androszr@users.noreply.github.com`) as author and committer, and no
mail address in the message.

```bash
node tools/public-commit.mjs <repository address> <version>
```

It fetches the public `main`, builds that commit, checks it and prints its id.
It sends nothing. It refuses when the parent is not the current public `main`,
the author or committer is not a hidden address, the message holds a mail
address, the version is not on local `main`, the files differ from it, or a new
or changed file holds a mail address, a key or a home folder path. It names the
file and line, never the text. It takes author and committer from git's usual
settings (`GIT_AUTHOR_EMAIL` and `GIT_COMMITTER_EMAIL` override them).

Before each push the Lead also checks for keys, mail addresses, private paths,
work material and anything about other people. Any finding means no push, and a
report of what and where. Then one plain push of that id to `main`: never
forced, no tags. Local `main`, its history and what is already public stay as
they are.

## What a good run looks like

- `check` is green: the four gates, the public copy, the upload of the copy.
- `publish` is green and its summary says "Published" with the version. Without
  the two variables it is also green and says "Not published: Vercel is not set
  up", and `live` is skipped.
- `live` is green: every public file is the checked one, `game.wasm` arrives as
  `application/wasm` and the three headers are there.

GitHub builds with no Blood test cache, so the test step gives each Blood test
300 seconds (`BLOOD_TEST_TIMEOUT_MS`) instead of the usual 30.

A failed check publishes nothing. If a newer version arrived meanwhile,
`publish` leaves this one out and says so. The authenticate step fails with "Not
authorized" when the policy is missing or wrong, also when its `workflow_ref`
does not match, and the game online stays as it is. It fails with "Multiple OIDC
policies matched" when there are two.

If Vercel ever stops offering such policies, the fallback is a `VERCEL_TOKEN`
secret for this one project with an end date, renewed by hand.

## Switching it off

First the quiet way. Runs stay green and say "Not published":

```bash
gh variable delete VERCEL_ORG_ID -R androszr/bob-arpg
gh variable delete VERCEL_PROJECT_ID -R androszr/bob-arpg
```

Then, to take the permission away for good:

```bash
vercel oidc-policies delete <policy id>
```

The game that is online stays online until the project is removed in Vercel.

## Going back to an older version

- Undo the change on `main` and push in the agreed way; or
- use Vercel's Instant Rollback. After it, new versions do not go live until one
  is promoted by hand.

## Good to know

- Before `deploy.yml` is renamed or moved, the policy's `workflow_ref` changes
  first, or nothing is published.
- The pinned actions, the `vercel` program and Node stay where they are until
  someone moves them.
- Vercel, like any host, sees who asks for the page. The game itself sends
  nothing.
- The public copy leaves out the totals page (`counts.*`); its counts are the
  player's own browser's.

## Why it is done this way

How the run signs in:

| Way | Key stored | What goes live | Set-up | Verdict |
|---|---|---|---|---|
| Vercel's own GitHub link | none | a second build by Vercel, not the checked files; its machine has no clang or lld; it would also build previews for proposed changes | a browser install and dashboard settings | turned down |
| A `VERCEL_TOKEN` secret, one project, end date | yes, to be renewed | the checked files | make a token, store it, renew it | fallback only |
| A Vercel OIDC policy | none; two plain IDs as repository variables | the checked files | a few terminal commands, once | chosen |

Which machine builds:

| Machine | What it needs | Verdict |
|---|---|---|
| `macos-26`, Apple silicon | nothing changes: the scripts and all four gates run as they are, and both download checks stay; free for a public repository | chosen |
| `ubuntu-24.04` | a second fingerprint, changes to two scripts, another source of clang and lld, and a proof that cannot be made on this Mac | turned down |
| files built on this Mac | a person at this Mac for every version | not needed |
