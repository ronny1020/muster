import {
  type RefObject,
  useCallback,
  useEffect,
  useLayoutEffect,
  useReducer,
  useRef,
  useState,
} from 'react'

import { cornerBox, Pane } from '../widgets/pane/ui/Pane'
import {
  CollisionProvider,
  type FleetTab,
} from '../features/fleet/model/useCollisions'
import { useNotices } from './useNotices'
import { useUpdate } from '../features/update/model/useUpdate'
import { useUpdateCard } from '../features/update/model/useUpdateCard'
import { UpdateButton } from '../features/update/ui/UpdateButton'
import { UpdateCard } from '../features/update/ui/UpdateCard'
import type { LaunchRequest } from '../features/launch/ui/Launcher'
import {
  type ColumnPlace,
  columnPlaceAt,
  stripPlaceAt,
  TabStrip,
  useStripReport,
} from '../widgets/tab-strip/ui/TabStrip'
import {
  arrangeDeck,
  columnTabs,
  columnWidths,
  type Deck,
  type DeckAction,
  deckReducer,
  focusedColumn,
  isRunning,
  type Tab,
  tabSession,
} from '../entities/tab/model/deck'
import { useSettings } from '../entities/preferences/model/useSettings'
import { useTabShortcuts } from './useTabShortcuts'
import { ColumnEdges } from './ColumnEdges'
import {
  askWarning,
  attachSweep,
  closeWindow,
  dropTarget,
  journalSweep,
  onHandoff,
  onOpenDirectory,
  onPtyExit,
  openWindow,
  report,
  type Point,
  sendToWindow,
} from '../shared/ipc'
import type { Grab } from '../widgets/tab-strip/model/useTabDrag'
import {
  detachTerminal,
  resumeTerminal,
} from '../features/terminal/model/handoff'
import { adoptHandoffs, writeHandoff } from './handoff'
import { loadDeck, saveDeck } from '../entities/tab/model/persist'
import { decideBellResponse, notify } from '../shared/lib/notify'
import type { Settings } from '../entities/preferences/model/settings'
import { runningAgent } from '../entities/agent/model/agents'
import { i18n } from '../shared/i18n/i18n'
import { useKeyChange } from '../shared/lib/useKeyChange'
import { useFrozen } from '../shared/lib/useHold'
import type { PaneChrome, TreeView } from '../widgets/pane/model/treeview'
import { footerOwners, joinSyncs, panelLeads, type TreeRun } from './trees'

/**
 * Tab ids, which also key the backend's PTY map.
 *
 * Unique across runs on purpose: a counter restarts at 1 every launch, so a
 * restored tab and a later `⌘T` would eventually claim the same id — and the
 * spawn path reads a reused id as "end that session and take its place".
 */
const nextTabId = () => crypto.randomUUID()

/** The prompt's words for each way of closing tabs over running sessions. */
const CLOSE_WORDS = {
  one: {
    title: 'chrome:closeDialog.closeTabTitle',
    ok: 'chrome:closeDialog.closeTab',
    body: 'chrome:closeDialog.closeTabBody',
  },
  others: {
    title: 'chrome:closeDialog.closeOthersTitle',
    ok: 'chrome:closeDialog.closeOthers',
    body: 'chrome:closeDialog.closeTabsBody',
  },
  all: {
    title: 'chrome:closeDialog.closeAllTitle',
    ok: 'chrome:closeDialog.closeAll',
    body: 'chrome:closeDialog.closeTabsBody',
  },
} as const

interface CloseRequest {
  ids: string[]
  kind: keyof typeof CLOSE_WORDS
  keep?: string
}

/**
 * A session ending is worth the same interruption as one finishing a turn —
 * more so when it ended badly and the user is not looking.
 */
function announceExit(
  { deck, settings }: { deck: Deck; settings: Settings },
  id: string,
  code: number,
  dispatch: (action: DeckAction) => void,
) {
  const tab = deck.tabs.find((entry) => entry.id === id)
  if (!tab) return

  const { attention, notify: shouldNotify } = decideBellResponse({
    enabled: settings.notifyOnDone,
    onlyWhenUnfocused: settings.notifyOnlyWhenUnfocused,
    tabShown: deck.shown.includes(id),
    windowFocused: document.hasFocus(),
    lastNotifiedAt: null,
    now: Date.now(),
  })

  if (attention) dispatch({ type: 'attention', id })
  if (!shouldNotify) return
  const session = tabSession(tab)
  const agent = session
    ? (runningAgent(session.agentId, tab.handedBack)?.name ?? session.agentName)
    : i18n.t('chrome:session.fallbackName')
  const body = i18n.t('chrome:session.ended', {
    code,
    context: code === 0 ? undefined : 'failed',
  })
  void notify(`${agent} · ${tab.title}`, body, settings.notifySound)
}

export interface AppProps {
  /** Tabs another window sent this one before it first drew. */
  adopted: Tab[]
}

export function App({ adopted }: AppProps) {
  const [deck, dispatch] = useReducer(deckReducer, adopted, initialTabs)

  // Remembered on every change rather than at quit: the window can be closed
  // by the OS, and `beforeunload` is not reliable in a webview.
  useEffect(() => saveDeck(deck), [deck])

  const { settings } = useSettings()
  // Retention is enforced here rather than in Rust because both of its inputs
  // are the frontend's: the period is a user setting, and the list of tabs
  // currently recording — which the sweep must not delete out from under — is
  // the deck. Re-runs when either changes, which is rare: records expire by
  // the day.
  const retention = settings.journalRetentionDays
  // Serialised so the effect does not restart on every unrelated render.
  // Gated on the exit code as well as the session: a tab keeps its session
  // after the process ends, and treating those as live would protect their
  // records from the sweep forever, so nothing would ever expire.
  const liveTabs = JSON.stringify(
    deck.tabs.filter(isRunning).map((tab) => tab.id),
  )
  useEffect(() => {
    // Attachments expire on the same setting: both are records of a session,
    // and a second retention preference would be a second thing to explain.
    void Promise.all([
      journalSweep(retention, JSON.parse(liveTabs) as string[]),
      attachSweep(retention),
    ]).catch(() => {
      /* a sweep that cannot run is not worth interrupting a launch for */
    })
  }, [retention, liveTabs])
  // The exit listener is registered once, so it reads live state through refs.
  const current = useRef({ deck, settings })
  useLayoutEffect(() => {
    current.current = { deck, settings }
  }, [deck, settings])

  const open = useCallback(
    () => dispatch({ type: 'open', id: nextTabId() }),
    [],
  )
  /**
   * Takes a tab out without asking about its session, since a tab handed to
   * another window leaves through here with its session running there. The
   * last tab closes the window, as in Chrome — through the same prompt as its
   * close button, so running sessions are still asked about.
   */
  const release = useCallback((id: string) => {
    const { deck } = current.current
    if (deck.tabs.length === 1 && deck.tabs[0].id === id) {
      // Stored empty first, so a closed tab does not come back on the next
      // launch. A prompt the user cancels hands focus back to the window,
      // which stores the tab again — see the focus listener below.
      saveDeck({ ...deck, tabs: [], activeId: '' })
      void closeWindow()
    } else dispatch({ type: 'close', id, replacementId: nextTabId() })
  }, [])

  const asking = useRef(false)
  /**
   * Tabs on their way to another window. A close passes over them: the move
   * either lands, and the session runs on there, or fails and takes the tab
   * back — closing one mid-move would leave its detached session with no tab.
   */
  const moving = useRef(new Set<string>())
  /**
   * Asks first when one of `ids` is running, as the window's close button
   * does; `keep`, the tab whose menu it was, takes the keyboard. A close
   * arriving while a prompt is open is dropped, so a repeated ⌘W cannot
   * stack a second prompt over the first.
   */
  const closeTabs = useCallback(
    async ({ keep, kind, ...request }: CloseRequest) => {
      const ids = request.ids.filter((id) => !moving.current.has(id))
      if (asking.current || ids.length === 0) return
      const live = current.current.deck.tabs.filter(
        (tab) => ids.includes(tab.id) && isRunning(tab),
      ).length
      const words = {
        title: i18n.t(CLOSE_WORDS[kind].title),
        ok: i18n.t(CLOSE_WORDS[kind].ok),
        cancel: i18n.t('chrome:closeDialog.cancel'),
      }
      const body = i18n.t(CLOSE_WORDS[kind].body, { count: live })
      if (live > 0) {
        asking.current = true
        try {
          if (!(await askWarning(body, words))) return
        } finally {
          asking.current = false
        }
      }
      dispatch({ type: 'closeTabs', ids, replacementId: nextTabId() })
      if (keep) dispatch({ type: 'activate', id: keep })
    },
    [],
  )

  /** A tab closed by hand, which asks first while its session runs. */
  const close = useCallback(
    (id: string) => {
      const { tabs } = current.current.deck
      if (moving.current.has(id)) return
      if (tabs.length === 1) release(id)
      else void closeTabs({ ids: [id], kind: 'one' }).catch(report)
    },
    [release, closeTabs],
  )

  /**
   * Hands a tab to another window, or to a new one. A live session keeps
   * running: the other window takes over its output, and this one lets go
   * without killing it. A session whose terminal cannot hand over stays put,
   * since adopting it without one would start the agent again.
   */
  const handOff = useCallback(
    async (id: string, destination: Destination) => {
      const tab = current.current.deck.tabs.find((entry) => entry.id === id)
      if (!tab || moving.current.has(id)) return
      moving.current.add(id)
      try {
        const terminal = await detachTerminal(id)
        if (tabSession(tab) && !terminal) return
        // An ended session has nothing left to hand over but its screen.
        const session = terminal && tab.exitCode === null ? id : null
        try {
          if (destination.kind === 'window') {
            const handoff = writeHandoff({
              tab,
              terminal,
              dropX: destination.x,
            })
            await sendToWindow(destination.label, handoff, session)
          } else {
            const handoff = writeHandoff({ tab, terminal, dropX: null })
            await openWindow({ handoff, session, grab: destination.grab })
          }
        } catch (error) {
          report(error)
          resumeTerminal(id)
          return
        }
        release(id)
      } finally {
        moving.current.delete(id)
      }
    },
    [release],
  )

  // A lone tab has nowhere to move to: its window would be left empty.
  const moveToNewWindow = useCallback(
    async (id: string) => {
      if (current.current.deck.tabs.length < 2) return
      await handOff(id, { kind: 'new' })
    },
    [handOff],
  )

  /**
   * A tab dragged off the strip and released. Where it lands is the
   * backend's answer, from the cursor's place on the desktop: another
   * window's strip takes it, and anywhere else gets a new window under the
   * cursor. A window's only tab has carried its window along all the drag,
   * so for it anywhere but a strip is already where it belongs.
   */
  const tearOff = useCallback(
    async (id: string, grab: Grab) => {
      // Off the strip is out of it, as in Chrome — over its own window too,
      // unless `drop` placed it in a column first. Escape, or bringing the tab
      // back to the strip, is how to keep it.
      const lone = current.current.deck.tabs.length === 1
      const target = await dropTarget(lone).catch(() => null)
      if (target?.kind === 'strip') {
        await handOff(id, { kind: 'window', label: target.label, x: target.x })
      } else if (!lone) {
        await handOff(id, { kind: 'new', grab: grab.inNewWindow })
      }
    },
    [handOff],
  )
  const closeActive = useCallback(
    () => close(deck.activeId),
    [close, deck.activeId],
  )
  const cycle = useCallback(
    (step: number) => dispatch({ type: 'cycle', step }),
    [],
  )
  const moveActive = useCallback(
    (step: number) => {
      const siblings = columnTabs(deck, focusedColumn(deck))
      const index = siblings.findIndex((tab) => tab.id === deck.activeId)
      dispatch({ type: 'move', id: deck.activeId, index: index + step })
    },
    [deck],
  )
  const openSettings = useCallback(
    () => dispatch({ type: 'openSettings', id: nextTabId() }),
    [],
  )
  /** Each tab's tree, as its pane last read it. */
  const [roots, setRoots] = useState<Record<string, string>>({})
  const onRoot = useCallback(
    (id: string, root: string) =>
      setRoots((known) =>
        known[id] === root ? known : { ...known, [id]: root },
      ),
    [],
  )
  const latestRoots = useRef(roots)
  useLayoutEffect(() => {
    latestRoots.current = roots
  }, [roots])
  const chromes = useRef(new Map<string, PaneChrome>())
  const register = useCallback((id: string, chrome: PaneChrome | null) => {
    if (chrome) chromes.current.set(id, chrome)
    else chromes.current.delete(id)
  }, [])
  /**
   * Writes a panel change to the tab and to every other column showing its
   * tree, so the columns stay alike. The tab's own column is skipped because
   * a card is about to bring the tab forward there. Each pane keeps its own
   * copy, so a column that leaves the tree keeps what was on screen.
   */
  const writePanels = useCallback((id: string, patch: Partial<TreeView>) => {
    const { deck } = current.current
    const known = latestRoots.current
    const root = known[id] ?? ''
    const column = deck.tabs.find((tab) => tab.id === id)?.column
    const others = root
      ? deck.shown.filter(
          (shownId, at) => at !== column && known[shownId] === root,
        )
      : []
    for (const target of [id, ...others]) {
      chromes.current.get(target)?.adopt(patch)
    }
  }, [])
  const focus = focusedColumn(deck)
  /** Puts a path in front of the session with the keyboard, if it is live. */
  const sendToKeyboard = useCallback(
    (path: string, suffix?: string) =>
      chromes.current.get(current.current.deck.activeId)?.send(path, suffix) ??
      false,
    [],
  )
  const togglePanel = useCallback(
    (panel: 'history' | 'review') => {
      const { deck } = current.current
      const tab = deck.tabs.find((entry) => entry.id === deck.activeId)
      if (!tab) return
      const open = panel === 'history' ? tab.historyOpen : tab.reviewOpen
      writePanels(tab.id, { [panel]: !open })
    },
    [writePanels],
  )
  const toggleHistory = useCallback(() => togglePanel('history'), [togglePanel])
  const toggleReview = useCallback(() => togglePanel('review'), [togglePanel])
  const {
    cards,
    raise,
    openNotice,
    dismissNotice,
    markNoticesSeen,
    onCollisions,
    reveal,
    clearReveal,
  } = useNotices({
    deck,
    settings,
    current,
    dispatch,
    openPanels: writePanels,
  })
  const update = useUpdate(settings.checkForUpdates)
  const updateControl = update && <UpdateButton update={update} />
  const card = useUpdateCard(update)
  // An update card arriving while the last column's corner is held would push
  // the cards under the pointer down, so it waits for the hold to end.
  const [cornerHeld, setCornerHeld] = useState(false)
  const { frozen: cardWasThere } = useFrozen(cornerHeld, () => card.shown)
  const updateCard = update && card.shown && cardWasThere !== false && (
    <UpdateCard update={update} onLater={card.later} />
  )
  const find = useCallback(
    () => dispatch({ type: 'setFind', id: deck.activeId, open: true }),
    [deck.activeId],
  )
  const activateIndex = useCallback(
    (index: number) => dispatch({ type: 'activateIndex', index }),
    [],
  )
  const focusColumn = useCallback(
    (step: number) => dispatch({ type: 'focusColumn', step }),
    [],
  )
  const nextWanting = useCallback(() => dispatch({ type: 'nextWanting' }), [])
  const panes = useRef<HTMLElement>(null)
  const gridWidth = useWidth(panes)
  /** Whether one more column would still be `MIN_COLUMN_PX` wide. */
  const room = gridWidth / (deck.shown.length + 1) >= MIN_COLUMN_PX
  const splitRight = useCallback(() => {
    if (room) dispatch({ type: 'split', id: nextTabId() })
  }, [room])

  useTabShortcuts({
    open,
    closeActive,
    cycle,
    moveActive,
    activateIndex,
    focusColumn,
    nextWanting,
    toggleHistory,
    toggleReview,
    find,
    splitRight,
    openSettings,
  })

  // Takes run one after another, so a caller awaiting this one knows every
  // tab queued before it has landed. The chain never rejects, so one failed
  // take does not stop every later one.
  const adopting = useRef(Promise.resolve())
  const takeHandoffs = useCallback(() => {
    adopting.current = adopting.current
      .then(() => adoptSent(dispatch))
      .catch(() => undefined)
    return adopting.current
  }, [])

  // The window regaining focus is how a cancelled close prompt is noticed:
  // `release` stored an empty deck before asking, and the tabs are still here.
  // It also means the user is looking at the active tab again, so a turn that
  // ended while they were in another app is no longer unread. A tab dropped
  // here is queued before this window is focused, so it is taken first: it is
  // the tab the user is now looking at, not the one it displaces.
  useEffect(() => {
    const markSeen = async () => {
      saveDeck(current.current.deck)
      await takeHandoffs()
      dispatch({ type: 'seen' })
      markNoticesSeen()
    }
    const onFocus = () => void markSeen()
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [takeHandoffs, markNoticesSeen])

  // Tabs sent here after this window drew. Taken once on subscribing as well,
  // for any that arrived between the first take and the listener.
  useEffect(() => {
    const unlisten = onHandoff(() => void takeHandoffs())
    void takeHandoffs()
    return () => void unlisten.then((stop) => stop())
  }, [takeHandoffs])

  useEffect(() => {
    const unlisten = onPtyExit(({ id, code }) => {
      dispatch({ type: 'exited', id, code })
      announceExit(current.current, id, code, dispatch)
      raise(id, { kind: 'stopped', code })
    })
    return () => void unlisten.then((stop) => stop())
  }, [raise])

  // A second launch was turned away and handed its directory here. It opens a
  // tab ready to start rather than started: the shell that ran `muster ~/proj`
  // asked for a place to work, not for an agent to be running in it.
  const defaults = useRef(settings)
  useLayoutEffect(() => {
    defaults.current = settings
  }, [settings])
  useEffect(() => {
    const unlisten = onOpenDirectory((cwd) =>
      dispatch({
        type: 'open',
        id: nextTabId(),
        start: {
          agentId: defaults.current.defaultAgentId,
          cwd,
          backend: defaults.current.defaultBackend,
          distro: defaults.current.defaultDistro,
          flags: '',
        },
      }),
    )
    return () => void unlisten.then((stop) => stop())
  }, [])

  const launch = (id: string) => (request: LaunchRequest) =>
    dispatch({
      type: 'start',
      id,
      title: request.title,
      session: {
        agentId: request.agent.id,
        agentName: request.agent.name,
        accent: request.agent.accent,
        program: request.agent.command,
        args: request.args,
        cwd: request.cwd,
        backend: request.backend,
        distro: request.distro,
        // The setting is the default and the request is the override: the
        // status bar's control and an in-tab resume both name the mode they
        // want, and everything else — the launcher, a record reopened on a
        // launcher tab — takes the preference.
        scrollback:
          request.scrollback ?? settings.terminalMode === 'scrollback',
      },
    })

  /** Each shown tab's tree as of the last pass, to tell who was there first. */
  const previousRoots = useRef(new Map<string, string>())
  /** The tab that last had the keyboard on each shared tree. */
  const [holders, setHolders] = useState<Record<string, string>>({})
  // A column arriving on a tree another column shows takes that column's view,
  // so the tree's columns stay alike. A layout effect because the views are
  // the panes' own state, and the arrival must not paint with its old one.
  useLayoutEffect(() => {
    const now = new Map(deck.shown.map((id) => [id, roots[id] ?? '']))
    const syncs = joinSyncs({
      now,
      previous: previousRoots.current,
      activeId: deck.activeId,
    })
    previousRoots.current = now
    for (const { from, to } of syncs) {
      const view = chromes.current.get(from)?.read()
      if (!view) continue
      for (const id of to) chromes.current.get(id)?.adopt(view)
    }
  }, [deck.shown, deck.activeId, roots])
  const activeRoot = roots[deck.activeId] ?? ''
  useKeyChange([deck.activeId, activeRoot], () => {
    if (activeRoot) {
      setHolders((known) => ({ ...known, [activeRoot]: deck.activeId }))
    }
  })

  /** Where each run's footer is drawn, by `slotKey`. */
  const [slots, setSlots] = useState<Record<string, HTMLElement>>({})
  const onSlot = useCallback(
    (key: string, node: HTMLElement | null) =>
      setSlots((known) => {
        if (node) return known[key] === node ? known : { ...known, [key]: node }
        const { [key]: _gone, ...rest } = known
        return rest
      }),
    [],
  )

  const columnsNow = {
    shown: deck.shown,
    roots: deck.shown.map((id) => roots[id] ?? ''),
    focus,
  }
  const leads = panelLeads(columnsNow, holders)
  const owners = footerOwners(columnsNow)
  /** Where each tab that draws a footer draws it. */
  const footers = new Map(
    owners.map(({ run, owner }) => [owner, slots[slotKey(run)] ?? null]),
  )

  const columns = deck.shown.length
  const lastShownId = deck.shown[columns - 1]
  /** Whether the find bar is in the update card's corner, to clear it. */
  const findOpenAtRight = deck.tabs.some(
    (tab) => tab.id === lastShownId && tab.findOpen && tabSession(tab),
  )
  useStripReport(panes)
  /**
   * The widths a column edge being dragged would leave, while one is. A
   * column opened or closed mid-drag makes it describe another layout, and
   * the deck's own widths are drawn instead.
   */
  const [preview, setPreview] = useState<number[] | null>(null)
  const widths = preview?.length === columns ? preview : columnWidths(deck)

  /** Where a tab dragged across the window would land, while one is. */
  const [landing, setLanding] = useState<ColumnPlace | null>(null)
  const placeFor = useCallback(
    (id: string, point: Point) =>
      landingFor({
        deck: current.current.deck,
        id,
        place: columnPlaceAt(point),
        room,
      }),
    [room],
  )
  const hover = useCallback(
    (id: string, point: Point | null) => {
      const next = point && placeFor(id, point)
      setLanding((shown) => (samePlace(shown, next) ? shown : next))
    },
    [placeFor],
  )
  const drop = useCallback(
    (id: string, point: Point) => {
      setLanding(null)
      const place = placeFor(id, point)
      if (!place) return false
      dispatch(
        'index' in place
          ? {
              type: 'moveToColumn',
              id,
              column: place.column,
              index: place.index,
            }
          : {
              type: 'moveToColumn',
              id,
              column: place.column + (place.zone === 'right' ? 1 : 0),
              split: place.zone !== 'middle',
              of: place.column,
            },
      )
      return true
    },
    [placeFor],
  )

  // Every tab with a session, for the one comparison no tab can make about
  // itself. Built here because this is the only place that holds the deck.
  const watched: FleetTab[] = deck.tabs.flatMap((tab) => {
    const session = tabSession(tab)
    // A tab keeps its session after the process exits, so gate on the exit
    // code too: a dead tab has no working tree anyone is racing for, and it
    // would otherwise keep warning about a file nothing is editing.
    return session && tab.exitCode === null
      ? [{ id: tab.id, title: tab.title, cwd: session.cwd }]
      : []
  })

  return (
    <main
      ref={panes}
      // One grid for every strip and pane, never wider than the window: see
      // the pane and far-right invariants in AGENTS.md.
      className="relative grid h-full overflow-hidden"
      style={{
        // A column never draws narrower than `MIN_COLUMN_PX` while the window
        // has room for every column at that width. The factors are scaled so
        // the narrowest is 1: once a column sits at its floor, grid hands the
        // rest out only in the share the others' factors add up to, and
        // factors summing under 1 would leave the row's end empty.
        gridTemplateColumns: widths
          .map(
            (width) =>
              `minmax(min(${MIN_COLUMN_PX}px, ${100 / columns}%), ${width / Math.min(...widths)}fr)`,
          )
          .join(' '),
        gridTemplateRows: 'auto minmax(0, 1fr) auto',
      }}
    >
      {deck.shown.map((shownId, column) => (
        <TabStrip
          key={column}
          column={column}
          last={column === columns - 1}
          focused={column === focus}
          lone={deck.tabs.length === 1}
          canSplit={room}
          tabs={columnTabs(deck, column)}
          activeId={shownId}
          joinAt={
            landing?.column === column && 'index' in landing
              ? landing.index
              : null
          }
          onSelect={(id) => dispatch({ type: 'activate', id })}
          onMove={(id, index) => dispatch({ type: 'move', id, index })}
          onMoveToNewWindow={(id) => void moveToNewWindow(id)}
          onTearOff={tearOff}
          onClose={close}
          onCloseAll={() =>
            void closeTabs({
              ids: columnTabs(deck, column).map((tab) => tab.id),
              kind: 'all',
            }).catch(report)
          }
          onCloseOthers={(id) =>
            void closeTabs({
              ids: columnTabs(deck, column)
                .filter((tab) => tab.id !== id)
                .map((tab) => tab.id),
              kind: 'others',
              keep: id,
            }).catch(report)
          }
          onOpen={() => dispatch({ type: 'open', id: nextTabId(), column })}
          onSplit={() => dispatch({ type: 'split', id: nextTabId(), column })}
          onMoveToNewColumn={(id) =>
            dispatch({
              type: 'moveToColumn',
              id,
              column: column + 1,
              split: true,
            })
          }
          onHover={hover}
          onDrop={drop}
        />
      ))}
      {updateCard && (
        // Over every column, so the card keeps the window's top-right corner
        // however many there are; below the strips, which stay clickable.
        // Before the panes in the DOM at the same `z-20`, so what a pane opens
        // over its terminal — an image, the find bar — still draws over it.
        <div
          className="pointer-events-none relative z-20"
          style={{ gridColumn: '1 / -1', gridRow: 2 }}
        >
          <div ref={shareHeight} className={cornerBox(findOpenAtRight)}>
            {updateCard}
          </div>
        </div>
      )}
      <CollisionProvider
        tabs={watched}
        pollSeconds={settings.gitPollSeconds}
        onChange={onCollisions}
      >
        {byId(deck.tabs).map((tab) => {
          const shown = deck.shown[tab.column] === tab.id
          const root = shown ? (roots[tab.id] ?? '') : ''
          const lead = leads.get(root)
          const drawsPanels = !lead || lead === tab.id
          return (
            <Pane
              key={tab.id}
              tab={tab}
              active={tab.id === deck.activeId}
              shown={shown}
              onActivate={() => dispatch({ type: 'activate', id: tab.id })}
              onLaunch={launch(tab.id)}
              onOpenSettings={openSettings}
              updateControl={updateControl}
              underUpdateCard={Boolean(updateCard) && tab.id === lastShownId}
              onCornerHold={tab.id === lastShownId ? setCornerHeld : undefined}
              dispatch={dispatch}
              onNotice={raise}
              notices={
                tab.id === deck.activeId
                  ? { cards, onOpen: openNotice, onDismiss: dismissNotice }
                  : undefined
              }
              reveal={reveal?.tabId === tab.id ? reveal : null}
              onRevealed={clearReveal}
              panels={drawsPanels}
              panelKeys={
                tab.id === deck.activeId ||
                (drawsPanels && Boolean(root) && root === activeRoot)
              }
              writePanels={writePanels}
              sendToKeyboard={sendToKeyboard}
              footer={footers.get(tab.id) ?? null}
              onRoot={onRoot}
              register={register}
            />
          )
        })}
      </CollisionProvider>
      {owners.map(({ run }) => (
        <FooterSlot key={slotKey(run)} run={run} onSlot={onSlot} />
      ))}
      <ColumnEdges
        grid={panes}
        widths={widths}
        min={MIN_COLUMN_PX}
        onPreview={setPreview}
        onResize={(next) => dispatch({ type: 'resize', widths: next })}
      />
      {landing && 'zone' in landing && <DropZone place={landing} />}
    </main>
  )
}

/**
 * The panes in an order no drag can change. Reordering keyed children makes
 * React move their DOM nodes, and a moved node loses its scroll position and
 * focus — every pane is mounted, so a drag in a strip would disturb
 * terminals nobody touched. Each pane names its own grid cell, so their order
 * shows nowhere.
 */
const byId = (tabs: Tab[]) =>
  [...tabs].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))

/**
 * The element's width, kept current. Synchronises with the layout, which
 * nothing in React owns.
 */
function useWidth(element: RefObject<HTMLElement | null>) {
  const [width, setWidth] = useState(0)
  useEffect(() => {
    const node = element.current
    if (!node) return
    const observer = new ResizeObserver(() => setWidth(node.clientWidth))
    observer.observe(node)
    return () => observer.disconnect()
  }, [element])
  return width
}

/** The narrowest a column is opened at: a terminal of about 40 columns. */
const MIN_COLUMN_PX = 320

/**
 * Where a dragged tab released over `place` would land in this window, or
 * `null` where releasing it tears it off instead: outside every column, in
 * its own column's middle, and always for the window's only tab, which
 * carries its window. An edge opens a column where the columns still fit — a column's
 * only tab moving never adds one — and where that changes something: a
 * column's only tab beside its own place would land where it already is.
 * Where an edge cannot, it is that column's middle.
 */
function landingFor({
  deck,
  id,
  place,
  room,
}: {
  deck: Deck
  id: string
  place: ColumnPlace | null
  room: boolean
}): ColumnPlace | null {
  const tab = deck.tabs.find((entry) => entry.id === id)
  if (!place || !tab || deck.tabs.length === 1) return null
  const own = place.column === tab.column
  if ('index' in place) return own ? null : place
  const alone = columnTabs(deck, tab.column).length === 1
  const target = place.column + (place.zone === 'right' ? 1 : 0)
  const stays = alone && (target === tab.column || target === tab.column + 1)
  const splits = place.zone !== 'middle' && (room || alone) && !stays
  if (splits) return place
  return own ? null : { column: place.column, zone: 'middle' }
}

const samePlace = (a: ColumnPlace | null, b: ColumnPlace | null) =>
  a?.column === b?.column &&
  (a && 'index' in a ? a.index : a?.zone) ===
    (b && 'index' in b ? b.index : b?.zone)

/** The half of a column a tab released here would take, or all of it. */
function DropZone({
  place,
}: {
  place: Extract<ColumnPlace, { zone: unknown }>
}) {
  const half =
    place.zone === 'left'
      ? 'mr-[50%]'
      : place.zone === 'right'
        ? 'ml-[50%]'
        : ''
  return (
    <div
      aria-hidden="true"
      style={{ gridColumn: place.column + 1, gridRow: 2 }}
      className={`pointer-events-none z-10 border-2 border-primary bg-primary/10 ${half}`}
    />
  )
}

const slotKey = (run: TreeRun) => `${run.first}:${run.last}`

/** Where a run's footer is drawn, across every column in the run. */
function FooterSlot({
  run,
  onSlot,
}: {
  run: TreeRun
  onSlot: (key: string, node: HTMLElement | null) => void
}) {
  const key = slotKey(run)
  const ref = useCallback(
    (node: HTMLDivElement | null) => onSlot(key, node),
    [onSlot, key],
  )
  return (
    <div
      ref={ref}
      style={{ gridColumn: `${run.first + 1} / ${run.last + 2}`, gridRow: 3 }}
      className={`min-w-0 ${run.first > 0 ? 'border-l border-line' : ''}`}
    />
  )
}

/** Where a tab is handed: a new window, or a point on another one's strip. */
type Destination =
  { kind: 'new'; grab?: Point } | { kind: 'window'; label: string; x: number }

/** Adopts the tabs other windows have queued for this one. */
async function adoptSent(dispatch: (action: DeckAction) => void) {
  for (const { tab, dropX } of await adoptHandoffs()) {
    const place = dropX === null ? undefined : stripPlaceAt(dropX)
    dispatch({ type: 'adopt', tab, ...place })
  }
}

/** The tabs a window opens with: any sent to it, else what it last showed. */
const initialTabs = (adopted: Tab[]): Deck =>
  adopted.length > 0
    ? arrangeDeck(
        // One tab per id: an id keys a pane and its session, so a tab handed
        // over twice opens once.
        [...new Map(adopted.map((tab) => [tab.id, tab])).values()].map(
          (tab) => ({ ...tab, attention: false }),
        ),
        { activeId: adopted[adopted.length - 1].id },
      )
    : loadDeck(nextTabId)

/**
 * Publishes the update card's height to the grid, for the pane under it to
 * start its own cards below: the panes are the overlay's siblings, so only
 * their common ancestor reaches them.
 */
function shareHeight(card: HTMLDivElement | null) {
  const grid = card?.closest('main')
  if (!card || !grid) return
  const publish = () =>
    grid.style.setProperty('--update-card-height', `${card.offsetHeight}px`)
  publish()
  const observer = new ResizeObserver(publish)
  observer.observe(card)
  return () => observer.disconnect()
}
