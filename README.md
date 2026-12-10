<img src="src-tauri/icons/icon.png" alt="" width="112" align="right">

# Muster

**English** · [繁體中文](README.zh-TW.md) · [简体中文](README.zh-CN.md) · [日本語](README.ja.md)

**A terminal built for AI agent CLIs.**

![Muster on macOS: Claude Code in a tab, reporting the function and tests it just added to a small project](docs/agent.jpg)

`claude`, `codex` and `agy` run exactly as they do in your usual terminal — a
real PTY, full TUI, colours, keyboard and all. What Muster adds is the part a
terminal has no way to know: which agent a tab is running, whether it has a
conversation worth resuming, when it has stopped and wants you back, and what it
did to your working tree while you were reading another tab.

Tabs are not the point — Windows Terminal and PowerShell have had those for
years. The point is that Muster knows what is _in_ the tab:

- 🎯 **The launcher asks which agent**, then offers New, Continue or Resume — and
  greys out the ones that would fail, because it checks for a recorded
  conversation in that directory first instead of letting the CLI print
  `No conversation found to continue`. Where it can read the agent's own store
  — Claude Code today — Resume lists the conversations on the page, each under
  what you first asked it, so picking one is a click rather than a session
  spent inside the CLI's own picker.
- 🧹 **Agent session markers are stripped from every tab**, so an agent launched
  from inside another agent still records its own transcript. Without that,
  `--continue` later finds nothing.
- 🐚 **Sessions run through a login shell**, so a CLI installed by your own profile
  — mise, nvm, `~/.local/bin` — is found. A GUI app otherwise inherits a bare
  `PATH` and none of them exist. Quit an agent on macOS, Linux or WSL and the
  tab hands you that shell, in the same directory, as quitting it in any other
  terminal would — with the agent's output still above the prompt in a
  Scrollback tab. The tab then behaves as a shell's: the Clicks/Scrollback
  control and ⟳ go, since they would end it, and with **Shell integration** on
  it gets the copy control and completions a shell tab has. Under Windows
  PowerShell the tab
  ends with the agent.
- 🟠 **Each tab's dot says whether its agent is working** — pulsing while the
  session is still printing, solid once it goes quiet and wants you, and ringed
  in white when what it left on screen is a question or a permission prompt.
  Once the agent exits it becomes a hollow ring — grey after a clean exit, red
  after an error.
  It reads the output itself, so it works for every agent and for a plain
  shell. `⌘J` jumps to the next tab that wants you.
- 🔔 **A finished agent raises a ringed dot on its tab until you look,
  and a desktop notification**
  where the turn is announced — for Claude Code, by a plugin you install —
  because the reason to run several is that you are not watching this one.
- 🌿 **The footer follows the directory and its git state** as the agent changes
  it, and the drawer switches branches without leaving the tab.
- 🔍 **Click a file the agent just changed and its diff opens beside the
  terminal**, syntax-highlighted, with the file tree next to it. Reviewing what
  an agent did is the other half of running one.
- 🖱️ **Paths, URLs and images in the output are clickable.** Agent output is full
  of them, and dropping a file on a tab types its path.

_To muster:_ to assemble a force, and to look it over. The launcher musters an
agent; the status bar and the history drawer are the looking over.

Runs on macOS, Windows and Linux. On Windows a tab can run inside WSL.

## 📦 Install

The download is the whole app on macOS and Linux. On Windows the installer
fetches Microsoft's WebView2 runtime if the machine does not already have it.

After that, Muster checks for its own updates. It asks GitHub for a newer release at launch
and about every six hours. A card in the corner says what it found — "Muster
0.9.3 is available" — and **Update** downloads it while you keep working; then
**Restart now** restarts into it, or **Later** puts the card away in that window
until the next step. On macOS and Linux later means the next time Muster starts.
On Windows, whose installer has to replace the running app, the download waits
in memory and the installer runs on **Restart now**; quit without it and the
next launch offers the update again. The status bar keeps the same two steps,
**Update to 0.9.3** and **Restart to update**, after the card is gone. A restart
ends every running session, so it never happens on its own, and it asks first
when sessions are running. The package is signed, and Muster refuses one whose
signature does not match the key built into it. Settings → General → **Updates**
turns the check off or runs it now. The package-manager commands below still
work too.

### 🍎 macOS

#### Install

```bash
brew install --cask ronny1020/tap/muster && xattr -cr /Applications/Muster.app
```

Run it as one line. It adds the tap, installs the app, and clears the quarantine
attribute that would otherwise stop macOS from opening it. Then launch Muster
from Applications.

Or take the `.dmg` from the
[Releases page](https://github.com/ronny1020/muster/releases): drag it to
Applications, then run the same `xattr -cr /Applications/Muster.app`, or
right-click → _Open_ the first time.

#### Update

**Update to …** in the status bar is the short way, and needs no `xattr`: the
app downloads the update itself, so macOS never quarantines it. Or through
Homebrew:

```bash
brew update && brew upgrade --cask muster && xattr -cr /Applications/Muster.app
```

`brew update` is what refreshes the tap; without it Homebrew compares against
the version it last saw and reports nothing to do. The `xattr -cr` is needed
again for the same reason as on install: the upgrade puts down a fresh
quarantined copy. Name the cask as above: a plain `brew upgrade` skips Muster,
which updates itself, and 0.9.2 and earlier have no **Update to …** of their
own, so this command is how they move to a version that does.

**macOS will ask for folder permissions again afterwards, and that is
expected.** The app is ad-hoc signed, so macOS identifies it by the binary's
hash and treats every release as software it has never seen. Grants do not carry
over. See [When a folder cannot be read](#-when-a-folder-cannot-be-read) if you
dismissed the prompt — the answer is remembered, so the app cannot ask twice.

If the upgrade reports that the latest version is already installed when you
expect a newer one, [If something looks wrong](#-if-something-looks-wrong) has
what that means.

#### Remove

```bash
brew uninstall --cask ronny1020/tap/muster
```

Dragging the app to the Trash leaves Homebrew's record of it behind, which then
reports the app as installed when it is not. Add `--zap` to delete your tabs,
settings and session recordings as well.

### 🪟 Windows

#### Install

```powershell
scoop bucket add ronny1020 https://github.com/ronny1020/scoop-bucket
scoop install muster
```

Or run the `_x64-setup.exe` from the
[Releases page](https://github.com/ronny1020/muster/releases). SmartScreen will
call it an unrecognised app: choose **More info → Run anyway**. It installs for
the current user, so no admin prompt.

#### Update

**Update**, then **Restart now**, from the card or the status bar, or through
Scoop:

```powershell
scoop update
scoop update muster
```

`scoop update` on its own refreshes the bucket; the second line is what moves
the app.

Scoop does not see an update made from the app, so `scoop status` may still
name the version it installed until the next `scoop update muster`.

#### Remove

```powershell
scoop uninstall muster
```

An `.exe` install is removed from **Settings → Apps** instead.

### 🐧 Linux

Everything comes from the
[Releases page](https://github.com/ronny1020/muster/releases).

| Format      | Install                                             | Update                   | Remove                   |
| ----------- | --------------------------------------------------- | ------------------------ | ------------------------ |
| `.AppImage` | `chmod +x Muster_*.AppImage && ./Muster_*.AppImage` | overwrite the file       | delete the file          |
| `.deb`      | `sudo apt install ./Muster_*_amd64.deb`             | same command, newer file | `sudo apt remove muster` |
| `.rpm`      | `sudo dnf install ./Muster-*.x86_64.rpm`            | same command, newer file | `sudo dnf remove muster` |

The status bar offers updates on Linux too, but updating from it has not been
tried there yet; the commands above are the tested way.

### ⚠️ Why the warnings

This project has not bought a code-signing certificate — an Apple Developer
membership and a Windows certificate cost real money, and it has no users yet
to justify it. So macOS sees an app that is only ad-hoc signed, and Windows
sees an unsigned installer, and both say so.

On macOS that is also why the install command ends in `xattr -cr`: Homebrew
quarantines every cask it installs, and Gatekeeper refuses to open a quarantined
copy that is not notarized. Homebrew 6 removed the `--no-quarantine` flag that
used to skip the step.

What you get instead of a signature: every binary is built in public by GitHub
Actions from the tag it claims to be, in a workflow you can read
([`.github/workflows/release.yml`](.github/workflows/release.yml)). The Homebrew
and Scoop routes additionally verify a checksum recorded in their manifests.

### 🕶️ Privacy

Muster makes three kinds of network request of its own. One is the hover
preview: resting the pointer on a web link fetches that page, and the image it
names — any address the link names, `localhost` included. A Stack Exchange
question is asked of `api.stackexchange.com` instead, and its site's icon of
`cdn.sstatic.net`. A link you click opens in your browser, which makes that
request. It has no telemetry and no accounts — it reads your filesystem and git
state, and runs the CLIs you point it at, locally. Those CLIs do talk to their
own providers, on their own terms, exactly as they would in your usual terminal.
The drawers' **Pull** and **Push** run your own `git` against your own remote,
and only when you press them. **Pull request in the footer** has your own `gh`
ask GitHub about the branch of the tab on screen once a minute — a request made
with no gesture at all. It is on by default, shows nothing without `gh` and a
working GitHub login, sends nothing until `gh` holds a login — an expired one is
still tried — and is turned off in Settings. The second is **Without gh, ask
GitHub directly**, off by default: with it on and `gh` missing or signed out,
Muster itself asks `api.github.com` about a pushed branch of a github.com
repository, with no login and no gesture, keeping each answer five minutes. A
private repository's name and branch are sent too, and GitHub answers that there
is no such repository. The third is the update check: at launch and about every
six hours Muster fetches `latest.json` from this project's latest GitHub
release, which tells GitHub nothing beyond the request itself. It downloads an
update only when you click **Update** on the card or **Update to …** in the
status bar, and **Updates** in Settings turns the check off.

The agent CLIs are separate, and Muster deliberately does not bundle them.
Install whichever you use — `claude`, `codex`, `agy` — and check each runs in
your own terminal first; Muster finds them exactly the way your shell does.

Building from source instead is a few commands, and needs a Bun and Rust
toolchain: see [CONTRIBUTING.md](CONTRIBUTING.md).

## 🚀 Using it

![The start screen: a directory, the agent picker, Claude Code's terminal mode, and New session / Continue / Resume… — the last two greyed, since this directory has no conversation yet — and below them the card that opens a plain shell](docs/launcher.jpg)

A new tab opens on a start screen: choose a **directory** (recent ones are one
click away, or browse for it), an **agent** — type to filter the list, since
there are nine of them — and how the session should open. The shell is not
among them; its card sits below the modes. Claude Code also offers **Terminal
mode** there, Scrollback or Clicks, starting on whichever Settings names as the
default. Pick a mode and the terminal takes over the tab.

| Agent       | Command         | New session | Continue          | Pick from past       |
| ----------- | --------------- | ----------- | ----------------- | -------------------- |
| Claude Code | `claude`        | ✓           | most recent       | listed in Muster     |
| Codex       | `codex`         | ✓           | most recent       | its own picker       |
| OpenCode    | `opencode`      | ✓           | most recent       | —                    |
| Gemini CLI  | `gemini`        | ✓           | —                 | —                    |
| Goose       | `goose session` | ✓           | most recent       | —                    |
| OpenClaw    | `openclaw`      | ✓           | —                 | —                    |
| Hermes      | `hermes`        | ✓           | —                 | —                    |
| Aider       | `aider`         | ✓           | —                 | —                    |
| Antigravity | `agy`           | ✓           | last conversation | `/resume` in its TUI |

Two of those command names are shared with unrelated tools — `goose` is also a
database-migration CLI, and `hermes` is React Native's JavaScript engine. Muster
runs whichever one your `PATH` finds first, so if a tab starts the wrong
program, that is why.

A dash under Continue means that CLI documents no flag for it, not that Muster
forgot: a flag a CLI does not have makes it refuse to start, so the mode is
left off rather than guessed at. Several of them keep their own history anyway
and pick it up when you start them.

**Resume** opens the list here instead of in the terminal. Each row is a past
conversation in that directory, newest first, under the first thing you typed
in it — clicking one starts the agent straight into that conversation. The
newest 30 are listed, and a directory with more offers a last row that opens
the CLI's own picker, where the rest still are. This reads the agent's own
store, so it is Claude Code today, and only there does a directory with no
history grey the mode out. Codex still opens its own picker inside the session,
as it always did, and the agents with no Resume column above have no picker to
open.

**Open a plain shell instead** is there for the times you want a plain
terminal in the same window — it takes no flags, because there is no program to
pass them to, which is why it is a card of its own rather than an entry in the
agent list.

**A directory that does not exist yet** is not an error: Muster offers to create
it, parents included, and starts the session there once you confirm. `~` means
home, so `~/code/new-thing` lands where you would expect.

**Extra flags** passes anything else straight through — `--model opus`, say.
Quoted values stay in one piece.

**Tabs keep running while you look at another one.** Nothing restarts and no
scrollback is lost, so leaving an agent to work and coming back later is the
normal way to use this.

**Columns put tabs side by side.** `⌘D`, or `Ctrl+Shift+D`, or the split button
beside `+` splits the window: a new start screen opens in a new column on the
right, in the same directory as the tab you are in, which stays where it is.
Each column has its own strip, so it switches its own tabs, and clicking
anywhere in a column puts the keyboard there. Drag a tab onto another column's
strip to put it there, onto the middle of a column to join it, or onto a
column's left or right edge to open a new column on that side; a highlight
shows where it will land. A tab's right-click menu also has **Move to new
column**. A column closes when its last tab leaves it, and the sessions keep
running through every move. The tab shortcuts work in the column with the
keyboard: `⌘1`–`⌘8` pick its tabs and `⌘9` its last, and previous / next tab
carry on into the neighbouring column at either end. `⌘⌥←` / `⌘⌥→`, or
`Ctrl+Shift+Alt+←` / `→`, move the keyboard straight to the column on the left
or right, stopping at the outermost ones. Drag the line between two
columns to resize them, use the arrow keys on it once it is focused, or
double-click it to make every column the same width again; the widths are
remembered with the tabs. Columns stay equal as you split until one is resized;
after that, a split halves the column it splits. A new column needs room for
about 40 terminal columns, so the split button greys out in a window too narrow
for another.

**Columns side by side in one working tree share their chrome.** One footer runs
under all of them, and one review panel, history drawer and file column open at
their right edge, whichever column you clicked a path in. Clicking in them
leaves the keyboard in the column you were typing in, and sending a path from
them puts it in front of that column's agent. Switch one of them to
a tab elsewhere and it takes its own footer back; the rest keep the file you
had open. A tree split by a column in between shows its panels once, beside the
columns you last worked in.

**The tabs are the title bar.** On macOS they sit inside the system one, behind
the traffic lights; on Windows there is no system title bar at all, and the
minimize, maximize and close buttons are drawn at the right of the strip — so
you get one row of window chrome rather than two stacked. Dragging the strip
moves the window and double-clicking it maximizes, as a title bar should.
Linux keeps its desktop's own decorations above the strip.

## 📊 The status bar

Along the bottom of each tab:

- **The directory**, shortened with `~`. Click it for the file tree — it names
  the tree, so it opens the tree.
- **The branch**, or `detached @ 1a2b3c4` when there is no branch. Click it for
  the history drawer. In a linked worktree it reads `· worktree`, and its
  tooltip names the checkout the worktree belongs to. A worktree nested inside
  the tree, such as `.claude/worktrees/<name>`, is not counted as untracked.
- **`↑2 ↓1`** — commits you have not pushed, and commits waiting to be pulled.
  Click them for the history drawer, which is where commits are.
- **`+3 ~5 ?2 !1`** — staged, modified, untracked and conflicted files, as one
  button. Click it for the review drawer's Changes view, which is where those
  files are. A clean tree just says `clean`, and goes nowhere.
- **`#18`** — the branch's pull request on GitHub, while **Pull request in the
  footer** is on in Settings, as it is by default. Its mark is green while
  open; a draft, a merged or a closed one is grey, purple or red, with
  `draft`, `merged` or `closed` beside the number. A merged one is dropped
  once this clone's branch has commits past it, with a git new enough to know
  `--no-lazy-fetch`; an older one keeps it. A check, a cross or an amber
  dot after it says whether its checks passed, failed or are still running, and
  the tooltip names the repository and says how many, with the review decision.
  Click it to open the pull request in your browser. It is asked of your own
  GitHub CLI, once a minute and only for the tab on screen. It needs the
  [GitHub CLI](https://cli.github.com) installed and signed in with
  `gh auth login`; without either, the chip is not drawn at all, unless
  **Without gh, ask GitHub directly** is on, which covers a pushed branch of a
  public github.com repository without them — refreshed every five minutes
  rather than every minute, and without the review decision.
- **`src/auth.ts also in …`** — a file another tab is changing at the same time.
  See "When two tabs touch one file".
- **Clicks / Scrollback** — two buttons with the tab's own mode held down.
  Press the other one to switch. See "Jumping back to what you asked".
- **The Earlier sessions button** — conversations recorded in this directory,
  with a way back into one. See "Earlier sessions".
- **Open in …** — opens the current directory in your editor. It finds whichever
  of VS Code (including Insiders), Cursor, Antigravity IDE, Windsurf, Zed,
  Sublime Text, the JetBrains IDEs, VSCodium, Neovim or Vim you have, and
  Settings picks between them. On macOS an installed editor is found even
  without its shell command — VS Code's `code` only exists if you ran "Shell
  Command: Install 'code' command" from its palette, and most people never
  have.
- **Update to … / Restart to update** — a newer Muster, when there is one. See
  "Install".
- **The gear**, at the far right, opens Settings. The bar is there on every
  tab, including one that has not launched anything yet, so the gear always is
  too.

Each of those names what it shows rather than toggling something: clicking the
directory while the tree is already up closes the drawer, but clicking the
change counts switches it to Changes instead. The drawer remembers which view
you left it on.

Quitting with an agent still working asks first, and says how many sessions are
running — then ends them, and anything they started, rather than leaving a dev
server behind.

Tabs come back when you reopen the app: each one returns as a launcher with its
directory and agent already chosen, one click from going. The session itself is
not resumed — that would restart the agent mid-thought. Where the tab's own
conversation can still be found, **Pick up where this tab left off** reopens
exactly that one — not the newest in the folder, which with two tabs there is
often the other tab's. That needs a recording of the tab (**Record what sessions print**
in settings) and an agent that publishes its conversation id, which today is
Claude Code; elsewhere `Continue` is right there. The same button is on a tab's
start screen after its session ends.

`cd` somewhere else in the terminal and all of it follows you. Not on Windows,
which offers no way to read another process's directory: a tab there stays on
the folder it started in, and the tooltip says so.

## 🖱️ Clicking things in the output

Agents print paths and URLs constantly, and all of them are live: a click opens
one. Hovering a web link — a URL, or a hyperlink an agent drew — shows where it
goes, and which click opens it, at the tab's bottom-left corner, along with the
page's title, summary and picture, and "Loading preview…" until they arrive. The click
never waits for the preview. While the program in a tab is reading the mouse — a
Clicks tab's agent, or `vim` or `tmux` with the mouse on — it takes the plain
click, so a link opens on **⌘-click** (**Ctrl-click** on Windows and Linux)
there instead. Paths and plain URLs are not
underlined there; a hyperlink the agent drew still is:

| You click                                                      | Muster does                                                                                                      |
| -------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| A file the agent changed — `src/features/review/model/diff.ts` | Opens its diff in the review panel, scrolled to the line if the output named one                                 |
| An image path it has not changed — `/tmp/shot.png`             | Opens it in a preview overlay                                                                                    |
| An unchanged file inside the session's directory               | Opens it in the file column beside the terminal, so reading it does not take you out of the tab                  |
| Any other path — `src/entities/tab/model/deck.ts:187`          | Opens it in your editor; VS Code, Cursor, Antigravity IDE, Windsurf, VSCodium and Insiders also jump to the line |
| A URL                                                          | Opens it in your browser — `http` and `https` only; `mailto:`, `tel:` and other schemes are refused              |

The rows are in the order Muster asks the questions: a path that names a changed
file opens as a diff before anything else is considered, so an image the agent
has just added opens in the review column as a picture rather than in the
overlay. An image is asked about before the file column is considered, so one
inside the session's directory still opens in the overlay rather than as text.

Paths resolve against the tab's current directory, so `src/app/App.tsx` works as
well as an absolute path, and `~` means home. A path is underlined only when it
carries both a separator and a file extension: without the separator every
sentence mentioning `package.json` would light up, and without the extension so
would every directory an agent names in passing. The cost is that a file with
no extension — `scripts/build`, `.github/CODEOWNERS` — is not underlined
either.

Tools that emit images as terminal escape sequences work too: Sixel and
iTerm2's inline-image protocol are both supported, so `imgcat`, `chafa
--format=sixel` and `timg` render in place.

A link an agent drew as a hyperlink — Claude Code's `#604` pull-request links,
or a long URL it breaks across rows — opens the `http` or `https` address it
carries rather than the text on screen, so the page that opens is not always
the one the text names. The corner label shows the real host in full, then the
address, while you hover it — read that, not the text, as you would a link in
an email.

## 🪣 Dropping files in

Drag a file onto a tab and its path is typed at the prompt, quoted, with a space
after it — the way terminals have handled a dropped file for thirty years, and
the shortest route from "that file" to a prompt that needs it. Drop several and
you get several arguments.

The quoting matches the shell the tab is running, and a file dropped on a WSL
tab arrives as the path the distro can open — `/mnt/c/…`, not `C:\…`.

## 🔍 Reviewing what changed

![Claude Code's tab beside the review drawer: the changed files on the right, and one file's diff, syntax-highlighted, between them](docs/review.jpg)

`⌘G`, or `Ctrl+Shift+G`, opens the review drawer on the right. It is a
navigator, in three views over the same directory — two with **Activity**
switched off — with commit, pull and push
under the first:

**Changes** lists every file that differs, with its status letter and line
counts. The **vs** picker compares against a branch instead of your uncommitted
state, and it compares against the point the two branches diverged — so the
base branch's own later commits never read as your work. Files the agent has
only just written are in the list too; git has not seen them yet, but they are
the change you most want to read.

**Files** is the working directory's structure, a folder at a time. Dotfiles are
left out until you press **Hidden files**, which is also where `.github/` went.
Anything a `.gitignore` matches is dimmed rather than hidden — a `dist/` you have just
built is something you go looking for, and it should not read as part of the
work. **Right-click any row** — file or folder — for a menu: reveal it in Finder,
Explorer or your file manager, copy its path, or copy it relative to the
directory. The Menu key and `⇧F10` open the same menu from the keyboard, and
the arrows walk it.

**Activity** is a timeline of the edits in the tab's working tree, newest
first: when, which
file, and how many lines. Open an entry to see the lines that one edit wrote —
not the file's whole diff, which is a click further.

While an agent works, its edits show as they land. A card slides in over the
terminal's top-right corner for each file it touches, with the file's name,
`+N −M` and the first lines it wrote; hover to hold it, click it for the diff
(or the file, for an edit that took it back to its last commit). When more
land than fit, they fold into one card counting the files and lines, which
opens the Activity view — or the newest edit's diff, with Activity off.
In Changes and Files, the row of a file just edited flashes — in Files with
the edit's `+N −M` beside it — and a closed folder flashes for the file inside
it. A
second edit to a file that was already changed shows only its own lines,
where the earlier ones are known; otherwise it shows its counts. The tree is
read while the tab is working, and what it shows is the working tree's, not
the agent's — a file you save in your own editor shows too, by the time the
tab next works, and a commit shows nothing. Each of the three can be turned off under **Live
edits** in Settings. With the Warp plugin for Claude Code installed, a card
appears the moment an editing tool (Edit, Write) finishes; any other edit,
such as one made through a shell command, within one status refresh.

Picking anything from any view opens it in a **column between the terminal
and the drawer** — never over the terminal, because reading what an agent
changed and typing the next instruction are the same activity. A changed file
opens as a diff: two line-number gutters, added and removed lines tinted,
syntax highlighted by [Shiki](https://shiki.style), `context` widening the
unchanged lines around each hunk to twelve or to the whole file. It is set in
the terminal's own font, size, line height and text width — whatever you chose
for reading code is what a diff is worth reading in. A file from the
tree opens as itself. Either way **Wrap** controls long lines — and breaks
inside a word when a word is the long line, so a minified bundle or a base64
blob folds into the column instead of scrolling it sideways — **clicking a line
number opens that line in your editor**, and Escape closes the column.

Images show as pictures — on a checkered ground, so a transparent logo is not
invisible — which is also what a changed image shows instead of "binary file".

**A CSV or TSV file opens as a table** when you pick it from the tree: the
first row is the header, and a quoted comma or line break stays inside its
cell. From the Changes list it opens as its diff, with the same **Preview**
switch markdown has. A table shows at most 60,000 cells, 500 columns of a row
and 2,000 characters of a cell, and says so under the table when it cuts one
short.

**Select lines in a diff or a file, then press the send button** in the
column's header, and `path:12-30` is typed into the session — the file the
agent needs and the lines you mean, without retyping either. With nothing
selected it types the path alone, and so does a rendered table or document,
whose rows are not lines of the file. Code in the column selects and copies
like any text; the line numbers stay out of a copy.

Two limits worth knowing before they surprise you: a file or diff longer than
5,000 rows — and a list of changed files longer than 5,000 files — is cut with
a line saying how many there were, because drawing a quarter of a million
elements locks the window; and a symlink is not read
through, so a linked file shows a refusal rather than its target. **Re-read**
refreshes Changes and Files, the file tree included.

**Markdown you opened from the tree opens rendered**: headings, tables, lists
and quotes, fenced code highlighted by Shiki, and ```mermaid diagrams drawn as
diagrams. A markdown file opened from the Changes list opens as its diff — you
asked to see a change — and the header's button switches between them, and says
where it goes: **Preview** to render, **Raw** or **Diff** to come back. Agents write a lot of markdown, and reading the source of a
nested table is not reading the document. Nothing in a document can act on its
own: its own HTML is escaped, links open in your browser, as the terminal's URLs
do — with the URL in a tooltip, so you read it before you commit to it — and images are read off disk rather than fetched, from inside
the document's own folder only. One pointing outside says so instead of
loading.

**Drag any panel's left edge** to resize it; double-click the edge to put it
back, Escape mid-drag cancels, and the width is remembered for next time. The
history drawer resizes the same way. All three can be open at once, and the
terminal keeps a column of its own however wide you drag them.

**Commit, pull and push** sit under the Changes list. Type a message and press
the commit button — or `⌘Enter`, `Ctrl+Enter` elsewhere. With nothing staged it
commits every uncommitted change, new files included, and reads **Commit all**;
if you staged part of it in the terminal it commits only that, and says how
many files. The **vs** picker changes only what the list compares against,
never what a commit takes. If the commit fails — a hook refused it, say — what
the button staged is unstaged again, so the next try picks up your fix. On a
detached head it warns that the commit will belong to no branch, and lets you
go ahead — a rebase stopped for an edit is detached too.

**Pull** only fast-forwards, so it never leaves a half-finished merge in a tree
an agent is working in, and shows how many commits you are behind; it is greyed
out on a branch with no upstream. **Push** shows how many are waiting to go. It
reads **Publish** instead on a branch with no upstream, or one tracking a branch
of another name — which is what `git checkout -b fix origin/main` makes — and
pushes it under its own name and tracks that, rather than onto `main`. It goes
where `git push` itself would send it: your `pushRemote` or `remote.pushDefault`
if you set one, otherwise the remote it tracks — or the repository's only
remote, whatever it is called. A fork workflow publishes to your fork and leaves
the branch tracking the repository you pull from, and from then on the button
reads **Push**, counting what the fork has not got yet. Neither works on a
detached head. The history drawer has the same Pull and Push.

While git runs, **Cancel** stops it and whatever it started — a hook, `ssh` —
including a branch switch from the history drawer. If git had already done its
work — it commits before `post-commit` runs and switches before
`post-checkout` does — the drawer says so instead of "Cancelled.". Stopping a
switch or a pull while it is writing files can leave the tree half-updated,
which then shows as changes; cancel those only when they are stuck. When git
refuses — a hook failed, the remote moved, a credential is missing — the drawer
shows git's own message. Hooks and credential helpers see the `PATH` your login
shell sets up, as in a terminal; it is read the first time you press one of
these, and read again a minute later if that failed. On macOS and Linux git is
never given a terminal to prompt on, so a missing credential fails rather than
waits — except gpg's pinentry, which gpg-agent opens itself and which waits for
an answer as it would anywhere else. Cancel is the way out of that.

Nothing else in the drawer or the column writes: nothing is staged except by
**Commit all**, and there is no discarding and no editing — the agent in the tab is what edits files, and a
second editable copy of a file being rewritten underneath you is a merge
conflict waiting to happen. What it offers instead is a way to type the file's
path into the session — the fastest way to say "look at this one again": the
drawer's button types the path, and the column's types it with the lines you
selected — plus copy-path and open-in-editor.

## 🌿 History and branches

Click the branch name, or press the history shortcut, for a drawer on the right
listing that directory's commits — subject, branch and tag badges, short sha,
author and age. A dot marks commits that are not on the remote yet. It reloads
when the directory or branch changes, and there is a refresh button for when you
want it sooner.

**Click a commit** to list the files it changed, and click one of those for
that commit's diff in the column, with its short sha beside the file name. The
column's **history** button does the same from the other side: it lists the
commits that changed the file you are reading, following it across renames,
and stays open while you step through them. A commit's diff has no editor link,
no rendered preview, and nothing to send or copy, because its lines are that
commit's, not the file's on disk.

**Switch** in the same drawer lists branches instead, most recently committed to
first, with a filter box. Pick one and it checks out. Branches only a remote has
are listed too, marked `remote`; picking one starts a local branch from it. A
branch another worktree has checked out is marked `in a worktree` and cannot be
picked, because git keeps a branch to one worktree; the row shows where.

If the tree has uncommitted work the drawer says so before you pick, because a
checkout can fail on it — though only when the two branches differ in the files
you have touched, so it does not stop you trying. When git refuses, it names the
files in the way and the drawer shows that as it came.

**Pull** and **Push** sit under the drawer's header, the same two buttons the
review drawer has — which is where the status bar's `↑` and `↓` counts lead.
Switching runs `git switch`, which needs git 2.23 or later: given a name that
is no longer a branch, it refuses, where `git checkout` would take the name for
a folder and restore it over your unsaved work.

## 📍 Jumping back to what you asked

Your messages are marked twice, because the two marks answer different
questions.

On the scrollbar itself, a small mark sits at each message's **real** position
in the session — the same idea as the coloured marks VS Code puts on its
scrollbar. Down the right edge, a column of dots is spaced **evenly** instead,
one per message, oldest at the top: a long session would otherwise stack every
proportional mark into the same few pixels. The dot you are currently inside is
filled rather than outlined.

Click a dot to jump to that message. The `↑` and `↓` buttons in the bottom-right
corner step through the same list, and past the last message in either direction
they carry on to the end or the top of the scrollback. In a clickable tab there
is no scrollback to carry on into, so they stop at the oldest and newest message
instead.

The `⟳` beside them redraws the conversation. Resizing the window — or opening a
panel, or dragging the line between two columns — changes how many columns the terminal has, and an agent's own frames
cannot be re-wrapped to fit: rather than show you the offset blocks that makes,
Muster drops the history and this button asks the agent to print it again at the
new width. Anything written after the resize is kept and marked as usual; only
what came before is reprinted.

It is not on every tab. Shell tabs are left alone — their output wraps like
ordinary text, so it survives a resize — and they have no conversation to
reopen. Nor is it on a tab whose agent has handed it back to your shell, or on
a tab whose terminal is holding a single screen, which a
clickable tab usually is — there is no history for a resize to ruin. "Usually"
because the button follows the buffer rather than the mode: a CLI that has
turned its own fullscreen renderer off runs in the ordinary one and builds real
history, and the `⟳` comes back with it. And not on a tab in a directory where
the agent has recorded nothing yet, since there would be nothing to print
again.

The dots are found by how your prompt was drawn rather than by what it says — a
tinted block of cells — so they work for any CLI that renders a prompt that way,
without Muster knowing anything about it. Worth knowing:

- **A plain shell contributes nothing.** A default `bash` or `zsh` prompt carries
  no tint, so there is nothing to find. Anything else that tints its first few
  columns — a diff gutter, a coloured log — can be marked instead, so treat a
  dot as "something was highlighted here", not as proof you typed it.
- **Only the most recent dozen are shown**, and only what is still in the
  scrollback.
- **In a clickable tab the dots come from the agent, not from the screen.** A
  full-screen TUI draws into the alternate screen buffer — one screen tall, no
  history — so there is nothing on screen for the dots to read. Muster reads
  Claude Code's own transcript instead, which is the better source: every
  message you typed, including the ones a `--continue` printed before the tab
  existed. Clicking a dot scrolls the agent's view back to that message: it
  sends the wheel and watches for the text, and gives up quickly if the view
  will not move — which it does not while the agent is still printing.
  Finding the transcript needs the session record, so turning **Record what
  sessions print** off takes the dots in a clickable tab with it.
- **A clickable tab has no scrollbar**, and cannot have a real one: the
  terminal holds a single screen there and the agent holds the history, which
  it never reports the position of. The dots are how you get back to a place
  in it, and the wheel still scrolls the agent's own view. A tab in
  **Scrollback** has the terminal's own bar, with the message and file marks
  on it.
- **A tab starts in Scrollback**, where the terminal keeps the history itself
  — that is what the scrollbar and its marks, the find bar and the width
  repair all read, and what every agent other than Claude Code needs for dots
  at all. The **Clicks / Scrollback** control at the right of the status bar
  switches a tab to the mode where the agent takes the mouse, and the start
  screen offers the same choice per launch. It appears once the agent has
  recorded a conversation in this directory — with none, `--continue` finds
  nothing and the agent exits straight to your shell — in a Windows PowerShell
  tab, the session ends — rather than changing mode. It reopens that
  directory's most recent conversation, which in a second tab on the same
  directory may not be the one that tab was running. Switching
  reopens the conversation with `--continue` so nothing is lost, and Settings
  chooses which mode new tabs open in. The switch carries the conversation,
  not the command line: extra flags the session was started with are not
  replayed, the same as the ⟳ button beside the step arrows. In a clickable
  session the agent is taking the mouse, so selecting output to copy it needs
  **Option-drag** on macOS and **Shift-drag** elsewhere; block selection works
  as usual in a Scrollback tab. What you select in the agent's own view is
  copied by the agent, and lands on your clipboard as well.

  Clicks mode only gets out of the way. Claude Code still picks its own
  renderer and reports the mouse from the fullscreen one alone — and it turns
  that renderer off by itself after it fails to start, which nothing Muster
  sets can undo. So if a click does nothing in a Clicks tab, run
  `/tui fullscreen` in that session.

## 🗂 Knowing where you are in the output

Scroll back through a long session and a label rides up the scrollbar naming
the file the output around you is about — the nearest `Updated …` or
`Created …` line the agent printed above what is on screen. It sits at the height the scrollbar
thumb does, so the bar says how far back you are and the label says what you
are looking at. It steps aside near the bottom, where the `↑`/`↓` buttons are.

Click the label to open that file in the reader beside the terminal.

Every file the session named is also marked on the scrollbar itself, in grey,
beside the marks for your own messages, which are in the colour of the agent
you sent them to — so one glance says where the
work happened. Each mark is as tall as the output that touched the file, and
takes only the left edge of the bar, so the two kinds stay apart by shape as
well as by colour.

The review panels mark their own scrollbars too: open a changed file and the
edits show as green and red bands down the bar, with a green bar beside each
changed line in the gutter, so a long file with three changed lines does not
have to be scrolled to find them.

It reads the output rather than the code, so it needs no index and no
configuration — and it shows nothing when the agent has not named a file.

## 🔎 Searching the scrollback

`⌘F`, or `Ctrl+Shift+F`, opens a find bar over the terminal. Type to jump to
the first match as you go; Enter and `⇧Enter` walk the rest, the count reads
`3 of 17`, and Escape closes it and hands the keyboard back to the agent.
Matches are highlighted in the grid and marked down the scrollbar, so a match
far above the fold is still findable.

Agents print hundreds of lines and the interesting error is always the one that
has scrolled away.

## 📋 Pasting something large

Paste a 2,000-line log or a long diff into a session and it arrives as 2,000
lines of keystrokes for the agent's own editor to reflow — which is why the
agent CLIs collapse a big paste to a placeholder you cannot open afterwards.
Muster writes it to a file instead and types the path, so the agent reads it
with a file tool and it is still there later. Anything under 5,000 characters
pastes exactly as before.

The files sit beside the session records and expire with them — not in the
system temp directory, which the OS can clear before the agent reads the path,
and not in your repository, where they would show up as changes the agent did
not make.

## ⚠️ When two tabs touch one file

Run two agents on one repository — two worktrees, two branches — and the first
you hear of them editing the same file is usually a merge conflict, after both
have already produced diffs that cannot both apply. Muster owns every tab, so it
can see it happening: the status bar names the file and which other tab has it.

Tabs in the _same_ directory are left alone. They are one working tree, so they
share every file by definition, and a warning that is always on is one nobody
reads.

## 📼 Earlier sessions

A terminal's scrollback dies with the window, and the agent CLIs keep their
conversations behind their own pickers — so "what was I doing in this folder
yesterday" means leaving the tab to go and look. Muster records each session as
it runs, so the **Earlier sessions** button in the status bar lists what has
happened in this directory: which agent, how long ago it last printed, and how
much it said. One row per run, including runs of the tab you are in.

Where the agent published an id for the conversation, the row offers **Resume
in this tab** — it ends whatever is running there and reopens that conversation
in place, using the agent's own resume flag. Claude Code publishes one; the
others do not, and their rows say so rather than offering a button that would
quietly start something new.

The button is there whenever a directory is: while a session runs, and on a
restored or just-ended tab before the next one starts.

A tab with a session also gets **New session here** at the top of the drawer,
which ends whatever is still running and hands the tab back its start screen
with the
directory and agent still filled in — the other half of the question the list
asks. A tab that has not started anything yet is already looking at that
screen, so it is not offered there.

The records are verbatim, so they hold whatever the agent printed — including
anything secret that reached the screen, and anything running as you can read
them. Recording is a setting, each session is capped at 4 MB with the tail
kept, and records are deleted after the retention period you set. Nothing is
ever sent anywhere, and nothing currently displays a record's contents — the
list is built from each file's size and age.

## 🪟 Windows, where you left them

Muster remembers each window's size, position and whether it was maximised,
and the tabs in it, so a restart reopens the windows you were using rather
than one default one.

Drag a tab off the strip and let go outside the window or over its own column to
give it a window of its own, as in Chrome — except on its column's edge, which
opens a new column when the tab shares its column and one fits — or over another
window's tabs to move it there; right-click a tab and choose **Move to new
window** for the same without the drag. A label follows the pointer saying where
the tab will go, and the window it will join marks the spot in its tab strip.
Dragging a window's only tab moves the whole window. On Wayland, which does not
tell an app where the cursor or its windows are, a dragged tab can still get a
window of its own, but there is no label, a lone tab does not carry its window,
and a tab cannot be dropped onto another window's tabs. A running agent or shell
moves with everything on its screen and keeps running — nothing restarts.
Closing a tab that is a window's last closes the window, as in Chrome; closing
the last window quits. Either asks first if a session in that window is still
running. A window closed while others stay open takes its tabs with it.
Right-click a tab and choose **Close other tabs** to close the rest of its
column, or **Close all tabs** to close the whole column — in a window with one
column, that starts over from one fresh start screen. Closing tabs in any way —
these, **Close tab**, the tab's ×, a middle-click or the shortcut — asks first
if one of them still has a session running.

Launching it twice focuses the window you already have instead of opening a
second copy — which matters because two copies would restore the same tabs,
start their own sessions for all of them, and record over each other. And
`muster ~/some/project` from a shell, with the app already open, opens a tab
ready to start in that directory. It is left ready rather than started: asking
for a folder is not asking for an agent to be running in it.

## 🐚 Just a shell

The start screen lists the agents; below the mode buttons sits **Open a plain
shell instead**, a card of its own, because the shell is not one of them — no
flags, no modes, nothing to resume. Minimising the window on macOS and clicking
the Dock icon brings it back; closing the last window quits the app.

A **zsh or bash** tab gets two things an agent tab has no use for. Two
characters in, the past commands that begin the same way appear under the
cursor, newest first — the top one is also drawn ahead of the cursor in grey.
`→` takes that one, `↓` walks the list and `↑` walks back up it, Enter fills
the chosen line in without running it, and Escape puts the list away. `↑` at
an untouched prompt is still the shell's own history, and a key with a
modifier on it — `⌥→` to move a word, `⇧Enter` for a newline — always reaches
the shell, so nothing you already do changes. They come from what this session has already run, newest first, and then from
the shell's own history file — which it tells the app about, so a `HISTFILE`
you moved is the one that is read. A command you ran a minute ago is suggested
before anything in the file, which is where it would not appear until the
shell exits.

Hover a finished command and **Copy output** appears at the right of its first
line: one click puts everything it printed on the clipboard, without selecting
anything. `⌘⇧O` (`Ctrl+Shift+O`) does the same for the last command that
finished.

Both need the app to know where one command ends and the next begins, which is
what **Shell integration** in Settings turns on: it starts the next shell tab
— and the shell an agent tab hands you when the agent exits — with a startup
file of Muster's own that reports those places. Only zsh and
bash have one, and only on the host, so a PowerShell, fish or WSL tab reports
nothing and gets neither surface. Nothing about your own configuration
changes — the file sources yours first and then adds the marks.

## 🚫 When a folder cannot be read

Start a session in a folder the app is not allowed to list and it says so,
rather than letting the shell fail with `brew`, `mise` and the agent all
complaining separately about a directory that "does not exist". It warns and
then gets out of the way: click the same button a second time and the session
starts there regardless, because a folder you cannot list is not always a
folder you cannot work in.

On macOS this is the usual cause: `~/Documents`, `~/Desktop` and `~/Downloads`
need your permission, and **the answer is remembered** — so if you dismiss the
prompt with "Don't Allow", trying again cannot bring it back. Muster says that
and offers a button straight to Privacy settings, where you switch it back on.
Because the app is not signed with a Developer ID, macOS treats each new version
as different software, so it asks again after an update.

On Windows the folder is refused by its own permissions, or by Controlled folder
access if it sits under Documents, Desktop or Pictures. On Linux it is file
permissions, or a Flatpak or Snap sandbox.

## 🔔 Notifications

When an agent finishes a turn and hands control back, that is the moment you
hear about:

- the tab's dot gains a ring until you look at that tab, and
- a desktop notification names the agent and the tab, and quotes its closing
  words where the agent published them.

When an agent stops to ask — a permission prompt, a question, a trust dialog —
the dot is ringed in white instead, for as long as the question is on screen,
and the notification says it needs your answer. That is read off the bottom of
the screen, so it needs no plugin. It has rules for Claude Code, Codex,
Gemini CLI, OpenCode, Hermes, Antigravity and aider, though only Claude Code's
have been checked against a real session. A prompt it has no rule for reads as an ordinary finished turn rather than a false alarm. `⌘J`
(`Ctrl+Shift+J` elsewhere) moves to the next tab in the window asking you
something, then to the next one with an unread turn.

Agents announce that moment two different ways — some ring the terminal bell,
others broadcast a structured event instead — and both are read. The bell needs
nothing. The structured event Claude Code sessions use comes from a hook plugin
you install into that CLI, so a session without one still shows a solid
"waiting" dot and the status bar, but no ring and no notification. A turn that
ends in an API error — a rate limit, an overload — is announced the same way as
one that finished, except that its card says it failed. A Claude Code turn
that starts subagents or background shells and ends waiting on them is not
announced: each one wakes the agent when it finishes, and the turn that ends
with none left is the one you hear about. An answer that leaves the
same background work running as the turn before — a dev server, say — is
still announced, though the turn that started that server is not.

Nothing fires while you are already looking at that tab, and a turn announced
two ways becomes a single notification. On macOS, Linux and WSL an agent that
exits hands its tab to your shell rather than ending it, and says so in a
notification of its own, with the exit code when it failed. A session that ends
is announced the same way — the shell a tab was handed to, or under Windows
PowerShell the agent itself. All of it is adjustable, including off.

### Cards for other tabs

News from your tabs — mostly the ones you are not looking at — appears as a
card in the top-right corner of the one you are (unless that is the settings
tab, where they wait until you leave): another tab asking you something,
finishing its turn, failing a turn or ending, committing, or hitting a merge
conflict; two tabs starting to change the same file; a shell command of ten
seconds or more ending, with its exit code; and a commit, pull or push that
failed while its drawer was not in front of you. Click a card to go to that
tab — and to the command's output, its history or its changes, where that is
the news. A question comes first, then anything blocked or broken — an agent
that stopped, a failed git write, an overlap — and these stay until you
dismiss them: a question also goes once it is answered, a stopped agent when
you go to its tab or, for a failed turn, when that tab finishes its next one,
and an overlap once it ends. A failed git write stays until dismissed. The
rest fade, and none moves while the pointer is over the corner.
**Cards for other tabs** in Settings turns them off.

## ⚙️ Settings

Press the settings shortcut or click the gear at the right of the status bar.
Settings open as a tab, and changes take effect immediately — including in
terminals that are already running. Three are read when a session starts
instead, so they reach the next session rather than the ones already going:
**Record what sessions print**, **Shell integration**, and **Default terminal
mode** — for which the status bar's
Clicks / Scrollback control is the way to change a tab that is already open.

- **General** — the **Language**: English (US or UK), 繁體中文, 简体中文 or
  日本語. _Match system_, the default, follows the first of your OS's preferred
  languages that Muster speaks, and American English otherwise. Switching never restarts a
  session. **Updates** shows the version you are on, checks by hand, and turns
  the automatic check off.
- **New tabs** — which agent and directory to start on, and the **Terminal
  mode** a tab opens in: _Clicks_, which hands the mouse to Claude Code's own
  prompts, subagents and shells and reads the dots from its transcript, or
  _Scrollback_, which keeps the terminal's own history so the find bar and the
  width repair have something to work on. No session can have both. The status
  bar's control switches one tab without changing this.
- **Terminal** — theme, font, size, line height, text width, scrollback,
  blinking cursor, and **Shell integration**, which is what gives a zsh or bash
  tab its copy control and its completions. Ligatures are on: a font that draws `->`, `=>` or `!==` as a
  single glyph will do so here. The font list is every family installed on the
  machine, narrowed to the ones that can hold a column; **Show all system fonts**
  widens it to the rest. The review panel's diffs and files are drawn in the
  same type, so a column of code reads exactly like the output beside it.
- **Background** — an image behind the terminal, with a brightness slider and a
  preview that shows sample output over it, since brightness is only ever
  judged against the text it sits behind.
- **Editor** — which editor the status bar's button opens.
- **Notifications** — whether to notify, whether to stay quiet on the tab you
  are watching, whether to play a sound, and the cards for other tabs.
- **Git** — how often to re-read status, how many commits history loads, and
  whether the footer shows the branch's pull request, and whether it may ask
  GitHub directly when `gh` cannot.
- **Live edits** — the cards over the terminal, the Activity view, and the
  flash on an edited file's row, each on its own switch.
- **Session records** — whether to record what sessions print, and how long to
  keep those records.
- **Data** — show the error log, clear remembered directories, or restore
  every default.

On Windows with WSL installed, **New tabs** also chooses between Windows and a
distro.

## ⌨️ Shortcuts

| Action                  | macOS                     | Windows / Linux                             |
| ----------------------- | ------------------------- | ------------------------------------------- |
| New tab                 | `⌘T`                      | `Ctrl+Shift+T`                              |
| Close tab               | `⌘W`                      | `Ctrl+Shift+W`                              |
| Split right             | `⌘D`                      | `Ctrl+Shift+D`                              |
| Next tab that wants you | `⌘J`                      | `Ctrl+Shift+J`                              |
| Toggle git history      | `⌘Y`                      | `Ctrl+Shift+Y`                              |
| Toggle review panel     | `⌘G`                      | `Ctrl+Shift+G`                              |
| Find in scrollback      | `⌘F`                      | `Ctrl+Shift+F`                              |
| Copy selection          | `⌘C`                      | `Ctrl+Shift+C`                              |
| Copy last output        | `⌘⇧O`                     | `Ctrl+Shift+O`                              |
| Paste                   | `⌘V`                      | `Ctrl+Shift+V`                              |
| Settings                | `⌘,`                      | `Ctrl+,`                                    |
| Jump to tab 1–8         | `⌘1`–`⌘8`                 | `Ctrl+1`–`Ctrl+8`                           |
| Jump to last tab        | `⌘9`                      | `Ctrl+9`                                    |
| Previous / next tab     | `⌘⇧[` / `⌘⇧]`             | `Ctrl+PageUp` / `Ctrl+PageDown`             |
| Move tab left / right   | `⌘⇧PageUp` / `⌘⇧PageDown` | `Ctrl+Shift+PageUp` / `Ctrl+Shift+PageDown` |
| Column left / right     | `⌘⌥←` / `⌘⌥→`             | `Ctrl+Shift+Alt+←` / `Ctrl+Shift+Alt+→`     |

At a shell prompt with a suggestion showing: `→` takes it, `↓`/`↑` walk the
list, Enter fills the chosen line in, and Escape puts the list away. Every one
of those keys reaches the shell untouched when there is no list.

In the review drawer and the file column: Tab reaches every control, Escape
closes the column, and a panel edge can be focused and then moved with `←`/`→`
— hold `⇧` for bigger steps, and double-click it to put the width back. A line
number in a diff or a file is a link into your editor at that line, and `⇧F10`
on a row in the Files tab opens its menu.

Drag a tab to reorder the strip, as in Chrome — Escape mid-drag puts it back.
Drag a tab off the strip to move it to another column, another window or a
new one; right-click it, or press the Menu key with it focused, for its menu.
Middle-click a tab to close it. Every other key goes to the agent untouched —
which is why the letters take `Ctrl+Shift` off macOS: bare `Ctrl+C` has to stay
SIGINT, and `Ctrl+T`/`Ctrl+W` belong to readline.

## 🩹 If something looks wrong

**Muster froze, crashed or did something odd.** Settings → Data → **Error log**
shows the file, `~/Library/Logs/io.github.ronny1020.muster/muster.log` on macOS.
It records errors, crashes, agents that exited with an error, and every time the
app or the window you were using stopped answering for more than a few seconds — with when it
started answering again. Attach the lines around the time it happened to an
issue. If it is frozen right now, run `sample Muster 5 -file ~/Desktop/muster.txt`
before force-quitting it: that captures what it was doing, which no log can.

**A dropped file typed nothing.** A path containing a control character is
refused rather than typed, because the sequence that ends a bracketed paste can
be part of a filename — at which point the rest of the name would arrive as
keystrokes. Rename the file if you meant to use it.

**Warnings about taps you have never heard of.** Homebrew 6 refuses to load
third-party taps until they are trusted, and it lists _every_ untrusted tap on
your machine on _every_ command — so a tap unrelated to Muster can fill the
middle of the install output. It is noise, not a failure; look for
`successfully installed` at the end. Muster needs no `brew trust` of its own:
naming the cask explicitly is what authorises it.

**`brew tap ronny1020/tap` fails with `Cannot tap ronny1020/tap: invalid syntax
in tap!`.** You do not need to tap anything — the install command does it for
you. On its own, tapping trips over Homebrew's trust rule: it validates the cask
as it taps, and refuses to load a cask from a tap you have not trusted. Asking
for the cask by name is what grants that trust.

**Nothing happens when you double-click it, right after installing.** macOS
needs a moment to register a freshly replaced app bundle. Open it again and it
starts.

**`brew install` says `Warning: Not upgrading muster, the latest version is
already installed`, and the app is there.** That is Homebrew telling you it is
already installed, not an error — there is nothing to do. To force a fresh copy
anyway, use `brew reinstall --cask ronny1020/tap/muster`.

**`brew install` says "already installed" but there is no app.** The app was
deleted by hand, so Homebrew's record and the disk disagree, and `brew install`
will go on reporting success without installing anything. Repair it with `brew
reinstall --cask ronny1020/tap/muster`, then clear the quarantine attribute as
above.

**The Dock icon is blank after updating or restarting.** The Dock tile followed
an old copy into the Trash: a pinned app is tracked as that copy, not as its
path, so emptying the Trash or restarting leaves the tile pointing at nothing.
Drag the blank tile out of the Dock and pin `/Applications/Muster.app` again.
To keep it from coming back on a Homebrew install, never move the app to the
Trash yourself, and update with
`brew update && brew upgrade --cask muster && xattr -cr /Applications/Muster.app`.
Homebrew never puts the old copy there. It replaces the app in place when the
terminal running it has the _App Management_ or _Full Disk Access_ permission
(System Settings → Privacy & Security), and the tile keeps its spot; without
either, it removes the app and installs it again, and macOS may drop the tile
from the Dock.

**Still the old version after updating.** A running copy keeps the version it
started with, so quit Muster and open it again. To see which version is on disk,
run `defaults read /Applications/Muster.app/Contents/Info.plist
CFBundleShortVersionString` and compare it with the
[Releases page](https://github.com/ronny1020/muster/releases). If they match and
the app still looks old, you opened a different copy: Spotlight also finds
builds elsewhere on the disk, such as one inside a checkout of this repository.
Open the one in Applications.

**Starting over on macOS.** Quit Muster first, since this ends every session in
it:

```bash
brew uninstall --zap --cask ronny1020/tap/muster
brew install --cask ronny1020/tap/muster && xattr -cr /Applications/Muster.app
```

`--zap` also deletes what Muster keeps under `~/Library`: open tabs, settings
and the session recordings. Copy
`~/Library/Application Support/io.github.ronny1020.muster` somewhere first if
you want to keep the recordings.

**"command not found" when a session starts.** That agent's CLI is not
installed, or is not on the `PATH` your login shell sets up. Check that the
command from the table above runs in your own terminal.

**No desktop notifications.** Grant the app notification permission when your OS
asks, or later in system settings. If a Claude Code tab stays silent while its
tab dot turns solid, the CLI has no notification plugin installed — the dot is
read from the session's own output and needs nothing; the notification needs
the plugin.
Install one from inside a Claude Code session with `/plugin marketplace add
warpdotdev/claude-code-warp`, then `/plugin install warp@claude-code-warp`,
then `/reload-plugins` — it does nothing until it is reloaded. It also needs
`jq` on the `PATH` (`brew install jq`, or your system's package manager), which
every one of its hooks pipes through. A **WSL** tab is not told unless your
Windows `WSLENV` lists `WARP_CLI_AGENT_PROTOCOL_VERSION` and
`WARP_CLIENT_VERSION` — it still announces an agent that exits, a session that
ends and an agent that rings the bell, but not the end of a turn.

**An agent tab drops straight to a shell prompt** (in a Windows PowerShell tab:
says `exited 1` at once). The agent itself refused to start — a wrong flag, a CLI that is not installed — and its own output above the
prompt says why. Fix it and run the command again in that shell, or use the
tab's **Back to start** button — it appears once you type `exit`, and at once
under PowerShell.

## 🔒 Your data

Settings, remembered directories and the widths you drag the panels to are
stored by the app; there is no config file to edit yet. Three things more are kept on disk, all expiring after the retention period in
Settings → Session records: a verbatim recording of what every session printed,
a small file beside each recording naming the agent and conversation, and a copy
of every oversized paste. The recording is **on by default** and has a switch in
that same place; the paste copies have no switch — they are written whenever a
paste is large enough to become a file. See "Earlier sessions" above for what a
recording holds. Muster also keeps an error log, at most
2 MB, holding errors and freezes but never what a session prints or the
arguments an agent was started with. Everything the review
drawer and the file column read is your own disk. A file's _contents_ are read
when you open it, and the review drawer reads new files — the ones git has not
seen — to count the lines they would add, for the first few hundred of them.
That happens only on the Changes view, which is the one showing the numbers:
opening the drawer on the file tree asks git which files differ and reads none
of them. Clicking a path in the terminal asks git the same question, and then
reads that one file when it is one Muster shows you itself: an image, which
becomes the picture you asked for, or a file it resolved to somewhere under
the session's own directory, which opens in the column beside the terminal.
That last test is a comparison of the resolved path against the directory, and
it is currently a prefix match — a path an agent wrote with `../` in it can
still satisfy it, so treat it as "where the agent said" rather than a boundary.

Two things leave your machine through Muster itself, both described under
Privacy above: resting the pointer on a web link fetches that page's title and
picture for the hover preview, and, with **Without gh, ask GitHub directly**
on, the footer asks `api.github.com` about the branch. A web address you open — in the terminal or in a rendered
document — is handed to your browser, and the agents you run are the agents
you picked.

## 🤝 Contributing

[CONTRIBUTING.md](CONTRIBUTING.md) covers the layout, the checks, and how to add
another agent. [AGENTS.md](AGENTS.md) holds the conventions, for people and
coding agents alike.

Apache License 2.0 — see [LICENSE](LICENSE). Copyright 2026 Muster
contributors.
