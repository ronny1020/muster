# Contributing

Thanks for looking. This is a small codebase and a small surface — most changes
touch one or two files.

The conventions this repo expects, and the invariants that break quietly if you
miss them, live in [AGENTS.md](AGENTS.md), with the invariants for the
terminal, the Rust backend and the review panel in an `AGENTS.md` beside that
code. Claude Code reads them directly (v2.1.277 or later), as Codex does, so
there is no `CLAUDE.md`. Read the root one before your first change;
it applies to people and coding agents alike. This file is the practical part:
how to run it, how to check it, and where things are.

## Stack

Tauri 2 (Rust) for the window and the process work, React 19 + Tailwind 4 for
the interface, xterm.js for the terminals. The review panel adds Shiki for
syntax highlighting, markdown-it for rendering documents and mermaid for the
diagrams in them — all three loaded on demand, which is why `build.ts` sets
`splitting: true`. Bun bundles, serves and tests the frontend — there is no
Vite, and no bundler config beyond `build.ts`.

## Setup

```bash
curl -fsSL https://bun.com/install | bash -s "bun-v$(cat .bun-version)"
export PATH="${BUN_INSTALL:-$HOME/.bun}/bin:$PATH"  # the installer cannot change this shell's
bun --version  # must print what .bun-version says
bun install
```

On Windows, in PowerShell, where the installer updates the session's `PATH`:

```powershell
& ([scriptblock]::Create((irm https://bun.com/install.ps1))) -Version (Get-Content .bun-version)
bun --version
bun install
```

You need [Bun](https://bun.sh) and a [Rust toolchain](https://rustup.rs).
`.bun-version` is what CI installs: one exact release, which carries `bun fmt`
and `bun lint`. `test/typescript.test.ts` fails under any other Bun, so the
first line installs that exact release. The installer leaves your shell's
startup files alone when some other Bun is already on `PATH`, so if
`bun --version` prints another version in a new terminal, that Bun came from
another installer — a package or version manager — and is moved to the pinned
version there instead. `engines.bun` requires at least the pinned version; Bun
does not enforce the field, so it records the version rather than gating it. To
move to a newer Bun, see [Upgrading Bun](#upgrading-bun). Peer dependencies are
not installed (`bunfig.toml`), so a package whose peer you need has to be added
to `package.json` yourself. Node is not needed: `bunfig.toml`'s
`[run] bun = true` runs every script on Bun, the Tauri CLI and husky included,
though their files ask for `node`.

On Debian or Ubuntu also install `libwebkit2gtk-4.1-dev`, `build-essential`,
`libssl-dev`, `libappindicator3-dev`, `librsvg2-dev` and `patchelf`. CI installs
a subset of these (see `.github/workflows/ci.yml`); a local build wants them all.

In VS Code, install the workspace's recommended extensions. Its settings turn
on the TypeScript 7 extension, whose bundled TypeScript is close to — but not
pinned to — the one `bun run check` runs (`bun -p process.versions.typescript`).

### Upgrading Bun

Bun is pinned to one exact release. To move it, in one change:

1. `.bun-version`, and in `package.json` `engines.bun` and `@types/bun`: the
   new version.
2. Install it as [Setup](#setup) does, then `bun install`, keeping `bun.lock`
   if it changed.
3. Run `bun run check:all`. If the release moved TypeScript,
   `test/typescript.test.ts` fails: update `PINNED_TYPESCRIPT`, and fix what
   the new checker and lint report.

## Running

```bash
bun run dev            # tauri dev as muster-dev; Bun serves the frontend on :1420
bun run dev:installed  # the same, sharing the installed app's tabs and journal
bun run build          # typecheck, bundle, then produce this platform's installers
```

`dev` overrides the bundle identifier, which is what Tauri derives the app data
directory from — so `muster-dev` keeps its own `state.json` and its own recorded
sessions, and a development run cannot disturb the tabs or the journal of an
installed Muster. That is the default because the app under test spawns real
agents in real directories. `dev:installed` is the escape hatch for the rare
case where you need to reproduce something against the installed app's own
state; it writes to it, so treat it as you would editing that state by hand.

Frontend edits hot-reload. Rust edits trigger a rebuild and restart the window,
which drops every running session — expect that when working in `src-tauri/`.

`bun run serve` runs the frontend alone in a browser. Useful for laying out a
component, but every `invoke` fails there: nothing outside the Tauri window has
a backend.

```bash
bun run dev:mcp  # tauri dev --features mcp, as muster-dev
```

`dev:mcp` adds `tauri-plugin-mcp`, which listens on `/tmp/muster-mcp.sock` and
lets an MCP client read the window's DOM and run JavaScript in it. That is the
only way to inspect a Tauri webview, which has no remote debugging port — it is
how the terminal's scroll extent and the overview ruler's contents were
measured against a live agent session. The feature is optional and default-off,
and SECURITY.md's debugging-socket section says what keeps it out of a
release and what is knowingly weak about it. Plain `bun run dev` does not build
it.

## Checks

A `husky` pre-commit hook runs these for you: `bun fmt --staged` formats the
staged files, then the typecheck, the lint and the tests run. `bun run
check:rust` runs only when Rust changed, and it checks Rust's formatting rather
than fixing it, so run `cargo fmt` first. That script runs the four cargo
commands CI's backend job runs, so a command added to one belongs in the other. Run them by
hand before opening a pull request too — `.github/workflows/ci.yml` runs the same set, and
clippy is `-D warnings` there.

A pull request also gets a **release rehearsal**: `release.yml` builds all four
installers without creating a release, and attaches them to the run so you can
download and try one. It is skipped for prose-only changes. A bundle that fails
to build is otherwise found only after a tag is pushed, and a tag then has to be
deleted and re-cut — which is how the Linux leg of v0.2.1 was discovered broken.

`bun run check:all` is all seven, and `bun run check:rust` the four Rust ones.
Spelled out, because knowing which one failed is the point:

```bash
bun run check                     # bun --check, Bun's built-in TypeScript checker
bun run lint                      # bun lint, type-aware, JS/TS formatting included; any warning fails it — `bun run lint:fix` applies its fixes
(cd src-tauri && cargo fmt --check) # rustfmt; `cargo fmt` fixes it
cd src-tauri && cargo check --all-targets  # rustc alone: a compile error reads
                                  # better here than through clippy or a test
                                  # binary that never built
bun test                          # settings, deck, persist, flags, git chips,
                                  # branches, agents, recents, shortcuts, paths,
                                  # notify, editors, themes, clipboard,
                                  # termlinks, termcells, agent OSC events,
                                  # message rows, diff parsing, changed
                                  # files, highlighting, the file tree, file
                                  # icons, markdown rendering, font metrics,
                                  # panel widths, the code style, image paths,
                                  # byte sizes, the agent combobox, keyed
                                  # async state — plus `test/typescript`, which
                                  # pins the checker's TypeScript, and
                                  # `test/layers`, which enforces the import
                                  # direction
cd src-tauri && cargo test --lib  # git parsing, shell quoting, cwd reading, WSL
                                  # paths, image MIME, session lookup,
                                  # directory creation,
                                  # editor argv, diff and numstat parsing, drop
                                  # text and what it refuses, literal pathspecs,
                                  # symlink refusal, verbatim patches, ignored
                                  # entries, the two window configs agreeing,
                                  # and the pty killer
cd src-tauri && cargo clippy --all-targets -- -D warnings
```

Every command line the backend builds — POSIX, PowerShell and WSL alike — is
assembled by code that compiles on all three hosts, so `cargo test` covers the
Windows and WSL launch paths from a Mac. Keep it that way: put the `cfg` gate on
the _choice_ between them and on process inspection, never on the string
building.

## Where things are

| Piece                                                                  | Where                                                                |
| ---------------------------------------------------------------------- | -------------------------------------------------------------------- |
| PTY sessions, one per tab                                              | `src-tauri/src/pty.rs`                                               |
| An agent's own transcript, read for the rail                           | `src-tauri/src/transcript.rs`                                        |
| Shells, WSL, hand-back and process inspection                          | `src-tauri/src/platform.rs`                                          |
| Path, git status, log, branches and checkout                           | `src-tauri/src/workspace.rs`                                         |
| Commit, pull, push, cancel, and how git writes run                     | `src-tauri/src/sync.rs`                                              |
| Linked worktrees: layout, nested trees, held branches                  | `src-tauri/src/worktree.rs`                                          |
| A branch's pull request, asked of the user's `gh`                      | `src-tauri/src/pull_request.rs`                                      |
| The same, asked of GitHub's public API when `gh` cannot answer         | `src-tauri/src/github_api.rs`                                        |
| Checking for, installing and restarting into an update                 | `src-tauri/src/update.rs`, `src/features/update`                     |
| Commands exposed to the frontend                                       | `src-tauri/src/lib.rs`                                               |
| Typed wrappers over those commands                                     | `src/shared/ipc.ts`                                                  |
| Tab state, as a pure reducer                                           | `src/entities/tab/model/deck.ts`                                     |
| Settings model and validation                                          | `src/entities/preferences/model/settings.ts`                         |
| Shortcut bindings per platform                                         | `src/entities/preferences/model/shortcuts.ts`                        |
| Dragging a tab to reorder the strip                                    | `src/widgets/tab-strip/model/drag.ts`                                |
| The drag itself: reorder, tear-off, carrying a window                  | `src/widgets/tab-strip/model/useTabDrag.ts`                          |
| The label that follows a torn-off tab                                  | `src-tauri/src/ghost.rs`, `src/widgets/tab-strip/ui/DragGhost.tsx`   |
| Resizing columns by the line between them                              | `src/app/ColumnEdges.tsx`, `src/app/edges.ts`                        |
| Columns on one tree sharing a footer and panels                        | `src/app/trees.ts`, `src/widgets/pane/model/treeview.ts`             |
| Checking a tab that arrives from another window                        | `src/entities/tab/model/moved.ts`                                    |
| Opening, restoring and handing tabs to windows                         | `src-tauri/src/window.rs`                                            |
| A session's output stream and its backlog                              | `src-tauri/src/output.rs`                                            |
| A tab moving between windows                                           | `src/app/handoff.ts`, `src/features/terminal/model/handoff.ts`       |
| Notification policy                                                    | `src/shared/lib/notify.ts`                                           |
| Cards for other tabs: which survive, and which reach you               | `src/features/notices/model/notices.ts`                              |
| Drawing those cards                                                    | `src/features/notices/ui/NoticeCards.tsx`                            |
| Raising them: the window's list, overlaps, reveal                      | `src/app/useNotices.ts`                                              |
| A commit or a conflict a tab's git polls show                          | `src/features/notices/model/useGitNotices.ts`                        |
| Freezing a live stack under the pointer                                | `src/shared/lib/useHold.ts`                                          |
| Editor detection and launching                                         | `src-tauri/src/editor.rs`                                            |
| Installed font family enumeration                                      | `src-tauri/src/fonts.rs`                                             |
| Finding your messages in the scrollback                                | `src/features/terminal/model/messages.ts`                            |
| The places a transcript's turns reduce to                              | `src/entities/transcript/model/turns.ts`                             |
| Re-reading a transcript when its tab goes quiet                        | `src/entities/transcript/model/useTurns.ts`                          |
| What an agent has already run here                                     | `src/entities/agent/model/usePastSessions.ts`                        |
| Scrolling an agent's own view back to a message                        | `src/features/terminal/model/seek.ts`                                |
| Which surfaces a session's buffer supports                             | `src/features/terminal/model/surfaces.ts`                            |
| Turn-end events an agent broadcasts                                    | `src/features/terminal/model/agentevents.ts`                         |
| An agent handing its tab back to a shell                               | `src/features/terminal/model/handback.ts`                            |
| Whether a session is still working                                     | `src/features/terminal/model/working.ts`                             |
| Whether a quiet session's screen is asking you something               | `src/features/terminal/model/asking.ts`                              |
| The conversation a restored tab can pick up                            | `src-tauri/src/transcript.rs`, `src/features/launch/ui/Launcher.tsx` |
| Which file the output is about                                         | `src/features/terminal/model/codeblocks.ts`                          |
| Where tabs and settings are kept                                       | `src/shared/lib/appstate.ts`, `src-tauri/src/store.rs`               |
| The question asked before closing over sessions                        | `src-tauri/src/close.rs`, `src/app/closewords.ts`                    |
| Which languages the OS prefers, for _Match system_                     | `src-tauri/src/locale.rs`, `src/shared/i18n/i18n.ts`                 |
| Finding your messages as the session writes                            | `src/features/terminal/ui/useMessages.ts`                            |
| Marking messages on the scrollbar                                      | `src/features/terminal/ui/useRulerMarks.ts`                          |
| Where the viewport is scrolled to                                      | `src/features/terminal/ui/useViewportRow.ts`                         |
| Terminal colour schemes                                                | `src/shared/lib/themes.ts`                                           |
| Fixes applied to a dependency at install (`bun patch`)                 | `patches/`, `package.json`'s `patchedDependencies`                   |
| Font fallback list and CSS stacks                                      | `src/shared/lib/fonts.ts`                                            |
| Clipboard key decisions, and what `OSC 52` may write                   | `src/features/terminal/model/clipboard.ts`                           |
| What text the app may put on the clipboard unchosen                    | `src/shared/lib/paste.ts`                                            |
| What a shell is started with, and its history                          | `src-tauri/src/shell.rs`                                             |
| The scripts that report a shell's boundaries                           | `src-tauri/shell/`                                                   |
| Reading a shell's `OSC 133` boundaries                                 | `src/features/terminal/model/blocks.ts`                              |
| Choosing what a prompt completes to                                    | `src/features/terminal/model/suggest.ts`                             |
| Tracking a shell's commands as it runs them                            | `src/features/terminal/ui/useShellBlocks.ts`                         |
| The completion list and the copy control                               | `src/features/terminal/ui/ShellOverlay.tsx`                          |
| Remembering tabs across a restart                                      | `src/entities/tab/model/persist.ts`                                  |
| Branch filtering and switch warnings                                   | `src/features/workspace/model/branches.ts`                           |
| Git chips, and the revision everything re-reads on                     | `src/features/workspace/model/status.ts`                             |
| The pull request chip, and when it is asked for                        | `src/features/workspace/model/pullrequest.ts`, `usePullRequest.ts`   |
| Paths and URLs in terminal output                                      | `src/features/terminal/model/termlinks.ts`                           |
| Which link a click landed on                                           | `src/features/terminal/model/termcells.ts`                           |
| Local image reads                                                      | `src-tauri/src/image.rs`                                             |
| The page preview a hovered link shows                                  | `src-tauri/src/link.rs`                                              |
| Agent session history                                                  | `src-tauri/src/sessions.rs`                                          |
| Recording a session, and what a record remembers                       | `src-tauri/src/journal.rs`                                           |
| The error log, and noticing the app has frozen                         | `src-tauri/src/diagnostics.rs`, `src/shared/lib/errorlog.ts`         |
| Second-launch, window state, swallowed shortcuts                       | `src-tauri/src/lib.rs`                                               |
| What to say when a folder cannot be read                               | `src/features/launch/model/blocked.ts`                               |
| Files two tabs are changing at once                                    | `src/features/fleet/model/collisions.ts`                             |
| Whether a paste becomes text or a file                                 | `src/features/terminal/model/paste.ts`                               |
| Writing pasted text out for an agent to read                           | `src-tauri/src/attach.rs`                                            |
| Earlier-sessions drawer                                                | `src/features/journal/ui/JournalPanel.tsx`                           |
| Agent registry                                                         | `src/entities/agent/model/agents.ts`                                 |
| Terminal ↔ PTY binding                                                 | `src/features/terminal/ui/TerminalView.tsx`                          |
| New-tab start screen                                                   | `src/features/launch/ui/Launcher.tsx`                                |
| One tab's contents                                                     | `src/widgets/pane/ui/Pane.tsx`                                       |
| Changed files, diffs, commits, file reads, listings                    | `src-tauri/src/review.rs`                                            |
| Unified-diff parsing                                                   | `src/features/review/model/diff.ts`                                  |
| Changed-file ordering and path matching                                | `src/features/review/model/changes.ts`                               |
| Syntax highlighting, and which grammar                                 | `src/features/review/model/highlight.ts`                             |
| Type the review panel borrows from the terminal                        | `src/features/review/model/codestyle.ts`                             |
| What the file tree shows                                               | `src/features/review/model/tree.ts`                                  |
| The review drawer: lists and navigation                                | `src/features/review/ui/ReviewPanel.tsx`                             |
| The changed-file list                                                  | `src/features/review/ui/ChangedFiles.tsx`                            |
| Which files and lines one live edit touched                            | `src/features/review/model/edits.ts`                                 |
| One live-edit pass: what moved, and the lines it wrote                 | `src/features/review/model/editpass.ts`                              |
| Reading live edits while a tab works                                   | `src/features/review/model/useEdits.ts`                              |
| Edit cards over the terminal, and the Activity view                    | `src/features/review/ui/EditCards.tsx`, `EditActivity.tsx`           |
| An edit's tinted lines, counts and five-block bar                      | `src/features/review/ui/EditLines.tsx`                               |
| A just-edited row's flash, and which rows get one                      | `src/features/review/ui/Pulse.tsx`                                   |
| Commit, pull and push, in both drawers                                 | `src/features/sync/ui/GitActions.tsx`                                |
| What those buttons say, and when they can't                            | `src/features/sync/model/sync.ts`                                    |
| One git write at a time per tab, and its Cancel                        | `src/features/sync/model/useGitRun.ts`                               |
| The file tree, a folder at a time                                      | `src/features/review/ui/FileTree.tsx`                                |
| One line of coloured code                                              | `src/features/review/ui/TokenLine.tsx`                               |
| Reading changes, diffs and directories                                 | `src/features/review/model/use*.ts`                                  |
| The column a diff or a file is read in                                 | `src/features/review/ui/FileViewer.tsx`                              |
| Which icon a file or folder gets, as VS Code's Material theme picks it | `src/shared/ui/fileicon.ts`, `fileicons.plugin.ts`                   |
| Markdown rendering, and what it refuses                                | `src/features/review/model/markdown.ts`                              |
| Mermaid drawing and image loading                                      | `src/features/review/ui/MarkdownView.tsx`                            |
| CSV and TSV parsing                                                    | `src/features/review/model/table.ts`                                 |
| A delimited file, as a table                                           | `src/features/review/ui/TableView.tsx`                               |
| The files a commit changed, under its history row                      | `src/features/review/ui/CommitFiles.tsx`                             |
| One file's commits, in the column                                      | `src/features/review/ui/FileHistory.tsx`                             |
| The `path:12-30` a selection is sent as                                | `src/features/review/model/reference.ts`                             |
| Which file lines a text selection covers                               | `src/features/review/ui/selectedLines.ts`                            |
| A status line in a review view                                         | `src/features/review/ui/Notice.tsx`                                  |
| Matching xterm's cell size in CSS                                      | `src/shared/lib/fontmetrics.ts`                                      |
| The diff, rendered row by row                                          | `src/features/review/ui/DiffView.tsx`                                |
| A whole file, as text or as a picture                                  | `src/features/review/ui/CodePreview.tsx`                             |
| Reading a file as text, once, for both                                 | `src/features/review/model/useTextFile.ts`                           |
| What the column is showing                                             | `src/features/review/model/viewed.ts`                                |
| Opening a file at a line in the editor                                 | `src/features/review/model/openline.ts`                              |
| A panel edge you can drag                                              | `src/shared/ui/DragEdge.tsx`                                         |
| The menu a right-click opens                                           | `src/shared/ui/ContextMenu.tsx`                                      |
| The agent picker, filterable                                           | `src/shared/ui/Combobox.tsx`                                         |
| Byte sizes as a person reads them                                      | `src/shared/lib/bytes.ts`                                            |
| How long ago something was, as a list says it                          | `src/shared/lib/ago.ts`                                              |
| Interface languages, and every string the UI shows                     | `src/shared/i18n/`                                                   |
| The app's own Material Symbols interface icons                         | `src/shared/ui/`                                                     |
| Text a dropped file types                                              | `src-tauri/src/platform.rs`                                          |
| Drawer widths, dragged and remembered                                  | `src/shared/lib/usePanelWidth.ts`                                    |
| Following a drag of a panel or column edge                             | `src/shared/lib/followDrag.ts`                                       |
| State that resets when an input changes                                | `src/shared/lib/useKeyChange.ts`                                     |
| An async result that belongs to one input                              | `src/shared/lib/useKeyedState.ts`                                    |
| "3 minutes ago" labels that keep counting                              | `src/shared/lib/useNow.ts`                                           |
| Lint rules                                                             | `bunfig.toml`'s `[lint]`, read by `bun lint`                         |
| Formatting                                                             | `.prettierrc`, read by `bun fmt`                                     |
| Tailwind's class order                                                 | `bunfig.toml`'s `[fmt.sortTailwindcss]`, read by `bun fmt`           |
| Which paths are images                                                 | `src/shared/lib/imagepaths.ts`                                       |
| Windows' caption buttons                                               | `src/shared/ui/WindowControls.tsx`                                   |
| The frame Windows does not draw                                        | `src-tauri/tauri.windows.conf.json`                                  |
| The scrollbar the webview would draw itself                            | `src/app/index.css`                                                  |

The shape to keep in mind: `src-tauri` owns processes and the filesystem and
knows nothing about tabs; `src/entities/tab/model/deck.ts` owns what a tab _is_
and knows nothing about the DOM; components wire the two together and hold no
logic worth testing on their own. That is why the tests are almost all on plain
modules.

## The client's layers

```
src/app/        composition root — App, main, the stylesheet, shortcut wiring
src/widgets/    surfaces that compose several features — Pane, TabStrip
src/features/   one capability each — terminal, workspace, launch, settings,
                review, journal, fleet, sync, notices, update
src/entities/   vocabulary features share — tab, agent, preferences, transcript
src/shared/     ipc.ts, lib/ for contained libraries, ui/ for presentation
                with no domain in it
```

Imports go strictly downward, never sideways between slices on one layer, and
`test/layers.test.ts` fails the suite when they do not. [AGENTS.md](AGENTS.md)'s
Architecture section has the rule, why the layers exist, and where a new file
goes.

## Adding an agent

One entry in `src/entities/agent/model/agents.ts`, then the roster tests and the two places the
roster is written out by hand. Start with the entry:

```ts
{
  id: "mycli",
  name: "My CLI",
  command: "mycli",        // resolved through the user's login shell
  accent: "#4e8df5",       // tab underline, dot, and selected-state border
  acceptsFlags: true,      // false only for something that takes no arguments
  scrollbackMode: false,   // true only for a CLI that answers SCROLLBACK_ENV
  modes: [
    { id: "new", text: "new", args: [] },
    { id: "continue", text: "continue", args: ["--continue"] },
  ],
}
```

Rules the tests enforce, and the reasons for them:

- **The first mode must be the plain start, and its id must be `"new"`.** It is
  what the launcher offers first and what the default-agent setting starts.
  Usually that means no arguments at all; where a CLI has no bare form the
  first mode carries whatever does start it — `goose` has none, so its first
  mode is `["session"]`, and the roster test names that exception rather than
  letting the rule quietly weaken.
- **Mode ids are load-bearing, not labels.** The tests group modes by
  `id === "continue"` and `id === "resume"`, so a "Continue" mode called
  anything else is invisible to them.
- **A mode's `text` names its words, not the words themselves.** It is a key
  under `modes` in the `launch` catalog, so the label and hint follow the
  interface language. A mode the existing keys do not describe needs a new
  entry there in all four complete catalogs — see "Adding a string, or a
  language".
- **Only list a mode the CLI really has.** Antigravity has no resume-picker
  flag, so it has no picker mode — do not paper over a gap with a flag that
  errors. Read the CLI's own `--help`; do not assume it matches a sibling.
  Where the CLI is not installed here, its own documentation is the source, and
  a mode nothing documents is left off: half the roster offers New only for
  exactly that reason. `agents.test.ts` pins every one of those absences as
  `undefined`, so adding a mode later means saying so in the test.
- **`acceptsFlags` must be `true` for every entry in `AGENTS`.** A test asserts
  it, and `SHELL_AGENT` is the only place `false` is legal — the login shell is
  the session itself, with no program to pass flags to. If you meet a real agent
  CLI that takes no arguments, that test is the thing to change. Note the drop
  happens in the frontend: `Launcher.tsx` computes
  `as.acceptsFlags ? splitFlags(flags) : []`, so the backend never sees them.
- **Id, command and accent are all unique.** `agentById` falls back to the first
  agent, so a duplicate id would shadow rather than fail; a shared accent makes
  two tabs indistinguishable.
- **`scrollbackMode` stays `false` unless you have watched the CLI answer.**
  It puts the status bar's Clicks / Scrollback control on the tab, and the
  variable behind it — `SCROLLBACK_ENV` in `pty.rs` — is undocumented and read
  by Claude Code alone. On any other CLI the control reopens the session and
  changes nothing, which is worse than not offering it. A test pins the list to
  Claude Code, and a second one pins that an agent offering the switch has a
  `continue` mode to reopen the conversation with.

The launcher, settings picker and status bar all read the registry, so no
component needs touching. The other places that follow:

- **`src/entities/agent/model/agents.test.ts`** pins the roster deliberately — the exact command
  list, each agent's continue dialect, which agents offer a picker, and accent
  uniqueness. Update those assertions in the same change; a new entry turns the
  suite red until you do, and that is the point.
- **`README.md`**'s agent table, which users read.
- **`package.json`**'s `keywords`, which name the supported agents.
- **`src-tauri/src/pty.rs`**, _if_ the new CLI exports session-scoped
  environment variables of its own — the marker invariant in
  [src-tauri/AGENTS.md](src-tauri/AGENTS.md) says how to find out.
- **`src-tauri/src/sessions.rs`**, which decides whether the new agent's
  Continue and Resume modes are offered at all. An agent whose session store it
  does not know returns `None`, which leaves both modes enabled. The same file
  decides whether Resume is answered on the start screen: `agent_session_list`
  lists that store's conversations, and an agent it cannot read lists none —
  which sends the click to the CLI's own picker, the behaviour every agent had
  before the list existed.

## Adding an icon

File-type icons are not added by hand: they are the `material-icon-theme`
package's, mapped by its own tables, and a version bump brings new ones — see
AGENTS.md's file-type icon invariant. What follows is the app's own interface
icons.

`src/shared/ui/icons.ts` holds Material Symbols as path data, all on Material's
own `0 -960 960 960` viewBox, so `Icon` can draw any of them. To add one, take
the `d` attribute from the outlined set and paste it in:

```bash
bun add -d @material-symbols/svg-400
cat node_modules/@material-symbols/svg-400/outlined/<name>.svg
bun remove @material-symbols/svg-400
```

The package is not a dependency — it exists only for this. Keep the key the
icon's own Material name, because that is what makes the next one findable.

`window_minimize`, `window_maximize` and `window_restore` break that rule and
say so: they are drawn here rather than traced, for the reason AGENTS.md's icon
invariant gives. Drawing one is the exception, not an option — reach for it only
when the upstream glyph is wrong for the job, keep Material's 960 grid and match
the 80-unit stroke those three use, and say in a comment that it is not traced.

## Adding a string, or a language

Strings go through [i18next](https://www.i18next.com) and react-i18next. Every
one lives in `src/shared/i18n/locales/<locale>/<namespace>.json`; `en-US` is
the source. A component reads `const { t } = useTranslation('<namespace>')`;
code that runs on an event, such as a notification, reads `i18n.t` from
`src/shared/i18n/i18n.ts`. A model function that builds display text takes a
`TFunction` as a parameter, which keeps it testable through `getFixedT`.

Two checks hold the catalogs together, and they split the work:

- `bun run check` types every key against `en-US` (`i18next.d.ts`,
  `strictKeyChecks`), so a key that is not there fails the typecheck.
- `i18n.test.ts` checks the other catalogs, which JSON gives no type to: the
  same keys as `en-US`, the same `{{variables}}` in each message, and every
  plural form `Intl.PluralRules` says the language uses — `_one` and `_other`
  in English, `_other` alone in Chinese and Japanese.

The dialog asked before quitting or closing a window over running sessions is
the one native surface drawn by Rust, so that it still answers when a webview
hangs. Its words live in the `chrome` catalog like any other;
`src/app/closewords.ts` sends them over on launch and on every language
change, with `{{count}}` left in for Rust to fill. The prompt before closing
tabs over a running session is native too, but asked from the webview
through `askWarning` in `shared/ipc.ts`, so it takes its words straight from
the catalog: it is only ever opened from a webview that answers.

So a new key is added to `en-US`, `zh-TW`, `zh-CN` and `ja`. `en-GB` holds only
what British spelling changes and falls back to `en-US` for the rest.

A new language is a folder of JSON files copied from `en-US` — the catalog
with every plural form English uses — and translated,
its imports in `resources.ts`, an entry in `LOCALE_NAMES`, and a case in
`catalogFor` — which recognises only the languages it names, so without one
"Match system" never picks the new language. The README's Language row lists
them too, and the README itself is translated into each one but British
English: `README.<locale>.md`, linked from the language line under every
README's title. A UI label a translated README names uses that catalog's words.

## Reviewing a change

`.claude/agents/muster-reviewer.md` is a read-only reviewer that knows this
repository: it freezes the diff, reads the AGENTS.md invariants as the
specification, and checks the documents this repo requires a change to update
in the same commit. Ask for it by name, or just ask for a review in a session
that has it.

It reports and never fixes, and it is deliberately not part of any check — the
hooks and CI cannot see a broken invariant, a sideways import that
`test/layers.test.ts` does not reach, or a paragraph describing the behaviour a
change replaced, and that is the gap it exists to cover.

## Where the tests live

Beside what they test, in both languages. TypeScript pairs `x.ts` with
`x.test.ts`; Rust pairs `x.rs` with `x_tests.rs`, attached as a child module so
it can still reach private items:

```rust
#[cfg(test)]
#[path = "workspace_tests.rs"]
mod tests;
```

A sibling `mod` would only see the public surface, and widening visibility just
to test something is the wrong trade. The point of the split is that
`workspace.rs` and `pty.rs` were nearly half test code, which made the parts
that ship hard to read.

`config_tests.rs` began as the odd one out — two JSON files rather than any
Rust, holding `tauri.windows.conf.json` to what `src-tauri/AGENTS.md`'s
"Windows has no frame" invariant requires of it. It now also covers `lib.rs`'s own helpers:
which webview shortcuts are swallowed, and how a second launch's argv resolves. It hangs off `lib.rs`, which owns neither file
but is the only module above both.

The two under `test/` are the exception, and for the same reason as each other:
neither has a module to sit beside. `layers.test.ts` reads the whole of `src`
to enforce the import direction, and `xterm.test.ts` reads `node_modules` to
hold the xterm addons that reach into `_core` to the core version this app
ships — the addons reach
through `terminal._core` into private fields, so a version bump that renames
one fails nowhere else.

## Testing what a suite cannot reach

Neither runner starts a window, so nothing under `bun test` or `cargo test`
exercises a PTY, the terminal grid, the scrollbar or the overview ruler. For
those, drive the running app: `bun run dev:mcp` exposes
`tauri-plugin-mcp` on `/tmp/muster-mcp.sock`, and the
[`mcp-live-test` skill](.agents/skills/mcp-live-test/SKILL.md) holds the client
script, the commands worth knowing and the four ways a measurement taken this
way comes back wrong — every mounted pane answering the same query is the first
of them.

Two rules matter more than the mechanics. Do not run `dev:mcp` while anyone is
working in a Muster window: a Rust edit restarts the binary and a frontend edit
reloads the webview, so their sessions and scrollback go with it. And a pattern
matched against agent output is measured against a journal file, never guessed
from what a tool call looks like — `Updated <path>` is what Claude Code prints,
and the guess that it writes `Update(<path>)` shipped a feature that rendered
nothing.

## Accessibility

Level AA, and [AGENTS.md](AGENTS.md)'s Accessibility section says what that has
meant in practice. The two checks worth running on anything you add to the
chrome: Tab through it with the mouse untouched, and read the control's
accessible name out loud — if it is `~24` or `12`, it needs an `aria-label`.
Colour on its own never carries meaning; where a glyph is `aria-hidden`, an
`sr-only` word has to stand in for it.

## Style

Match the surrounding code. The parts worth stating:

- Comments explain _why_, in the language's doc-comment form (TSDoc, `///` in
  Rust), and go on the shared helper rather than at each call site. A comment
  that restates the code is noise; a name that makes the comment unnecessary is
  better than both.
- Keep logic out of components. If something is worth a test, it belongs in a
  plain module a test can call directly — a new file in the relevant slice's
  `model/` segment is welcome, not a last resort.
- `bun run lint` is `bun lint` reading `bunfig.toml`, and a warning fails
  it as an error does. Fix what it reports; where a rule is wrong about a
  deliberate line, suppress that rule on that line with the reason —
  `// eslint-disable-next-line <rule> -- <why>` — and never for a whole file.
- Test names read as behaviours — "closing the active tab focuses the one that
  slid into its place", not "test close". Cover the edge that would actually
  bite: an empty deck, a corrupt stored setting, a truncated `git` record.

## Releasing

Bump the version in three files, push a `v*` tag, review the draft release,
publish, then move the Homebrew and Scoop manifests. A release needs the
`release` environment's `TAURI_SIGNING_PRIVATE_KEY` secret, which signs the
packages installed copies update from.
[docs/RELEASE.md](docs/RELEASE.md) is the runbook.

## Verifying an install

The install instructions in the README cannot be tested from a machine that
already has the app: Homebrew trusts a cask it has installed before and keeps
its tap, so the two failures that matter — an untrusted tap and a record that
disagrees with `/Applications` — are both invisible to you. Wipe first.

```bash
brew uninstall --cask --force muster
brew untap ronny1020/tap
find "$(brew --cache)" -maxdepth 2 -iname '*muster*' -exec rm -rf {} +
# `untap` does not drop trust, and a retained entry is what makes a "cold"
# machine quietly not cold.
brew untrust --cask ronny1020/tap/muster
```

Then run the README's own command rather than one you have retyped — copy it
out of the published README, so a stale instruction shows up as a failure — and
check all three starting states:

1. **Cold** — nothing installed. Expect `Tapping` → `Trusted cask` → installed.
2. **Stale record** — move the app out of `/Applications` by hand, leaving
   Homebrew's record. Expect `Warning: Not upgrading muster, the latest version
is already installed` and nothing installed —
   `brew reinstall --cask ronny1020/tap/muster` is the repair.
3. **Already installed** — expect the install to no-op and the quarantine
   attribute to be cleared anyway.

Finish by launching the bundle by full path (`open /Applications/Muster.app`),
not by name — `open -a Muster` can resolve to a local `cargo build` bundle and
tell you the install worked when it did not. Confirm the running binary with
`pgrep -fl "MacOS/muster"`.

## Pull requests

- Run `bun run check:all`.
- One commit is fine and preferred; there is no changelog to update.
- Write the subject as a
  [Conventional Commit](https://www.conventionalcommits.org) —
  `type(scope): summary`, from `feat`, `fix`, `docs`, `refactor`, `test`,
  `build`, `ci`, `chore` — in the imperative and without a trailing full stop.
  No hook checks this. Put the reasoning in the body rather than the subject.
- Say what you verified by hand, especially for anything touching a PTY,
  process spawning, or a platform you cannot test.
