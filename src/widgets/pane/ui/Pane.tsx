import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type SyntheticEvent,
} from 'react'
import { createPortal } from 'react-dom'
import type { TFunction } from 'i18next'
import { useTranslation } from 'react-i18next'
import { openUrl } from '@tauri-apps/plugin-opener'
import { webHref } from '../../../shared/lib/weburl'

import {
  type DeckAction,
  type ReviewView,
  type SessionStatus,
  type Tab,
  tabDetail,
  tabSession,
} from '../../../entities/tab/model/deck'
import { i18n } from '../../../shared/i18n/i18n'
import { useSettings } from '../../../entities/preferences/model/useSettings'
import { preferredEditor, useEditors } from '../../../shared/lib/useEditors'
import { useHomeDir } from '../model/useHomeDir'
import { type PaneChrome, showReview, type TreeView } from '../model/treeview'
import { useWorkspace } from '../../../features/workspace/model/useWorkspace'
import { usePullRequest } from '../../../features/workspace/model/usePullRequest'
import {
  canReopen,
  usePastSessions,
} from '../../../entities/agent/model/usePastSessions'
import { useTurns } from '../../../entities/transcript/model/useTurns'
import { treeRevision } from '../../../features/workspace/model/status'
import { revealItemInDir } from '@tauri-apps/plugin-opener'

import {
  dropPaths,
  gitChanges,
  type ImagePreview as Image,
  openInEditor,
  pathKind,
  readImage,
  report,
} from '../../../shared/ipc'
import {
  absolutePath,
  matchChanged,
} from '../../../features/review/model/changes'
import { lineOpener } from '../../../features/review/model/openline'
import type { Viewed } from '../../../features/review/model/viewed'
import { FileViewer } from '../../../features/review/ui/FileViewer'
import { CommitFiles } from '../../../features/review/ui/CommitFiles'
import { withSuffix } from '../../../features/review/model/reference'
import { ReviewPanel } from '../../../features/review/ui/ReviewPanel'
import { EditCards } from '../../../features/review/ui/EditCards'
import { useEdits } from '../../../features/review/model/useEdits'
import type { Edit } from '../../../features/review/model/edits'
import { decideBellResponse, notify } from '../../../shared/lib/notify'
import {
  type AgentEvent,
  announcesTurn,
  endsTurn,
  wroteFile,
} from '../../../features/terminal/model/agentevents'
import { isImagePath } from '../../../shared/lib/imagepaths'
import { isUnder } from '../../../features/terminal/model/termlinks'
import { ImagePreview } from '../../../features/terminal/ui/ImagePreview'
import { HistoryPanel } from '../../../features/workspace/ui/HistoryPanel'
import { GitActions } from '../../../features/sync/ui/GitActions'
import { useGitRun } from '../../../features/sync/model/useGitRun'
import {
  type Agent,
  runningAgent,
  SHELL_AGENT,
} from '../../../entities/agent/model/agents'
import { JournalPanel } from '../../../features/journal/ui/JournalPanel'
import { collisionSummary } from '../../../features/fleet/model/collisions'
import { useCollisions } from '../../../features/fleet/model/useCollisions'
import {
  Launcher,
  type LaunchRequest,
} from '../../../features/launch/ui/Launcher'
import { SessionEnded } from '../../../features/terminal/ui/SessionEnded'
import { handbackNotice } from '../../../features/terminal/model/handback'
import { SettingsPane } from '../../../features/settings/ui/SettingsPane'
import { StatusBar } from '../../../features/workspace/ui/StatusBar'
import { TerminalView } from '../../../features/terminal/ui/TerminalView'
import type { FinishedCommand } from '../../../features/terminal/model/blocks'
import {
  LONG_COMMAND_MS,
  type NoticeEvent,
} from '../../../features/notices/model/notices'
import { useGitNotices } from '../../../features/notices/model/useGitNotices'
import {
  NoticeCards,
  type NoticeCardsProps,
} from '../../../features/notices/ui/NoticeCards'
import { useKeyChange } from '../../../shared/lib/useKeyChange'
import { useInside } from '../../../shared/lib/useHold'

/** How close a bell and a broadcast must be to be one turn announced twice. */
const SAME_TURN_MS = 4000

/**
 * Where the top-right card corner sits, lowered clear of an open find bar.
 * `App` places the update card by it too, so the pane's cards line up below.
 */
export const cornerBox = (findOpen: boolean) =>
  `absolute right-10 w-[320px] max-w-[60%] ${findOpen ? 'top-14' : 'top-3'}`

/** The corner the cards stack in. `group`, so hovering either stack pauses both. */
const CARD_CORNER = 'group pointer-events-none z-20 flex flex-col'

/** Why a clicked path could not be shown: the backend's own words, or ours. */
type PreviewError = { kind: 'noEditor' } | { kind: 'failed'; message: string }

interface ImagePreviewState {
  image: Image | null
  error: PreviewError | null
}

export interface PaneProps {
  tab: Tab
  /** The tab with the keyboard: the one keystrokes and Escape reach. */
  active: boolean
  /**
   * Whether its column shows it, which the active tab's always does. Several
   * panes are shown once there are columns, and only one has the keyboard:
   * what is measured off the screen follows this, what answers a key
   * follows `active`.
   */
  shown: boolean
  /** Makes this tab the active one: a click in its column asks for focus. */
  onActivate: () => void
  onLaunch: (request: LaunchRequest) => void
  /** Passed rather than dispatched here: a new tab's id is minted in `App`. */
  onOpenSettings: () => void
  /** The app's update control, for the status bar; one per window, from `App`. */
  updateControl?: ReactNode
  /**
   * Whether this is the last column's shown pane while `App` draws the
   * update card, so the cards here start below it rather than under it.
   */
  underUpdateCard?: boolean
  /** Hears whether this pane's corner is held; given to the pane under the card. */
  onCornerHold?: (held: boolean) => void
  dispatch: (action: DeckAction) => void
  /** News about a tab, for the cards the other tabs show. */
  onNotice: (tabId: string, event: NoticeEvent) => void
  /** The cards about the other tabs, for the one with the keyboard to draw. */
  notices?: Omit<NoticeCardsProps, 'holding'>
  /** A command a card asked this tab's terminal to scroll to. */
  reveal: { block: number } | null
  onRevealed: () => void
  /**
   * Whether this pane draws its panels. Columns showing one tree keep the same
   * view, and only one of them draws it.
   */
  panels: boolean
  /**
   * Whether keys typed now are meant for this pane's panels: it has the
   * keyboard, or it draws the panels of the tree the keyboard is on.
   */
  panelKeys: boolean
  /** Sets this tab's panels, and those of every column showing its tree. */
  writePanels: (tabId: string, patch: Partial<TreeView>) => void
  /** Puts a path in front of the live session with the keyboard. */
  sendToKeyboard: (path: string, suffix?: string) => boolean
  /** Where to draw the footer, when this pane is the one that draws it. */
  footer: HTMLElement | null
  /** The tree this tab is in, or `''`, as its own poll reads it. */
  onRoot: (tabId: string, root: string) => void
  /** Lets `App` read and set this pane's view, to keep a tree's columns alike. */
  register: (tabId: string, chrome: PaneChrome | null) => void
}

/**
 * One tab's content. All panes stay mounted — hidden ones keep their PTY and
 * scrollback alive so switching tabs is instant.
 */
export function Pane({
  tab,
  active,
  shown,
  onActivate,
  onLaunch,
  onOpenSettings,
  updateControl,
  underUpdateCard,
  onCornerHold,
  dispatch,
  onNotice,
  notices,
  reveal,
  onRevealed,
  panels,
  panelKeys,
  writePanels,
  sendToKeyboard,
  footer,
  onRoot,
  register,
}: PaneProps) {
  const { t } = useTranslation('chrome')
  const { t: tWorkspace } = useTranslation('workspace')
  const { settings } = useSettings()
  const session = tabSession(tab)
  const raise = useCallback(
    (event: NoticeEvent) => onNotice(tab.id, event),
    [onNotice, tab.id],
  )
  /**
   * What the tab is running: its agent, or the user's shell once the agent has
   * handed the terminal back. From then on there is no conversation here to
   * reopen, switch mode on or read a transcript of — the mode control and the
   * ⟳, which would end the shell on the tab's own behalf, are withdrawn — and
   * the name on the tab is a shell's. Resuming a record from the journal drawer
   * still ends it, because that is a conversation the user picked by name.
   */
  const running = session && runningAgent(session.agentId, tab.handedBack)
  // An agent no longer in the roster keeps what its session stored, and offers
  // none of the controls that would relaunch it through another agent's modes.
  const runningName = running?.name ?? session?.agentName
  const runningAccent = running?.accent ?? session?.accent ?? SHELL_AGENT.accent
  const { cwd, workspace, tracked, refresh } = useWorkspace(
    session && tab.id,
    session?.cwd ?? null,
    settings.gitPollSeconds,
  )

  const editor = preferredEditor(useEditors(), settings.editorCommand)
  // Read through a ref: onPath is built once, the editor arrives asynchronously.
  const editorRef = useRef(editor)
  useLayoutEffect(() => {
    editorRef.current = editor
  }, [editor])
  const git = workspace?.git
  const pullRequest = usePullRequest(
    cwd,
    git?.repo && !git.detached ? git.branch : '',
    {
      enabled: settings.pullRequests && shown && Boolean(session),
      publicApi: settings.pullRequestsPublicApi,
    },
  )
  const root = session && git?.repo ? git.root : ''
  // Reported up rather than read down: only this pane polls its tree, and
  // `App` groups the columns by it. Cleared when the tab goes. A layout effect
  // because the pane resets its view in the same render the root changes, and
  // the columns must not paint grouped by the old one.
  useLayoutEffect(() => {
    onRoot(tab.id, root)
    return () => onRoot(tab.id, '')
  }, [onRoot, tab.id, root])

  /**
   * What the content column is showing.
   *
   * Held here rather than in the drawer because the column is the drawer's
   * sibling, not its child: a file needs width the drawer does not have.
   */
  const [viewed, setViewed] = useState<Viewed | null>(null)
  /** Which branch the drawer and the column compare against. */
  const [base, setBase] = useState('')
  const view: TreeView = useMemo(
    () => ({
      viewed,
      base,
      review: tab.reviewOpen,
      view: tab.reviewView,
      history: tab.historyOpen,
    }),
    [viewed, base, tab.reviewOpen, tab.reviewView, tab.historyOpen],
  )
  const adopt = useCallback(
    (patch: Partial<TreeView>) => {
      if (patch.viewed !== undefined) setViewed(patch.viewed)
      if (patch.base !== undefined) setBase(patch.base)
      if (patch.review !== undefined) {
        dispatch({ type: 'setReview', id: tab.id, open: patch.review })
      }
      if (patch.view !== undefined) {
        dispatch({ type: 'setReviewView', id: tab.id, view: patch.view })
      }
      if (patch.history !== undefined) {
        dispatch({ type: 'setHistory', id: tab.id, open: patch.history })
      }
    },
    [dispatch, tab.id],
  )
  const update = useCallback(
    (patch: Partial<TreeView>) => writePanels(tab.id, patch),
    [writePanels, tab.id],
  )

  const historyOpen = view.history && Boolean(git?.repo)
  const toggleHistory = () => update({ history: !view.history })
  const closeFind = useCallback(
    () => dispatch({ type: 'setFind', id: tab.id, open: false }),
    [dispatch, tab.id],
  )

  /**
   * The directory whose recorded sessions this tab can offer.
   *
   * The session's **launch** directory, never the live one from
   * `useWorkspace`: `Journal::open` keys the folder on what `pty_spawn` was
   * given, so reading on the foreground process group's cwd finds nothing the
   * moment an agent `cd`s — and finds nothing from the very first poll when
   * any component of the path is a symlink, since the live cwd comes back
   * fully resolved. For a launcher it is whatever the tab is pre-filled with,
   * which is the restored and just-relaunched case.
   */
  const journalCwd =
    session?.cwd ??
    (tab.content.type === 'launcher' ? (tab.content.start?.cwd ?? '') : '')
  const journalOpen = tab.journalOpen && Boolean(journalCwd)
  const toggleJournal = () => dispatch({ type: 'toggleJournal', id: tab.id })

  // Read from the one detector above the panes: a comparison across tabs
  // cannot be made by a tab, and running it per pane would run it N times.
  const collisions = useCollisions(tab.id)
  /**
   * The turns of this tab's conversation, for the rails a clicks session
   * cannot scan off its own grid.
   *
   * Asked for only where they can be used: every pane stays mounted, so an
   * ungated read would parse a transcript on every idle edge in every shell
   * and every scrollback tab, for a rail none of them draws from it. A
   * scrollback tab is the default, so leaving it out of the gate is the
   * expensive half.
   */
  const readsTranscript = Boolean(
    session && !session.scrollback && running?.scrollbackMode,
  )
  const turns = useTurns(readsTranscript ? journalCwd : '', tab.id, tab.status)
  /**
   * Whether this tab has a conversation the mode control could reopen.
   *
   * Asked only where a switch is on offer, for the reason `readsTranscript`
   * gives: every pane stays mounted, so an ungated read costs a directory
   * listing per tab per idle edge.
   */
  const past = usePastSessions(
    running?.scrollbackMode ? running.id : '',
    journalCwd,
    session?.backend ?? 'native',
    tab.status,
  )
  /**
   * Reopen a recorded conversation here, ending whatever is running first.
   *
   * Routed through the tab's own start screen rather than launched directly,
   * and that is load-bearing. `TerminalView` spawns from an effect keyed on the
   * session id — which is the tab id, and does not change — so dispatching a
   * new session over a live one leaves the view mounted, the effect dormant and
   * nothing spawned: the old child is killed and the tab looks alive with no
   * process behind it. Sending the tab back to a launcher first unmounts the
   * view, so the next render mounts it fresh and it spawns.
   */
  const [resuming, setResuming] = useState<LaunchRequest | null>(null)
  const resumeHere = ({
    agent,
    args,
    // Whatever this tab is running in, so reopening a record changes only the
    // conversation. Left `undefined` when there is nothing running, because
    // that is what lets `App`'s launch apply the `terminalMode` setting — an
    // explicit `false` here would satisfy its `??` and force clicks on every
    // record reopened from a launcher tab. The mode control is the one caller
    // that names a mode outright.
    scrollback = session?.scrollback,
  }: {
    agent: Agent
    args: string[]
    scrollback?: boolean
  }) => {
    // The launcher's pre-fill is the only place the backend survives: a
    // just-ended or restored tab has no session, and defaulting to the host
    // would resume a recorded WSL conversation on the Windows side.
    const start =
      tab.content.type === 'launcher' ? tab.content.start : undefined
    const request: LaunchRequest = {
      agent,
      cwd: journalCwd,
      args,
      title: agent.name,
      backend: start?.backend ?? session?.backend ?? 'native',
      distro: start?.distro ?? session?.distro ?? '',
      scrollback,
    }
    if (!session) {
      onLaunch(request)
      return
    }
    setResuming(request)
    dispatch({ type: 'relaunch', id: tab.id })
  }

  // The relaunch has landed and the terminal has unmounted, so the new session
  // can start into a fresh one. An effect because it has to wait for that
  // commit: launching any earlier would hand the new session the old terminal.
  useEffect(() => {
    if (!resuming || session) return
    // eslint-disable-next-line react-hooks/set-state-in-effect -- waits for the unmount commit
    setResuming(null)
    onLaunch(resuming)
  }, [resuming, session, onLaunch])

  /**
   * Reopen this tab's own conversation, so it is redrawn at the current width —
   * the only repair for the history a resize forces `TerminalView` to drop.
   * Through `resumeHere`, for the reason that function's own comment gives.
   */
  const again = running?.modes.find((mode) => mode.id === 'continue')
  // Passed whenever there is a conversation to reopen — a shell has none, so
  // it is not offered a control whose click would do nothing. Whether there
  // is also a scrollback worth repairing is the terminal's to answer, from
  // the live buffer, because that is what `reflowRuins` clears on.
  const replayHere =
    again && running && canReopen(past)
      ? () => resumeHere({ agent: running, args: again.args })
      : undefined

  /**
   * Flip this tab between answering clicks and keeping a scrollback.
   *
   * The agent reads the variable behind it once, at spawn, so the mode can
   * only change by starting again — and the conversation survives that only
   * where the CLI has a `continue`. Offered where both hold: `SCROLLBACK_ENV`
   * in `pty.rs` has why the two cannot be had together.
   *
   * Having a `continue` mode is not the same as having something to continue,
   * and that gap ends sessions: a tab whose first turn has not been written
   * yet reopens onto `No conversation found to continue`, the agent exits at
   * once, and the tab that was working is dropped to a shell prompt — or, under
   * PowerShell, left at `exited 1`. `past` is what closes it — `null` while
   * unknown, so the control is hidden only on a real zero.
   */
  const switchMode =
    session && again && running?.scrollbackMode && canReopen(past)
      ? () =>
          resumeHere({
            agent: running,
            args: again.args,
            scrollback: !session.scrollback,
          })
      : undefined

  /**
   * Reopen a record the journal panel offers, in whatever mode this tab is
   * already in — the panel names a conversation, not a way of running it.
   */
  const resumeFromJournal = (agent: Agent, args: string[]) =>
    resumeHere({ agent, args })

  const reviewOpen = view.review
  // A view remembered from before Activity was switched off. Mapped here, so
  // the drawer and the status bar's chips name the same view.
  const reviewView =
    view.view === 'activity' && !settings.editActivity ? 'changes' : view.view
  const toggleReview = () => update({ review: !view.review })
  const showReviewView = (next: ReviewView) =>
    update(showReview({ review: view.review, view: reviewView }, next))
  /** Changes when the working tree does, which is what re-reads git. */
  const revision = treeRevision(cwd, git ?? null)
  // A failure is news unless a drawer that shows it is in front of the reader
  // as it lands.
  const gitRun = useGitRun(refresh, (text) => {
    // The review drawer shows git's answer on its Changes view alone.
    const inDrawer =
      shown &&
      panels &&
      (historyOpen || (reviewOpen && reviewView === 'changes'))
    if (!(inDrawer && document.hasFocus())) raise({ kind: 'gitFailed', text })
  })
  const { edits, nudge } = useEdits({
    cwd,
    enabled:
      Boolean(session) &&
      (settings.editCards || settings.editActivity || settings.editPulse),
    working: tab.status === 'working',
    pollSeconds: settings.gitPollSeconds,
    revision,
  })
  /**
   * An edit opens as a diff in the column, at the first line it wrote. One
   * that took the file back to its committed state has no diff left, so it
   * opens as the file.
   */
  const openEdit = (edit: Edit) => {
    const absolute = absolutePath(edit.root, edit.path)
    // The first line the edit added. One that only took lines back has none
    // in the file as it is now, so it opens at the top.
    const line =
      edit.lines.find((row) => row.kind === 'add' && row.newLine !== null)
        ?.newLine ?? null
    update({
      viewed:
        edit.status === null
          ? { kind: 'file', absolute, line }
          : {
              kind: 'diff',
              relative: edit.path,
              absolute,
              line,
              oldPath: edit.oldPath,
            },
    })
  }

  // A session that `cd`s into another tree is looking at something else: a
  // file from the last one, and a base branch that may not exist in this one,
  // are both stale rather than merely old. A move inside the tree is not, and
  // keeps the columns showing it alike. Outside git the directory is the tree.
  useKeyChange([root || cwd], () => {
    setViewed(null)
    setBase('')
  })
  // Filled in by the terminal once it exists, so the panel and a file drop
  // can both put text in front of the agent.
  const paste = useRef<((text: string) => void) | null>(null)

  // One hold for both stacks in the corner: either one moving would slide
  // the other under the pointer.
  const corner = useInside(shown)
  // Reported to `App`, which holds the update card back while this corner is
  // held.
  useLayoutEffect(() => {
    onCornerHold?.(corner.inside)
    return () => onCornerHold?.(false)
  }, [onCornerHold, corner.inside])
  const cardRoom = underUpdateCard && (
    <div aria-hidden className="h-(--update-card-height) flex-none" />
  )

  const home = useHomeDir()
  const [preview, setPreview] = useState<ImagePreviewState>({
    image: null,
    error: null,
  })

  /**
   * A path clicked in the output: an image opens in the overlay, anything else
   * goes to the editor. A directory counts as "anything else" — editors open
   * those happily.
   */
  const openFile = useCallback((path: string, line?: number) => {
    if (isImagePath(path)) {
      void readImage(path)
        .then((image) => setPreview({ image, error: null }))
        .catch((error) =>
          setPreview({
            image: null,
            error: { kind: 'failed', message: String(error) },
          }),
        )
      return
    }
    if (!editorRef.current) {
      setPreview({ image: null, error: { kind: 'noEditor' } })
      return
    }
    void openInEditor(path, editorRef.current.command, line).catch((error) =>
      setPreview({
        image: null,
        error: { kind: 'failed', message: String(error) },
      }),
    )
  }, [])

  /** Read through refs: `onPath` is built once, these move under it. */
  const cwdRef = useRef(cwd)
  const baseRef = useRef(base)
  const treeRef = useRef(root || cwd)
  useLayoutEffect(() => {
    cwdRef.current = cwd
    baseRef.current = base
    treeRef.current = root || cwd
  }, [cwd, base, root])

  /**
   * A path clicked in the output.
   *
   * A file the agent has just changed opens in the review panel, because the
   * diff is what the user is looking for at that moment — the surrounding
   * output is the agent saying it edited that file. An unchanged file inside
   * the session's own directory opens in the file column beside the terminal.
   * Everything else keeps the behaviour it had: a folder is revealed, an
   * image opens in the overlay, and anything further afield goes to an editor.
   *
   * git is asked per click rather than polled: the answer is only needed when
   * a path is clicked, and a poll here would run in every mounted pane.
   */
  const onPath = useCallback(
    (path: string, line?: number) => {
      // An answer arriving after the session moved to another tree is about
      // the one it left, and would be written to the columns of this one.
      const asked = treeRef.current
      const moved = () => treeRef.current !== asked
      void changedFile(cwdRef.current, path, baseRef.current).then(
        (changed) => {
          if (moved()) return
          if (changed) {
            // Named, not just opened: the drawer keeps whichever view it was
            // last on, and the file tree is not what you asked for by
            // clicking a changed path.
            update({
              viewed: { kind: 'diff', ...changed, line: line ?? null },
              view: 'changes',
              review: true,
            })
            return
          }
          // A folder belongs in the file manager, not an editor — and only the
          // filesystem can say which one a path is.
          void pathKind(path).then(
            (kind) => {
              if (moved()) return
              if (kind === 'directory') {
                void revealItemInDir(path).catch(report)
                return
              }
              // Unchanged but inside the session's directory: read it here
              // rather than handing it to an editor. A path the agent printed
              // while working in this tab is something to glance at, and the
              // reader is already beside the terminal.
              // `kind` rather than `!== 'directory'`: a path the agent named
              // for a file it has not written yet is `missing`, and an editor
              // opens an empty buffer there where the column can only fail to
              // read it.
              if (
                kind === 'file' &&
                !isImagePath(path) &&
                isUnder(path, cwdRef.current)
              ) {
                update({
                  viewed: { kind: 'file', absolute: path, line: line ?? null },
                  view: 'files',
                  review: true,
                })
                return
              }
              openFile(path, line)
            },
            () => openFile(path, line),
          )
        },
      )
    },
    [openFile, update],
  )

  /**
   * Puts a path in front of the agent, quoted as a drop would be, and `suffix`
   * — a `:12-30` line range — after it.
   */
  const sendPath = useCallback(
    (path: string, suffix = '') => {
      const backend = session?.backend
      if (!backend) return
      void dropPaths([path], backend)
        .then((text) => paste.current?.(withSuffix(text, suffix)))
        .catch(report)
    },
    [session?.backend],
  )
  useLayoutEffect(() => {
    // An ended session cannot take a path, so the panels keep their own.
    const live = tab.exitCode === null
    register(tab.id, {
      read: () => view,
      adopt,
      send: (path, suffix) => {
        if (live) sendPath(path, suffix)
        return live
      },
    })
    return () => register(tab.id, null)
  }, [register, tab.id, view, adopt, sendPath, tab.exitCode])
  /**
   * Where the panels send a path: the session with the keyboard, which is
   * another column's when this one draws the panels for its tree — unless
   * that one has ended, when this column's own takes it.
   */
  const panelSend =
    panelKeys && !active
      ? (path: string, suffix?: string) => {
          if (!sendToKeyboard(path, suffix)) sendPath(path, suffix)
        }
      : sendPath
  /**
   * Makes this tab the active one — except for a click in panels it draws for
   * a column that has the keyboard, which would hand that column's typing to
   * this tab's agent.
   */
  const activate = (event: SyntheticEvent) => {
    const { target } = event
    if (panelKeys && target instanceof Element) {
      if (target.closest('[data-tree-panel]')) return
    }
    onActivate()
  }

  /**
   * A URL clicked in the output or a document: the system browser opens it —
   * a web page only, whatever scheme the link names.
   */
  const onUrl = useCallback((url: string) => {
    const href = webHref(url)
    if (href) void openUrl(href).catch(report)
  }, [])

  const notifiedAt = useRef<number | null>(null)
  /**
   * A session has finished its turn and handed control back, which is the one
   * moment worth interrupting the user for.
   *
   * `body` is the agent's own closing words where it published them. The two
   * ways a session says this arrive differently — see the `OSC 777` invariant
   * in `src/features/terminal/AGENTS.md` — so both funnel here, and an agent
   * that does both notifies once; see `onBell`.
   */
  const signalAttention = useCallback(
    (body?: string, { fresh = false }: { fresh?: boolean } = {}) => {
      const { attention, notify: shouldNotify } = decideBellResponse({
        enabled: settings.notifyOnDone,
        onlyWhenUnfocused: settings.notifyOnlyWhenUnfocused,
        tabShown: shown,
        windowFocused: document.hasFocus(),
        // A fresh signal ignores the cooldown, which exists to merge one
        // moment announced two ways — never to swallow a second moment.
        lastNotifiedAt: fresh ? null : notifiedAt.current,
        now: Date.now(),
      })

      if (attention) dispatch({ type: 'attention', id: tab.id })
      if (!shouldNotify) return
      notifiedAt.current = Date.now()
      void notify(
        `${runningName ?? i18n.t('chrome:session.fallbackName')} · ${tab.title}`,
        body ?? i18n.t('chrome:session.waiting'),
        settings.notifySound,
      )
    },
    [
      dispatch,
      runningName,
      settings.notifyOnDone,
      settings.notifyOnlyWhenUnfocused,
      settings.notifySound,
      shown,
      tab.id,
      tab.title,
    ],
  )

  /**
   * When the agent last broadcast a turn's end. One that also rings is
   * announcing the same turn, and the broadcast — which carries its words and
   * knows whether work is still running — already decided whether it is news.
   * A bell that rings first is merged by `decideBellResponse`'s cooldown.
   */
  const turnBroadcastAt = useRef(0)
  const onBell = useCallback(() => {
    // A shell's bell is a script's, not a turn ending.
    const isAgent = Boolean(running) && running !== SHELL_AGENT
    if (!isAgent) {
      signalAttention()
      return
    }
    if (Date.now() - turnBroadcastAt.current <= SAME_TURN_MS) return
    signalAttention()
    raise({ kind: 'finished' })
  }, [signalAttention, raise, running])

  /**
   * Background tasks the session's last turn left running. Unknown until a
   * session starts here: a pane remounted in another window joins a session
   * whose earlier turns it never saw.
   */
  const runningBefore = useRef<number | null>(null)
  const onAgentEvent = useCallback(
    (event: AgentEvent) => {
      if (event.name === 'session_start') runningBefore.current = 0
      if (endsTurn(event)) {
        turnBroadcastAt.current = Date.now()
        const before = runningBefore.current
        // A failure's payload carries no count, and says nothing of the work.
        if (event.name === 'stop') {
          runningBefore.current = event.backgroundTasks ?? 0
        }
        if (announcesTurn(event, before)) {
          signalAttention(event.response)
          raise(
            event.name === 'stop_failure'
              ? { kind: 'stopped', code: null, said: event.response }
              : { kind: 'finished', said: event.response },
          )
        }
      }
      if (wroteFile(event)) nudge()
    },
    [signalAttention, nudge, raise],
  )

  const onCommandDone = useCallback(
    (done: FinishedCommand) => {
      if (done.ms >= LONG_COMMAND_MS) raise({ kind: 'command', ...done })
    },
    [raise],
  )

  // A separate moment from a turn ending, so it is never merged into one:
  // an agent that hits a rate limit and exits seconds later must say both.
  const onHandback = useCallback(
    (code: number) => {
      dispatch({ type: 'handedBack', id: tab.id, code })
      signalAttention(handbackNotice(code, i18n.getFixedT(null, 'terminal')), {
        fresh: true,
      })
      raise({ kind: 'stopped', code })
    },
    [dispatch, signalAttention, tab.id, raise],
  )

  /** A question is announced as it arrives; the same one reported again is not. */
  const onStatus = useCallback(
    (status: SessionStatus) => {
      dispatch({ type: 'status', id: tab.id, status })
      if (
        status === 'asking' &&
        tab.status !== 'asking' &&
        tab.exitCode === null
      ) {
        signalAttention(i18n.t('chrome:session.asking'))
        raise({ kind: 'asking' })
      }
    },
    [dispatch, signalAttention, tab.id, tab.status, tab.exitCode, raise],
  )

  useGitNotices({ cwd, git }, raise)

  useEffect(() => {
    if (!workspace) return
    dispatch({
      type: 'workspace',
      id: tab.id,
      label: workspace.label,
      branch: workspace.git.repo ? workspace.git.branch : '',
      dirty: workspace.dirty,
    })
  }, [workspace, tab.id, dispatch])

  return (
    <section
      data-column={tab.column}
      style={{ gridColumn: tab.column + 1, gridRow: 2 }}
      // Capture, so the click that lands on a terminal or a control in
      // another column both focuses its tab and does what it was aimed at.
      onPointerDownCapture={active ? undefined : activate}
      onFocusCapture={active ? undefined : activate}
      className={`relative min-h-0 min-w-0 flex-col overflow-hidden ${shown ? 'flex' : 'hidden'} ${
        tab.column > 0 ? 'border-l border-line' : ''
      }`}
    >
      {tab.content.type === 'settings' && <SettingsPane />}
      {tab.content.type === 'launcher' && (
        <div className="flex min-h-0 flex-1">
          <div className="relative flex min-h-0 min-w-64 flex-1">
            <Launcher
              active={active}
              onLaunch={onLaunch}
              start={tab.content.start}
            />
            {notices && (
              <div
                {...corner.props}
                className={`${CARD_CORNER} ${cornerBox(false)}`}
              >
                {cardRoom}
                <NoticeCards {...notices} holding={corner.inside} />
              </div>
            )}
          </div>
          {journalOpen && (
            <JournalPanel
              cwd={journalCwd}
              liveId={null}
              recording={settings.journalEnabled}
              busy={false}
              onResume={resumeFromJournal}
              onClose={toggleJournal}
            />
          )}
        </div>
      )}

      {session && (
        <>
          <div className="flex min-h-0 flex-1">
            {/* The floor is here rather than on the terminal because this is
                the flex child: the drawers can be dragged wider than the
                window, and a terminal fitted to zero columns is not one. */}
            <div className="relative flex min-h-0 min-w-64 flex-1">
              <TerminalView
                sessionId={tab.id}
                session={session}
                accent={runningAccent}
                active={active}
                visible={shown}
                onBell={onBell}
                onAgentEvent={onAgentEvent}
                onHandback={onHandback}
                onAdoptedExit={(code) =>
                  dispatch({ type: 'exited', id: tab.id, code })
                }
                onStatus={onStatus}
                onCommandDone={onCommandDone}
                reveal={reveal}
                onRevealed={onRevealed}
                ended={tab.exitCode !== null}
                turns={turns}
                cwd={cwd}
                home={home}
                onPath={onPath}
                onUrl={onUrl}
                onReplay={replayHere}
                findOpen={tab.findOpen}
                onCloseFind={closeFind}
                paste={paste}
              />
              <div
                {...corner.props}
                className={`${CARD_CORNER} ${cornerBox(tab.findOpen)}`}
              >
                {cardRoom}
                {notices && (
                  <NoticeCards {...notices} holding={corner.inside} />
                )}
                {settings.editCards && (
                  <EditCards
                    edits={edits}
                    holding={corner.inside}
                    accent={runningAccent}
                    onOpen={openEdit}
                    onShowAll={
                      settings.editActivity
                        ? () =>
                            // Opened, never toggled: the drawer may already be
                            // on Activity, and this click asks to see it.
                            update({ view: 'activity', review: true })
                        : undefined
                    }
                  />
                )}
              </div>
            </div>
            {viewed && panels && (
              <div className="contents" data-tree-panel>
                <FileViewer
                  viewed={viewed}
                  cwd={cwd}
                  base={base}
                  revision={revision}
                  active={panelKeys}
                  opener={lineOpener(editor, viewed.absolute)}
                  onUrl={onUrl}
                  onView={(next) => update({ viewed: next })}
                  onSend={session?.backend ? panelSend : undefined}
                  onClose={() => update({ viewed: null })}
                />
              </div>
            )}
            {reviewOpen && panels && (
              <div className="contents" data-tree-panel>
                <ReviewPanel
                  cwd={cwd}
                  revision={revision}
                  base={base}
                  onBase={(next) => update({ base: next })}
                  footer={
                    git?.repo && (
                      <GitActions
                        cwd={cwd}
                        git={git}
                        gitRun={gitRun}
                        withCommit
                      />
                    )
                  }
                  view={reviewView}
                  onView={(next) => update({ view: next })}
                  viewed={viewed}
                  onOpenDiff={(file, root) =>
                    update({
                      viewed: {
                        kind: 'diff',
                        relative: file.path,
                        absolute: absolutePath(root, file.path),
                        line: null,
                        oldPath: file.oldPath ?? undefined,
                      },
                    })
                  }
                  onOpenFile={(path) =>
                    update({
                      viewed: { kind: 'file', absolute: path, line: null },
                    })
                  }
                  onSend={panelSend}
                  onClose={toggleReview}
                  edits={edits}
                  activity={settings.editActivity}
                  pulse={settings.editPulse}
                  onOpenEdit={openEdit}
                />
              </div>
            )}
            {journalOpen && (
              <JournalPanel
                cwd={journalCwd}
                // Only while the agent is alive. Once it has exited — or
                // handed the tab to a shell — its record is the most useful
                // one in the list, the run the user just left, so it stops
                // being excluded.
                liveId={
                  tab.exitCode === null && !tab.handedBack ? tab.id : null
                }
                recording={settings.journalEnabled}
                busy={tab.exitCode === null}
                onResume={resumeFromJournal}
                onNew={() => dispatch({ type: 'relaunch', id: tab.id })}
                onClose={toggleJournal}
              />
            )}
            {historyOpen && git && panels && (
              <div className="contents" data-tree-panel>
                <HistoryPanel
                  cwd={cwd}
                  git={git}
                  limit={settings.historyLimit}
                  revision={revision}
                  onClose={toggleHistory}
                  onSwitched={refresh}
                  busy={gitRun.running !== null}
                  runGit={gitRun.run}
                  files={(commit) => (
                    <CommitFiles
                      cwd={cwd}
                      commit={commit}
                      viewed={viewed}
                      onOpen={(file, root) =>
                        update({
                          viewed: {
                            kind: 'diff',
                            relative: file.path,
                            absolute: absolutePath(root, file.path),
                            line: null,
                            commit,
                            oldPath: file.oldPath ?? undefined,
                            root,
                          },
                        })
                      }
                    />
                  )}
                  sync={
                    <GitActions
                      cwd={cwd}
                      git={git}
                      gitRun={gitRun}
                      withCommit={false}
                    />
                  }
                />
              </div>
            )}
          </div>
          <ImagePreview
            preview={preview.image}
            error={previewMessage(preview.error, t)}
            onClose={() => setPreview({ image: null, error: null })}
          />
          {tab.exitCode !== null && (
            <SessionEnded
              code={tab.exitCode}
              agentName={runningName ?? session.agentName}
              onRelaunch={() => dispatch({ type: 'relaunch', id: tab.id })}
            />
          )}
        </>
      )}

      {/* Outside the session block so the launcher and the settings tab keep a
          footer, which is where settings is reached. The tree props are gated
          on `session` rather than on their own values: `useWorkspace` keeps its
          last snapshot when its session goes away — Relaunch does exactly that —
          so the start screen would otherwise draw the dead session's directory
          and branch as controls opening drawers this block no longer renders.
          Drawn into `App`'s footer row, so columns sharing a tree share one. */}
      {footer &&
        createPortal(
          <StatusBar
            cwd={session ? cwd : ''}
            workspace={session ? workspace : null}
            pullRequest={pullRequest}
            tracked={session ? tracked : false}
            agentName={runningName ?? ''}
            state={tab.exitCode === null ? '' : tabDetail(tab, t)}
            exited={tab.exitCode !== null && tab.exitCode !== 0}
            historyOpen={historyOpen}
            reviewOpen={reviewOpen}
            editor={session ? editor : null}
            collision={session ? collisionSummary(collisions, tWorkspace) : ''}
            mode={
              session && switchMode
                ? { scrollback: session.scrollback, onSwitch: switchMode }
                : null
            }
            journal={Boolean(journalCwd)}
            journalOpen={journalOpen}
            onToggleJournal={toggleJournal}
            reviewView={reviewView}
            onToggleHistory={toggleHistory}
            onShowReview={showReviewView}
            // Toggles, like the branch button beside it and the review
            // groups: every control in the bar names a surface, and a second
            // click on the one you are looking at closes it.
            onShowHistory={toggleHistory}
            onOpenSettings={onOpenSettings}
            updateControl={updateControl}
          />,
          footer,
        )}
    </section>
  )
}

/**
 * The repo-relative path of a changed file an absolute path names, or `null`.
 *
 * Asked of git at click time. The panel's own list is not consulted because it
 * only exists while the panel is open, and the first click is usually what
 * opens it.
 */
async function changedFile(
  cwd: string,
  path: string,
  base: string,
): Promise<{ relative: string; absolute: string; oldPath?: string } | null> {
  // The same base the drawer is listing against, or a path changed in an
  // earlier commit on this branch would match nothing and open in the editor
  // while the drawer shows it as a change.
  // No counts: this asks only whether the path is in the list — see `gitChanges`.
  const changes = await gitChanges(cwd, base || undefined, false).catch(
    () => null,
  )
  if (!changes?.repo) return null
  const found = matchChanged(changes.files, path, changes.root)
  return found
    ? {
        relative: found.path,
        // Rebuilt from the root rather than reusing the clicked path: the two
        // can differ in case or separators, and the editor gets this one.
        absolute: absolutePath(changes.root, found.path),
        oldPath: found.oldPath ?? undefined,
      }
    : null
}

function previewMessage(error: PreviewError | null, t: TFunction<'chrome'>) {
  if (!error) return null
  return error.kind === 'noEditor' ? t('session.noEditor') : error.message
}
