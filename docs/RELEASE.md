# Releasing

Tagging is the whole process. Everything else on this page is either bumping a
number beforehand or checking the result afterwards.

## 1. Bump the version

Three files, and they must agree — `tauri-action` names the artifacts from
`tauri.conf.json`, while the Homebrew cask and Scoop manifest are matched to the
tag:

| File                        | Field                       |
| --------------------------- | --------------------------- |
| `package.json`              | `"version"`                 |
| `src-tauri/tauri.conf.json` | `"version"`                 |
| `src-tauri/Cargo.toml`      | `version` under `[package]` |

Then `bun install` and `(cd src-tauri && cargo build)` so both lockfiles pick up
the new number, and run `bun run check:all` — every check
[CONTRIBUTING.md](../CONTRIBUTING.md) lists, so the count here cannot go stale
again.

## 2. Tag and push

```bash
git tag v0.2.0
git push origin v0.2.0
```

The tag is what triggers `.github/workflows/release.yml`. It builds four
bundles — Apple silicon, Intel Mac, Windows, Linux — and **publishes** them.

Publishing rather than drafting is what carries the release the rest of the
way: `update-packages.yml` triggers on `release: published`, so a draft leaves
the Homebrew cask and the Scoop manifest on the previous version until someone
clicks Publish. That click is the step that gets forgotten, and the symptom is
a successful build that nobody can install.

The same workflow runs on every pull request as a rehearsal: it builds the same
four bundles, creates no release, and attaches them to the run instead. So a
bundle that cannot build is a failed pull request rather than a tag that has to
be deleted and re-pushed.

If a release run fails halfway, re-run it from the Actions tab rather than
re-cutting the tag — run it on the tag, tick **Cut a draft release** and give
it the tag:

```bash
gh workflow run release.yml --ref v0.2.1 -f release=true -f tag=v0.2.1
```

It refuses a `tag` that is not an existing `v*` tag of this repository, and a
run dispatched on anything but that tag, since the run builds what it names
with the update key and only a tag may reach the key.

### The update key

Installed copies update themselves from the release, and accept only a
package signed with the minisign key whose public half is
`plugins.updater.pubkey` in `src-tauri/tauri.conf.json`. Its private half is
the `TAURI_SIGNING_PRIVATE_KEY` secret of the `release` environment (with
`TAURI_SIGNING_PRIVATE_KEY_PASSWORD` if it has one), and the owner keeps a
copy outside GitHub. GitHub lets only a `v*` tag deploy to that environment,
so a workflow edited on a branch or a pull request cannot read the key; the
workflow attaches it only to a tag or a release run, and on those `release.yml` merges
`src-tauri/tauri.updater.conf.json`, which turns the update packages on, and
`tauri-action` uploads them with `latest.json`. A tag or a release run without
it stops before building: a release with no update packages is one no
installed copy can move to.

**Losing the key strands every installed copy**: a new key means a new public
key compiled into a new build, which the old builds have never seen, so their
users have to reinstall by hand once. Keep the backup.

## 3. Check what went out

The release is already public, so this is a check rather than a gate — and
still worth doing, because nothing in CI runs the app:

- All four platforms' assets present. A failed matrix leg leaves a gap rather
  than failing the release.
- `latest.json` is among them, and names every platform. It is what installed
  copies read, so a release without it is invisible to them. Each platform's
  job adds its own entry by reading the file, adding to it and uploading it
  again, so two jobs finishing together can drop one. A release run's
  `updates` job fails when one is missing; re-running that platform's job puts it back.
- The filenames carry the version you meant.
- The release notes read the way you want; the workflow supplies a default.

Download one asset and open it. A bundle that builds and then crashes on
launch passes every check this repository has, and the manual `workflow_dispatch`
path drafts rather than publishes for exactly that case — use it to re-cut a
release you want to look at before anyone else can.

## 4. Update the tap and the bucket

Users on Homebrew and Scoop get nothing until the manifests move.

**By hand** — for each repository, set the version and paste the checksum from
the Release page:

```bash
# checksums for the assets you just published
gh release download v0.2.0 --pattern '*.dmg' --pattern '*-setup.exe' --dir /tmp/rel
shasum -a 256 /tmp/rel/*
```

- `ronny1020/homebrew-tap` → `Casks/muster.rb`: `version`, `sha256 arm:`,
  `sha256 intel:`, and `auto_updates true` above `app "Muster.app"` if the
  cask lacks it — without it a plain `brew upgrade` replaces an app that
  updated itself
- `ronny1020/scoop-bucket` → `bucket/muster.json`: `version`, the `64bit.hash`,
  and the version inside `64bit.url`

Templates for both live in [`dist-packaging/`](../dist-packaging), and are the
right thing to copy when first creating those repositories.

**Automatically** — `.github/workflows/update-packages.yml` does exactly the
above, given two things:

- **It has to be started.** Its `release: published` trigger fires only for a
  release a person published. A tag's release is published by `release.yml`
  using the automatic `GITHUB_TOKEN`, and GitHub does not start workflows from
  events that token raises — so since publishing moved into the tag workflow,
  no tag has ever started this one. Run it by hand, with the command below.
- **It needs `PACKAGES_PAT`**: a fine-grained token with Contents read and
  write on `ronny1020/homebrew-tap` and `ronny1020/scoop-bucket` only. The
  automatic `GITHUB_TOKEN` cannot stand in — it is scoped to this repository,
  and a tap has to live in its own. It is set; renew it before it expires.

The second is the one that hides. Without the secret the run stops at its gate,
stays **green**, and writes the checksums and the manual edits into the run
summary — so a release looks finished from the Actions tab while every user's
`brew upgrade` reports nothing to do. Check the manifests themselves, never the
run's colour.

Green because the release itself succeeded: only the manifests are behind. A
red X there used to say `Input required and not supplied: token`, which names
neither the secret nor the repository.

Every release therefore needs this started by hand, and a release whose event
has already passed needs it too. A re-run for a version the manifests already
carry commits nothing and succeeds:

```bash
gh workflow run update-packages.yml -f version=v0.2.1
gh run watch "$(gh run list --workflow=update-packages.yml --limit 1 --json databaseId --jq '.[0].databaseId')"
```

## Signing, later

Nothing is code-signed today, which is a deliberate cost decision, not an
oversight. (The update packages are signed, but with the app's own update key
above, which no operating system checks.)
Two upgrade paths when there are users to justify them:

- **Windows** — apply to the [SignPath Foundation](https://signpath.org/), which
  signs open-source projects for free. Once accepted, their action signs the
  NSIS installer and SmartScreen stops warning.
- **macOS** — an Apple Developer Program membership (currently $99/year) buys a
  Developer ID certificate and notarization. Add `APPLE_CERTIFICATE`,
  `APPLE_CERTIFICATE_PASSWORD`, `APPLE_SIGNING_IDENTITY`, `APPLE_ID`,
  `APPLE_PASSWORD` and `APPLE_TEAM_ID` as repository secrets, and replace
  `signingIdentity: "-"` in `tauri.conf.json` with the real identity.

Both are drop-in: the release workflow does not change shape, and the README's
"Why the warnings" section is what gets deleted.
