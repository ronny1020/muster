# Security

## Reporting

Report privately through
[GitHub's advisory form](https://github.com/ronny1020/muster/security/advisories/new)
rather than opening an issue. This is a personal project with no paid support,
so expect a reply in days rather than hours, and no bounty.

## What Muster is, so a report can be judged against it

Muster is a terminal emulator. Its purpose is to run programs you chose, as
you, with your full privileges. **"An attacker who can already run code in the
webview can run arbitrary commands" is not a vulnerability here** — that is the
product, and `pty_spawn` grants it by design.

What _is_ in scope is anything that gives one of these four a capability it
should not have:

| Actor                                      | Why it counts                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **A hostile repository** you open a tab in | Its filenames, commit messages and file contents reach the parser, the terminal, the editor — and the review panel, which renders its markdown, draws its diagrams and lays out its CSV files as tables.                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| **An agent CLI's output**                  | It is written into the terminal, scanned for paths and URLs, can carry inline-image escape sequences, and announces its turn boundaries as structured JSON in an `OSC 777` sequence — emitted by a hook plugin the user installed, not by the CLI itself. Its `OSC 8` hyperlinks carry a target that need not match the text shown, so the target is shown at the pane's corner while the pointer is over one, and a click opens it in the browser — which also means a row an agent made one big link opens its page on a click meant only to focus the pane; only `http` and `https` targets are offered. It can put text on your clipboard with `OSC 52`, and never read it back. |
| **A file an agent just wrote**             | Same reach as a hostile repository: an agent chooses its own filenames and file contents, and both are what the review panel reads.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| **Any other local process**                | New with the single-instance listener: a socket on macOS, a session-bus name on Linux, a message-only window on Windows, none of which authenticate the peer. It can send an arbitrary `argv`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |

None of those four is you, and none of them should be able to read a file you
did not choose or put an argument in front of a program you did not type. The
network is the exception, three times over and on purpose: hovering a link
fetches its page for the preview — see "What hovering a link fetches" below —
the pull request chip asks GitHub through your own `gh`, or, if you allow it,
GitHub's public API with no login — see "The pull request chip runs your own
gh" — and the app asks GitHub for a newer release of itself — see "What
updating fetches, and what it will install".

The last one is worth spelling out, because it is the only inbound channel a
released build has. A development build asked for with `bun run dev:mcp`
opens a second one — see the debugging-socket section below. What a sender can reach is `first_directory` and then a **pre-filled
launcher tab** — no spawn, no file written, no path but the one it named, and
the agent and flags come from your own settings. What it does gain is that the
window is raised and that tab made active, so a stray Return in the focused
directory field would start a session in a directory the sender chose.

## Commit, pull and push run your own git

The review and history drawers' buttons run `git commit` — with `git add
--all` before it when nothing is staged, and `git reset` after it if it fails —
`git pull --ff-only`, `git push` and `git switch` in the tab's directory, on a
click and never otherwise. They run the same `git` with the same hooks,
credential helper, SSH agent and remote a terminal in that directory would use,
and with the `PATH` your login shell sets up: on macOS and Linux, read by
starting that shell, interactively, on the first click that needs it — or the
first pull request read, which, the footer's pull request chip being on by
default, comes as soon as a session on a git branch is on screen, with no click
of its own and whether or not `gh` is installed — and given up on after five
seconds; a success is kept, a failure retried a minute later. Windows inherits
its `PATH` and starts no shell. They run with your full rights, outside any
sandbox an agent runs in. That is the reach to weigh: an
unsandboxed agent could have run `git push` itself, but a sandboxed one allowed
to write its workspace and not the network can plant a hook, set
`core.hooksPath` or repoint `origin`, and your click runs it for them. Read
`.git/hooks`, `git config core.hooksPath` and `git remote -v` before pressing
them in a repository an agent has had unsupervised.

What git runs on its own is narrower, but not nothing. The footer's status
poll and the live-edit reader run git with no click at all, so every git the
app runs itself has `core.fsmonitor` switched off and every diff ignores
`diff.external` and textconv drivers — programs a repository's `.git/config`
could otherwise name and git would run as you. Three such programs still run
with no click: a clean filter the repository assigns to its files runs when
`status` or `diff` reads a file that has just changed; a `post-index-change`
hook runs when `status` refreshes the index; and with `log.showSignature` set,
the history drawer's `log` runs the repository's `gpg.program` for every
signed commit. Until those are closed, treat a tab open on a repository an
agent has had unsupervised the way the buttons above ask you to: read
`.git/config`'s `filter.*`, `log.*` and `gpg.*` entries and `.git/hooks`
first. The pull request chip's own `rev-list`, which checks whether the branch
has moved past a merged pull request, runs with `--no-lazy-fetch`, so a partial
clone cannot fetch the missing commit through a `core.sshCommand` it names. A
git too old to know the option refuses it, and the check then answers no: the
merged pull request stays rather than anything being fetched. The pull
request chip's `gh` runs git with no click too, and that git
is `gh`'s own, without the switches above. What `gh pr view` runs —
`symbolic-ref`, `config`, `remote -v` and `rev-parse`, traced against gh 2.103 —
reads no index and writes nothing, and `gh pr checks`, asked by the pull
request's URL, runs no git at all; so neither `core.fsmonitor` nor a hook runs.
A later `gh` that ran `status` would change that.

`GIT_DIR`, `GIT_INDEX_FILE` and the other variables that point git at a
repository are removed from every git the app runs, so none of them can be
aimed at a repository other than the tab's by an environment the app inherited.

On macOS and Linux git runs in a session of its own with no controlling
terminal, and pull and push set `GIT_TERMINAL_PROMPT=0`, so a prompt that needs
a terminal — a missing credential, an unknown host key, a key passphrase —
fails with git's own message instead of waiting on a terminal nobody is
watching. That does not reach gpg's pinentry, which gpg-agent starts rather
than git: a graphical one asks in its own window, and a terminal one still
draws on whatever terminal `GPG_TTY` names. **Cancel** is the way out of either,
and of a hook or remote that never answers: it sends `SIGTERM` to git's whole
process group, then `SIGKILL` after two seconds; on Windows `taskkill /T` ends
the tree forcibly, which can leave git's `index.lock` behind. Only 64 KB of
each stream is kept — the start of its output, where git's summary is, and the
end of its errors, where its refusal is — so a hook cannot fill the app's
memory, and a background job a hook leaves holding the output open is waited
for half a second, not for as long as it runs. The commit message is passed as
one argument after `-m`, so no message can be read as an option.

## The pull request chip runs your own gh

**Pull request in the footer** is on by default and turned off in Settings.
While it is on, the tab on screen runs `gh pr view` and `gh pr checks` in its
directory once a minute, when it comes into view and when the window regains
focus. It is your own `gh`, found on the `PATH` your login shell sets up, as
the git writes above are, with no terminal and each stopped after twenty
seconds. It signs its requests with whatever login `gh` has — the one you gave
it, or a `GH_TOKEN` exported in the shell Muster was started from; Muster
itself never reads or stores a token. `GH_PROMPT_DISABLED` keeps it from
asking anything, and `GH_NO_UPDATE_NOTIFIER` and `GH_TELEMETRY=0` from
checking for a newer `gh` and sending its usage data, which would be requests
nobody asked for.

**Without gh, ask GitHub directly** is off by default. With it on, a tab whose
`gh` is missing or signed out has Muster ask `api.github.com` itself
(`github_api.rs`), and that request carries no login, token or cookie: it can
read only what anyone can read about a public repository. A private
repository's name and branch are still sent, and GitHub answers that it has no
such repository. It is made only for a branch with a remote-tracking ref on a
github.com remote — one that has been pushed or fetched — so a branch that
exists only locally is never named; the repository and branch are read from
`git`, the owner and repository names must be plain ASCII before they reach the
URL, and the branch name is percent-encoded into the query. No other host is
asked, whatever a remote names: a redirect is followed only while it stays on
`api.github.com`, which is how GitHub answers for a renamed repository. Each
request stops after ten seconds and reads at most 2 MB, and an answer is kept
five minutes, so a branch on screen costs three requests in that time — more
for a renamed repository, whose redirects count too. GitHub's refusals are
kept like any answer: a private repository's 404 and a 403 from the hour's
limit are not asked again for five minutes. A request that got no answer at
all is not kept, and is tried again on the next poll. The
title and link that come back are shown and opened under the same rules as
`gh`'s.

`GH_REPO` and `GH_HOST`, which name a repository or host over the one a
directory's remotes do, and `GH_FORCE_TTY` and `CLICOLOR_FORCE`, which colour
the JSON, are removed
along with git's repository variables, so an inherited environment cannot give
every tab the same answer. Which repository is asked
about is still the tab's own `git remote`, but `gh` asks only hosts it holds a
login for — `github.com` and any GitHub Enterprise host you signed in to — so a
repository that repoints `origin` can choose which of those, and which
repository on it, but cannot send your login anywhere else. That choice is why
the tooltip and the spoken label name the repository: a pull request elsewhere
cannot pass for the tab's own. What comes back is a number, a title, a URL, a
commit id and a few counts — the commit id only so that `git rev-list` can drop
a merged pull request the branch has moved past; the title is drawn as text and
the URL opens only if it is `http` or `https`.

## The debugging socket, and why a release build has none

`bun run dev:mcp` builds with the optional `mcp` Cargo feature, which registers
`tauri-plugin-mcp`. That plugin listens on a unix socket and will, for a caller
holding its token, read the webview's DOM, run arbitrary JavaScript in it,
inject input and read cookies — strictly more than the single-instance
listener above grants. It exists because a Tauri webview has no remote
debugging port, and there is no other way to inspect one.

Four things keep it out of anything shipped, and all four are checkable:

- The registration is `#[cfg(all(feature = "mcp", debug_assertions))]`, so it
  needs the feature _and_ a debug build.
- The feature is `optional` with no `default` list, so it is absent unless
  asked for by name.
- The plugin refuses to start its socket server in a non-`debug_assertions`
  build on its own account.
- Neither CI nor the release workflow passes `--features mcp`.

The webview half is gated separately, and that gate is the one that failed
review once: `main.tsx` guards it on `import.meta.env.DEV`, which Bun's dev
server defines and `Bun.build` does not. `build.ts` now defines it as `false`
for the production bundle, which is what removes both the branch and the
plugin's client code from `dist/`. If that define is ever dropped, the guard
does not merely stop working — it throws before the app renders.

Two known weaknesses in the development build, accepted because it is a
development build and not something a user runs:

- The socket path is the fixed `/tmp/muster-mcp.sock`, not the per-user
  temporary directory. `/tmp` is world-writable, and while the plugin refuses
  a socket path that is not a socket, the token file it writes beside it is
  opened with `create`+`truncate` and no `O_NOFOLLOW` — so another user on the
  machine can pre-create that name as a symlink and have the app truncate
  whatever it points at.
- `tauri-plugin-mcp` is unlicensed and pulled from a git revision; its Rust
  half is pinned to an immutable commit and its npm half to an exact version,
  for the reason `Cargo.toml` gives about anything that injects script into
  this app's webview.
- `material-icon-theme` is pinned to an exact version for the same reason: its
  `generateManifest` runs inside every build, every test run and the dev
  server (`fileicons.plugin.ts`), with the bundler's rights over what ships. Dependabot opens each bump as a pull
  request of its own rather than in the weekly group, so it is read alone. Its
  SVGs reach the window only as `<img>`, which runs nothing they carry.

## A dependency patched at install

`@xterm/addon-webgl` ships in every release and runs in the webview, and it
carries a `bun patch` from `patches/`: upstream's own fix for ligatures,
applied to the version this app pins. The patch is code in the window that
owns every session, so it is reviewed like source — how is in the webgl patch
invariant in `src/features/terminal/AGENTS.md`, and why the pin is exact in the
one before it.

## What a session may put on the clipboard

`OSC 52` is how a program in a terminal copies — Claude Code's copy-on-select
uses it — and Muster honours it, so anything that writes to a tab can set the
clipboard: the agent, a command it runs, a file it prints. That is the cost,
accepted because a TUI's copy is otherwise dropped, and the same trade most
terminals make. What bounds it:

- **Writes only.** A query (`OSC 52;c;?`) is claimed and never answered, so
  nothing in a session can read what you copied elsewhere. The clipboard
  plugin is granted `allow-write-text` and nothing else, so it cannot read the
  clipboard; the only read is the paste path's `navigator.clipboard.readText`,
  on a paste you made.
- **Only from the active tab — the one with the keyboard — in the focused
  window.** Any other tab's write is dropped, so a background agent cannot
  replace your clipboard while you work elsewhere. The one in front of you
  can — which is how text you never selected could end up being what you
  paste.
- **Text, decoded as UTF-8, and no control characters but tabs and line
  breaks.** A payload that is not base64 or not UTF-8 is dropped, and so is one carrying
  `ESC` or another control byte — otherwise a write could plant the
  bracketed-paste end marker described under the known gaps below, and the
  next paste would type keystrokes into a session. Tabs and line breaks pass,
  because copied text is full of them — so a planted `curl … | sh` and a
  newline still runs when pasted into a program that has not turned
  bracketed paste on, or into another application.

## What an agent may put in a desktop notification

A hook plugin installed into an agent CLI announces the end of a turn with
`OSC 777;notify;warp://cli-agent;<json>`, and Muster reads it — that sequence
is how a Claude Code session hands control back, since it never rings the
terminal bell. The event's `response` field becomes the body of a desktop
notification, so text the agent chose leaves the terminal and appears in the
OS.

What bounds it:

- `parseAgentEvent` treats the payload as untrusted. A malformed body, a JSON
  value that is not an object, or an event name it does not know all answer
  `null`; any other field of the wrong type is dropped and the event is kept
  without it. Nothing throws inside xterm's parser, where a throw would stop
  the terminal drawing. The payload is also refused unread past 8 KB, so the
  cap below is not the only bound on it.
- The text it carries is capped, because an unbounded string in a notification
  body is a wall of text on your screen.
- Only `stop` and `stop_failure` reach the notification path.
  `session_start`, `prompt_submit`, `tool_complete` and `idle_prompt` are
  parsed and ignored.
- The payload is never interpreted as anything but text: no path is resolved
  from it, no file read, nothing typed into a session. The "nothing an agent
  names may reach a session as keystrokes" rule in AGENTS.md applies here too.
- `OSC 777;muster-handback` — an agent session's own announcement that the
  agent has exited — is believed only with the token `pty_spawn` handed the
  `sh` that sends it, which unsets it before the agent starts. Output that
  merely carries the sequence — a file the agent prints — is ignored. An agent
  that goes looking can still find the token wherever the OS lets a same-user
  process read another's starting environment — Linux's
  `/proc/<pid>/environ` does, and macOS's `ps -E` likely does too. Forged, the
  announcement ends the tab's agent phase early, raises a false notification,
  and opens that tab's `OSC 133` gate — see the shell-integration section
  below for what that reaches.
  A tab moved to another window carries the token with it, inside the app —
  through Rust, never through the terminal stream — and its screen travels
  as a serialized snapshot: the characters on screen and the colour and
  cursor sequences that redraw them, but no OSC sequence — so no report or
  announcement the agent printed is re-parsed in the window it lands in. Every live session keeps its
  last 512 KB of output in memory for exactly this, and that is what carries
  a session across until the new window attaches.

The sequence is not the CLI's own, and Muster is what switches it on: it comes
from a hook plugin the user installs, gated behind the advertisement
`CLI_AGENT_ENV` in `pty.rs` makes — see `advertise_protocol` there, including
which sessions it does not reach. Two things follow that the bounds above do
not cover:

- **The plugin reads the session's transcript.** Its `stop` and
  `stop_failure` hooks each read the whole file the CLI hands them and carry
  an excerpt of the last prompt and the last reply. So a read of that file
  happens at the end of every turn, caused by this app, in a session the user
  started for something else.
- **What the plugin emits is bounded on screen, not on disk.** The 8 KB
  refusal above protects the frontend, and the journal is written from the pty
  stream before the frontend sees any of it — so a hook that carries an
  unbounded field, as the approval-request one does with the whole tool input,
  puts it in the record at full length. A file an agent asked to write is the
  case that matters: the frontend refuses that event unread past 8 KB, and the
  record keeps it whole.

The second is bounded by the recording setting, the 4 MB cap on one session
and the retention sweep. The first is bounded by nothing here: it is the
plugin's read, and it stops only when the plugin is uninstalled. Neither is
reachable by anyone who could not already print into the pty.

## Reading the agent's own transcript

A clickable session draws in the alternate buffer, which keeps no scrollback,
so the rails beside it are built from Claude Code's own record instead —
`~/.claude/projects/<directory>/<session>.jsonl`, found through the id the CLI
published into this app's journal sidecar. This is a read of another program's
file, on no click, so it is bounded the way every automatic read here is:
`symlink_metadata` refuses a link — and on unix `O_NOFOLLOW` means that
refusal cannot be raced, where Windows has no such flag and the check stands
alone; a project directory that is itself a link is skipped, though that skip
is a separate syscall from the open and so is check-then-use; only the last
8 MB is read, the newest 200 turns of each
kind are kept, a path longer than any host accepts is dropped, and any line
that does not parse costs that turn alone. What
it reads is still agent-authored — the file is written by the CLI, in the
user's own home — so everything the section below says about provenance
applies to it too.

The start screen's Resume list reads the same store, on a click: a listing of
`~/.claude/projects` to find this directory's folder, a listing of that folder,
then the **first** 256 KB of at most 30 transcripts for the line each row
carries. Two values leave it. The file's own name becomes
`--resume <id>` in an argv, so it is refused by `is_session_id` before it is
listed at all — the same check, and the same reason, as the journal's Resume
button. And the line beside it is the first entry the CLI marked as the person's
own — `typed`, or `queued` while the agent was still working — cut to 120
characters and drawn as text; it is the agent's file, so it says what that file
says.

A restored start screen's **Pick up where this tab left off** reads less: the
ids the tab's own journal sidecars published, each refused by `is_session_id`
on the way out, and for each one whether `<session>.jsonl` exists as a plain
file — through `open_plain`, the transcript read's own open, so the Windows
gap noted below applies to it too — with nothing in it read. The first id that
names a file becomes `--resume <id>` on the click.

## Reading the shell's own history file

A plain zsh or bash tab is started with a startup file of Muster's own, which
sources the user's and then reports where each prompt ends and each command's
output begins. It also reports **where that shell keeps its history**, and the
app reads that file to offer a completion as you type.

Three things bound it. The path is the shell's own answer rather than a guess,
which is what keeps the read to a file the user's own shell already writes; it
is refused if it is longer than any host accepts or carries a control byte,
because anything that can print to the session can write that sequence. The
read itself goes through the same `open_tail` the transcript takes — a link is
refused, and only the last 512 KB is parsed, into at most 500 commands. And
nothing leaves the machine: the list is held in the tab that asked for it and
is dropped when the tab closes.

What the list is used for is the part worth being exact about, because
accepting a suggestion **types it into a live shell**. A history entry that
spans lines is dropped rather than joined, and a candidate whose remainder
carries a control byte is never offered — a newline in accepted text would be
a command submitted by the keystroke that promised to complete one, and an
`ESC` would reach the line editor as a keypress. A line the user hid from
their history by starting it with a space is never completed either — the
space is read before it is trimmed away, and a candidate carrying one is
refused whichever side it came from. And accepting only ever fills the line
in: running it is still a press of Enter the reader makes.

**Only a session Muster started itself is believed.** The sequences are
ordinary bytes, so an agent CLI, a command's output, or a remote host printing
into an `ssh` session can write them as easily as a shell can — and what they
carry chooses a file to read and text to type back. So the reader is gated on
the backend's own answer about whether it really did inject its startup file
into _that_ session, which is a plain zsh or bash tab on the host with the
setting on — or the shell an agent tab on the host hands back to, and only from
the believed hand-back on. A boundary from anywhere else is dropped before it
is parsed. An agent that reads the hand-back token where the OS shows it (see
`OSC 777;muster-handback` above) can forge that moment and be believed; what it
reaches then is what any program run in a shell tab reaches — a history file to
draw suggestions from, which only the reader's own keystroke accepts.

The integration changes nothing about the user's own configuration. The
startup file sources theirs first and hands `ZDOTDIR` back before it does, and
the setting is read at spawn, so a tab already running is never altered under
it.

## Five places an agent's own text is drawn outside the grid

All five are display-only, and all five are worth knowing because the grid is
where agent output is normally confined.

**A desktop notification body**, from `OSC 777`'s `stop` and `stop_failure`
events — bounded as the section above describes.

**A card for another tab**, which quotes the same `stop` and `stop_failure`
text under the same cap, a command the shell reported through the `OSC 133`
gate described above, git's own words — a commit's subject from the log and the branch it landed on, the
last line of a refused write, and the path two tabs are both changing — and
the titles of the tabs involved. All are drawn as React text and reach nothing
else — a card's click switches tabs and opens a drawer, and no field of a
notice becomes a path, a pty write or an IPC argument. A command's exit status
is read only as a plain number no higher than 255, so a sequence anything
printed cannot put other text in its place.

**The message rail's tooltip and accessible name.** `findMessageRows` marks a
row whose first columns carry a non-default background, and `labelled` reads
that row's text back out of the buffer for the dot's `title` and `aria-label`.
Two consequences follow, and neither is a capability gain — the agent could
already print anything — but both affect what the surface _means_:

- **A rail entry is "the agent tinted this row", not "you typed this".** Any
  tinted left edge qualifies: a banner, a diff gutter, a coloured `git log`.
  The control says "scroll to your message" about text the agent chose, so do
  not read the rail as an audit trail of your own instructions.
- The label is bounded and inert. React sets both attributes through
  `setAttribute`, so nothing there is parsed as markup, and xterm stores only
  printable code points in a cell — no control bytes or escape sequences can
  reach it. It is read with a bounded column range and capped in length, and it
  reaches no other consumer: no path, no pty write, no IPC, no file.

**A transcript dot's tooltip.** In a clickable tab the rail's text comes from
the agent's transcript rather than the grid, so it is not filtered through a
terminal cell on the way: a cell holds printable code points only, and a JSON
string holds whatever the CLI wrote. React sets it through `setAttribute`, so
it is inert either way. The cap is in Rust, so it holds wherever the text is
drawn: the label a dot carries is the turn's first line, cut to 120
characters, out of a turn cut to 4,000. What it is not is proof of
authorship — see the rail section below.

**A past conversation's line on the start screen**, from the same transcripts
and under the same caps — the read is described above. It is drawn as text, it
reaches nothing else, and what a row's click launches is the file's name rather
than its words.

## What a terminal click will read

Clicking a path in the terminal opens it in the file column when it resolves to
somewhere under the session's own directory, and that read is the app's, not
the agent's. The containment test is `isUnder`, and it is a **prefix
comparison**: neither it nor `resolvePath` collapses `..`, and neither resolves
an intermediate directory symlink. So a path an agent wrote as
`../../secrets/key` or one under a `docs -> ~/Desktop` symlink satisfies it
while pointing outside the directory, and in the symlink case the path Muster
displays looks entirely repo-relative.

What bounds it: the read needs a click, `read_capped` refuses a symlinked final
component with `symlink_metadata` and `O_NOFOLLOW`, refuses anything that is
not a regular file, refuses a file containing a NUL byte, and stops at 2 MB.
Treat the directory test as "where the agent said it was", not as a boundary.

## What hovering a link fetches

Resting the pointer on an `http` or `https` link for a quarter of a second
makes Muster request that page itself (`link.rs`), and then the image the page
names — or failing that, its icon — to draw the preview in the corner label.
A Stack Exchange question is the one exception: its pages answer every
non-browser client with a Cloudflare challenge, so the question's id goes to
`api.stackexchange.com` instead and the site's icon comes from
`cdn.sstatic.net`. No click is involved, and the
link was chosen by whoever printed it — usually an agent.

That is a choice the user made knowingly, and it has no address policy:
`localhost`, the local network and a cloud metadata address are fetched like
any other host, so an agent that prints `http://127.0.0.1:8080/admin/reset`
gets a `GET` sent there when the pointer crosses it. A link-preview request
also tells the page's server that someone looked, and when. What bounds it is
small: a `GET` only, with no cookies and no credentials; at most five
redirects, 8 seconds for the whole preview, 512 KB of page and 1 MB of image;
an image only of an allowlisted type, returned as a `data:` URI so the webview
fetches nothing; and one successful fetch per address per window, kept until 64
others replace it — a failed one is tried again on the next hover. The text
that comes back is rendered as React text, never as markup, with control
characters and direction overrides removed so a title cannot reorder itself;
and the label names the link's real host whole, before the address, because a
long address cut short can read as a different host.

Opening a link never waits on the preview and never depends on what it said.

## What updating fetches, and what it will install

At launch, about every six hours after, and when **Check now** is pressed, the
backend fetches
`latest.json` from this repository's latest GitHub release (`update.rs`, through
`tauri-plugin-updater`). The request carries nothing of yours. **Updates** in
Settings stops the automatic checks; **Check now** still asks.

An update is downloaded only on a click, and installed only if its minisign
signature verifies against the public key compiled into the app
(`plugins.updater.pubkey` in `tauri.conf.json`). That stops a package swapped
on a release, or served by anyone without the signing key. It does **not** stop
someone who can push a tag to this repository: the private key is the
`TAURI_SIGNING_PRIVATE_KEY` secret of the `release` environment, which GitHub
lets only a `v*` tag deploy to, so a branch or a pull request — a workflow
edited on one included — cannot read it, while whoever can push a tag can sign
a build of their choosing and offer it to every installed copy. Pushing a tag
is releasing, as it already was for the Homebrew and Scoop routes. Each
signature names the version it was made for, and `requireSignedVersion` makes
the app refuse a manifest announcing any other, so an old, correctly signed
package cannot be passed off as a newer one. Losing the key means no installed
copy can update again; its users would have to reinstall by hand.

The key is in the environment of the whole release build, not only of the step
that signs: the frontend bundler, its plugins and every Cargo build script run
with it, so a compromised dependency built for a release could read it. That is
Tauri's own arrangement, accepted here; what narrows it is that dependency bumps
arrive as pull requests, and the action that builds is pinned to a commit.

The webview never holds the updater plugin's own permissions; it reaches it
only through the app's four update commands, which install nothing but the release
the backend verified. Code running in the webview can already run commands
through `pty_spawn`, so being able to call them grants nothing new.

A restart ends every session in every window, so it happens only on a click and
asks first when sessions are running — after the download, and again if a
session started while it asked, so the sessions it counts are the ones the
restart ends. On Windows **Update** only downloads the
package; the installer, which has to replace the running executable, runs on
the restart, and the sessions end before it starts. A package that fails its
signature check is refused before anything ends; an installer that then fails
to start restarts the app as it is, since its sessions have already ended.

## What the message rail says, and what it does not

The dots down the terminal's right edge have two sources, and they are not
equally trustworthy. In a tab that keeps a scrollback they are placed by
`findMessageRows`, which looks for a **tinted block of cells** — the way a CLI
draws the prompt you typed. That is a guess about provenance, not a record of
it, and the agent chooses every byte written to the pty. So:

- A rail entry means "something tinted the first few columns here". It does not
  mean you typed it. An agent can produce one deliberately, and ordinary output
  produces them by accident — a diff gutter, a `bat` line-number column, a
  coloured `git log`. This app's own startup banner is marked.
- Each entry's tooltip and accessible name carry text read out of the buffer,
  bounded to 80 characters and refused when it would render blank. React sets
  both through `setAttribute`, so the text is inert markup; what it can do is
  misattribute.
- Clicking one only scrolls. The row comes from the scan, so it is in range by
  construction: no path is resolved, no file read, nothing typed into the
  session.

In a clickable tab they come from the transcript instead, which is a better
record and still not a promise. The CLI marks each entry with its own
`promptSource`, so a dot there means "the agent recorded this as something you
wrote" rather than "something was tinted" — but the file is the agent's, so a
CLI that mislabelled an entry, or anything that can write that file, decides
what the rail says.

What a dot there **does** is narrower than what it says: it scrolls. The
label the agent supplied is matched against what is drawn on screen and the
view is moved, so nothing is resolved and no file is read. It is not quite the
silent gesture a scan-placed dot is, though, and the difference is worth
stating: moving a view the agent owns means sending it wheel notches, so while
the agent is reading the mouse the terminal does write to the pty — its own
`CSI <64` reports, at coordinates this app picks, carrying none of the agent's
bytes. What reaches the session is built here, never relayed. Where the agent
is **not** reading the mouse the dot does nothing at all: it sends no notch,
because xterm would answer one on a buffer with no scrollback by typing arrow
keys into the session instead of scrolling it. The transcript's
text reaches the tooltip and the accessible name and stops there, cut to 120
characters in Rust out of a turn cut to 4,000, so both caps hold wherever the
text is drawn.

The honest source for "what did I ask" is the `OSC 777` `prompt_submit` event,
which names each message as the user sends it. Nothing consumes it yet.

## What the session journal keeps, and for how long

Recording a session writes the pty stream verbatim to
`<app data>/journal/<directory>/<tab id>-<started at>.log` — which means it holds whatever
the agent printed, including anything secret that reached the screen. Anything
running as you can read it, this app included: a second agent in another tab
can read what the first one printed, which was previously only in the webview's
memory. Four properties bound it:

- **It is a setting, and it is the user's** — though it currently defaults to
  **on**, and the paste copies below have no switch at all, only the shared
  retention period. `pty_spawn` records only when the caller passes
  `journal: true`, which is that toggle and nothing else. This one is enforced in `pty_spawn` and **is not
  covered by a test**; the three below each have one in `journal_tests.rs`.
- **One session cannot grow without limit.** Past 4 MB the older half is
  dropped, so a tab that prints for a day costs a bounded amount of disk and
  keeps the tail.
- **Records expire.** A sweep at startup deletes anything past the retention
  period, and removes a directory once it holds nothing.
- **A tab id cannot become a path.** Ids are minted by `crypto.randomUUID`, and
  `file_stem` refuses anything carrying a separator, a dot or a non-ASCII
  character — so a crafted id reaches no file but its own. The directory half
  is confined separately, by `key`, which flattens the whole path to one
  component through `sessions::normalize_key` and appends a digest. The digest
  makes a shared folder unlikely rather than impossible — it is an identity,
  not a security boundary, and a collision costs two directories one folder.

Oversized pasted text is written the same way, to
`<app data>/attachments/paste-<ms>.<ext>`, and expires on the same setting.
`attachment_name` builds a bare filename from a timestamp and a sniffed
extension — never from the pasted text — so nothing in the clipboard can decide
where the file lands, and `the_name_is_a_bare_filename` pins it.

Neither refuses a symlink today, which is a **known gap** — listed below.

The journal is never sent anywhere. `journal_read` is the only way to read one
back, and it is confined to the journal root the same way. The sidecar beside
each record holds an agent's own session id, which is read back into an argv
**and** joined into a path — so `is_session_id` accepts only the shape an id
has rather than trusting what another program wrote: ASCII alphanumerics, `-`
and `_`, at most 64 characters, never starting with `-`, and never a Windows
device name.

The leading `-` is the one that alphabet alone does not catch, and it is why
the check is worth reading twice. `--dangerously-skip-permissions` is thirty
characters of ASCII letters and hyphens, so an agent that published it as its
own session id would have the journal's Resume button spawn
`claude --resume --dangerously-skip-permissions` — a flag in front of a
program nobody typed, which is exactly what the table at the top of this file
says must not happen. The device names cover the path half on Windows, where
`CON.jsonl` opens the console rather than a file; `.`, `/`, `\` and `:` are
already outside the alphabet, so `..`, an absolute path and an alternate data
stream cannot be spelled at all.

## What the error log keeps

`diagnostics.rs` writes `muster.log` to the platform's log directory —
`~/Library/Logs/<identifier>/` on macOS — for diagnosing a crash or a freeze
after the fact. It holds a start-up line naming the version and platform, the
app's errors, panics, a page's uncaught errors and the render errors React
caught, with their stacks, every error the interface reports to the user —
a failed hand-off to the OS, such as opening a file, folder, editor or link,
among them — the name of an agent that failed to start or exited
non-zero, and each stall the watchdog saw. It never holds PTY output,
keystrokes, or the arguments or directory a session was started with: a failed
start is logged by its error kind alone, and `portable-pty`'s own logging,
which writes a failed spawn's whole command line and directory, is switched
off. An error message can still name a path, since a failed read reports the
file it failed on — and an agent chooses its own filenames, so `log_write`
indents every line of a message after its first and spells out every other
control character, the Unicode line and paragraph separators and the bidi
controls: a message cannot forge a record of its own, reorder what a line
shows, or carry an escape sequence into a terminal that later shows the file.
It also clips a message to 8,000 characters — after spelling those out, so
the bound is on what is written — and takes from the pages together a burst
of at most 128 KB, refilled continuously at 128 KB a minute, with each line
charged for its prefix too. The file is rotated at 1 MB with one previous file
kept, so it holds at most about 2 MB, and a flood takes minutes to rotate
away the lines from before it. It is never sent anywhere.

The log plugin opens `muster.log` by name, so a link planted there is
followed and appended to. That is the same gap, and dominated the same way, as
the journal paths listed under the known gaps below.

## What the review panel will not do

The panel reads a working tree an agent has been editing, so the file contents
and the filenames in it are attacker-controlled in the sense above. Six
properties hold, and each has a test:

- **Nothing an agent names reaches a session as keystrokes.** A path carrying a
  control byte is never typed: the text goes through bracketed paste, which
  does not strip an end marker embedded in a filename, so such a path would
  leave paste mode and submit whatever followed.
- **A commit id is only an object id.** The history's commits reach git as
  arguments, so one that is not a hex id naming a commit is refused before git
  sees it — never read as an option or a revision expression.
- **A pathspec is literal.** A file named `:setup.sh` or `!notes.md` names
  itself and nothing else, so the diff you are shown is the diff of the file you
  clicked.
- **Nothing is read through a symlink**, including the line count taken for a
  new file, which happens whenever the review drawer is showing the changes,
  and a new file's contents, which the live-edit surfaces read while a tab is
  working.
  The final component is refused by the open itself (`O_NOFOLLOW`, so it cannot
  be raced), and for the reads that
  happen without a click — and every new file's patch, clicked or not — every
  directory between the repository root and the file is checked too — a committed `docs -> ~/.ssh` would otherwise make
  everything under it look repo-relative. The root may itself sit under a link;
  that is not refused, because it is the tree you opened.
- **A document's images stay inside its own folder.** A markdown file cannot
  point at `../../../../Pictures` and have it displayed, and the check is the
  filesystem's rather than the path's spelling — a folder that is a symlink
  resolves to where it really goes before being compared.
- **A diagram cannot navigate the window.** Mermaid's `click` directive becomes
  a real anchor in the SVG and `securityLevel: strict` does not prevent that,
  so the destination is moved to where every other link in a document goes:
  the system browser, never the app's own window — and only for an `http` or
  `https` address.

Rendering a document also loads code — markdown-it, and mermaid with DOMPurify
for a diagram — in response to what a file contains. Markdown is parsed with
raw HTML disabled, links carry no `href` and are handed to the system browser
as a terminal URL is — a web address only: `webHref` refuses `mailto:`,
`tel:` and every other scheme before the opener sees it — and mermaid runs at
`securityLevel: strict`.

## Known gaps

Named rather than hidden, because the code carries the same notes:

- **The shell's reports escape only `\` and `;`.** A `HISTFILE` or a command
  line carrying a BEL ends the sequence early, and whatever follows it is
  parsed as terminal input of its own rather than as part of the value. Both
  values come from inside a session Muster started itself — the variable is
  set by the user's own startup files, the command is what they typed — so
  reaching this needs either write access to those files or a paste carrying
  a control byte, and neither buys more than what that access already gives.
  The value is refused outright if a control byte survives into it.

- **The journal's own reads and writes do not refuse a symlink.** `review.rs`
  and `image.rs` both check `symlink_metadata` before reading, because a
  repository can ship `docs/notes.md -> ~/.ssh/id_ed25519`. Three paths added
  with the session journal do not: `journal.rs`'s retention sweep walks and
  **deletes** through a symlinked directory under the journal root, with no
  click and at every launch; `attach.rs` writes a pasted attachment with
  `fs::write`, which follows a pre-planted link at that name; and
  `sessions.rs`'s `published_session_id` reads `~/.claude/sessions/<pid>.json`
  without the check — twice a second for a session's first 20 seconds, then
  every five, for as long as it has not published an id. All three are dominated by the fact that an agent with a
  pty can run `rm` itself, which is why they are gaps rather than
  vulnerabilities — but the invariant `src-tauri/AGENTS.md` states is not currently kept,
  and the fixes are one `symlink_metadata` call, one `create_new(true)`, and
  one more `symlink_metadata`.
- **The transcript read has no kernel-side no-follow on Windows.** `O_NOFOLLOW`
  closes the gap between `symlink_metadata` and the open on unix; Windows has
  no equivalent flag, so `open_without_following` is a plain open there and the
  check stands alone. The same applies to the skip of a symlinked project
  directory, which is a separate syscall from the open on every host. Both are
  dominated by the fact that the program being defended against is the one that
  wrote the file and can read it itself, which is why these are gaps rather
  than vulnerabilities; closing them properly means a handle-based open
  rejecting reparse points, and `openat`-style relative opens.
- **A paste is not scanned for a bracketed-paste end marker.** `drop_text`
  refuses control bytes in a dropped path for exactly this reason, but text
  reaching `term.paste` is not filtered: xterm wraps it in `ESC[200~`…`ESC[201~`
  by plain concatenation and strips nothing, so a clipboard carrying
  `ESC[201~` ends paste mode early and the rest arrives as typed keys. It
  requires the user to copy hostile content themselves: the app's own routes
  onto the clipboard are filtered — **Copy path** refuses a path carrying a
  control byte, and an `OSC 52` write refuses one carrying any but a tab or a
  line break — and a copy off the grid cannot carry one, since the terminal's
  buffer holds no control characters. So neither a filename nor a session's
  output can put one there.

- **Unsigned binaries.** No Apple Developer membership and no Windows
  certificate, so macOS builds are ad-hoc signed and Windows builds are
  unsigned. Every release is built in public by GitHub Actions from the tag it
  claims to be; that provenance is what stands in for a signature.
- **The font picker parses every installed font.** Opening it runs
  `font_families`, which loads one face per installed family through CoreText,
  DirectWrite or FreeType — in this process, the one that owns every PTY.
  `~/Library/Fonts` and `~/.local/share/fonts` are writable by anything running
  as you, and on Linux `~/.config/fontconfig/fonts.conf` can point the scan
  somewhere else again, so the bytes being parsed are not confined to the
  directory you opened. It is gated on the click that opens the picker rather
  than run at launch, and `panic = "abort"` in the release profile means a
  malformed font aborts instead of falling back to the built-in list.
- **`create_directory` is unscoped.** It creates any directory you confirm.
  Dominated by the PTY for any attacker who already has webview execution.
- **The review panel's readers are unscoped too.** `read_text_file`,
  `list_directory`, `git_file_diff` and `git_file_log` take the path they are
  given. Confinement lives at the callers that act without a click — a
  markdown image, a new file's line count — rather than in the commands,
  because the file tree and the image preview both legitimately point wherever
  you pointed them. Same
  reasoning as `create_directory`: dominated by the PTY for anyone who already
  has webview execution.
- **Syntax colours are below the contrast bar in a diff.** The dimmest token of
  the bundled theme measures 2.43:1 against the added-line tint, where WCAG AA
  asks 4.5:1. An accessibility gap rather than a security one, recorded here
  because it is measured and unfixed.

## Out of scope

- Vulnerabilities in the agent CLIs themselves — report those to their projects.
- A hostile local user, or malware already running as you.
- The Gatekeeper and SmartScreen warnings; those are the unsigned builds above.
