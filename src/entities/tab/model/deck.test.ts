import { expect, test } from 'bun:test'

import { i18n } from '../../../shared/i18n/i18n'
import {
  columnTabs,
  columnWidths,
  focusedColumn,
  type AgentStatus,
  type Deck,
  deckReducer,
  initialDeck,
  type Session,
  tabDetail,
  tabLabel,
  tabSession,
  tabSignal,
  endedCode,
} from './deck'

const labels = i18n.getFixedT('en-US', 'chrome')

const session: Session = {
  agentId: 'claude',
  agentName: 'Claude Code',
  accent: '#d97757',
  program: 'claude',
  args: ['--continue'],
  cwd: '/work/repo',
  backend: 'native',
  distro: '',
  scrollback: false,
}

/** A deck of n tabs, ids tab-1..tab-n, with the first active. */
function deckOf(count: number): Deck {
  let deck = initialDeck('tab-1')
  for (let index = 2; index <= count; index += 1) {
    deck = deckReducer(deck, { type: 'open', id: `tab-${index}` })
  }
  return deckReducer(deck, { type: 'activate', id: 'tab-1' })
}

test('starts with one launcher tab, active', () => {
  const deck = initialDeck('tab-1')
  expect(deck.tabs).toHaveLength(1)
  expect(deck.activeId).toBe('tab-1')
  expect(deck.tabs[0].content.type).toBe('launcher')
})

test('opening focuses the new tab', () => {
  const deck = deckReducer(initialDeck('tab-1'), { type: 'open', id: 'tab-2' })
  expect(deck.tabs.map((tab) => tab.id)).toEqual(['tab-1', 'tab-2'])
  expect(deck.activeId).toBe('tab-2')
})

test('closing the active tab focuses the one that takes its place', () => {
  const deck = deckReducer(deckOf(3), { type: 'activate', id: 'tab-2' })
  const closed = deckReducer(deck, {
    type: 'close',
    id: 'tab-2',
    replacementId: 'fresh',
  })
  expect(closed.tabs.map((tab) => tab.id)).toEqual(['tab-1', 'tab-3'])
  expect(closed.activeId).toBe('tab-3')
})

test("closing a column's other tabs leaves the other columns alone", () => {
  const deck = deckReducer(deckOf(3), {
    type: 'moveToColumn',
    id: 'tab-3',
    column: 1,
    split: true,
  })
  const closed = deckReducer(deck, {
    type: 'closeTabs',
    ids: ['tab-1'],
    replacementId: 'fresh',
  })
  expect(closed.tabs.map((tab) => tab.id)).toEqual(['tab-2', 'tab-3'])
  expect(closed.shown).toEqual(['tab-2', 'tab-3'])
})

test('closing the last tab in the strip falls back to its neighbour', () => {
  const deck = deckReducer(deckOf(2), { type: 'activate', id: 'tab-2' })
  expect(
    deckReducer(deck, { type: 'close', id: 'tab-2', replacementId: 'fresh' })
      .activeId,
  ).toBe('tab-1')
})

test('closing an inactive tab keeps the focus where it was', () => {
  const closed = deckReducer(deckOf(3), {
    type: 'close',
    id: 'tab-3',
    replacementId: 'fresh',
  })
  expect(closed.activeId).toBe('tab-1')
})

test('closing the only tab leaves a fresh launcher tab', () => {
  const closed = deckReducer(initialDeck('tab-1'), {
    type: 'close',
    id: 'tab-1',
    replacementId: 'fresh',
  })
  expect(closed.tabs.map((tab) => tab.id)).toEqual(['fresh'])
  expect(closed.activeId).toBe('fresh')
})

test('closing all tabs leaves one fresh launcher tab in one column', () => {
  const deck = deckReducer(deckOf(3), {
    type: 'moveToColumn',
    id: 'tab-3',
    column: 1,
    split: true,
  })
  const closed = deckReducer(deck, {
    type: 'closeTabs',
    ids: deck.tabs.map((tab) => tab.id),
    replacementId: 'fresh',
  })
  expect(closed).toEqual(initialDeck('fresh'))
})

test("closing all of a column's tabs removes the column and leaves the rest", () => {
  const deck = deckReducer(deckOf(3), {
    type: 'moveToColumn',
    id: 'tab-3',
    column: 1,
    split: true,
  })
  const closed = deckReducer(deck, {
    type: 'closeTabs',
    ids: ['tab-1', 'tab-2'],
    replacementId: 'fresh',
  })
  expect(closed.tabs.map((tab) => [tab.id, tab.column])).toEqual([['tab-3', 0]])
  expect(closed.shown).toEqual(['tab-3'])
  expect(closed.activeId).toBe('tab-3')
})

test('closing all tabs spares a tab that arrived after they were named', () => {
  const closed = deckReducer(deckOf(3), {
    type: 'closeTabs',
    ids: ['tab-1', 'tab-2'],
    replacementId: 'fresh',
  })
  expect(closed.tabs.map((tab) => tab.id)).toEqual(['tab-3'])
  expect(closed.activeId).toBe('tab-3')
})

test('closing an unknown tab changes nothing', () => {
  const deck = deckOf(2)
  expect(
    deckReducer(deck, { type: 'close', id: 'ghost', replacementId: 'fresh' }),
  ).toBe(deck)
})

test('cycling wraps in both directions', () => {
  const deck = deckOf(3)
  expect(deckReducer(deck, { type: 'cycle', step: -1 }).activeId).toBe('tab-3')
  expect(deckReducer(deck, { type: 'cycle', step: 1 }).activeId).toBe('tab-2')
})

test('index 9 activates the last tab, Chrome-style', () => {
  expect(
    deckReducer(deckOf(4), { type: 'activateIndex', index: -1 }).activeId,
  ).toBe('tab-4')
})

test('an out-of-range index is ignored', () => {
  const deck = deckOf(2)
  expect(deckReducer(deck, { type: 'activateIndex', index: 7 })).toBe(deck)
})

test('starting a session titles the tab and records the launch', () => {
  const deck = deckReducer(initialDeck('tab-1'), {
    type: 'start',
    id: 'tab-1',
    session,
    title: 'repo',
  })
  expect(deck.tabs[0].title).toBe('repo')
  expect(tabSession(deck.tabs[0])).toEqual(session)
})

test('workspace polls retitle the tab and flag uncommitted work', () => {
  let deck = deckReducer(initialDeck('tab-1'), {
    type: 'start',
    id: 'tab-1',
    session,
    title: 'repo',
  })
  deck = deckReducer(deck, {
    type: 'workspace',
    id: 'tab-1',
    label: 'repo',
    branch: 'main',
    dirty: true,
  })
  expect(deck.tabs[0]).toMatchObject({
    title: 'repo',
    detail: 'main',
    dirty: true,
  })
})

test('a failed exit is reported with its code and survives later polls', () => {
  let deck = deckReducer(initialDeck('tab-1'), {
    type: 'start',
    id: 'tab-1',
    session,
    title: 'repo',
  })
  deck = deckReducer(deck, { type: 'exited', id: 'tab-1', code: 130 })
  expect(tabDetail(deck.tabs[0], labels)).toBe('exited 130')

  deck = deckReducer(deck, {
    type: 'workspace',
    id: 'tab-1',
    label: 'repo',
    branch: 'main',
    dirty: false,
  })
  expect(tabDetail(deck.tabs[0], labels)).toBe('exited 130')
})

test("a clean exit reads as plain 'exited'", () => {
  const deck = deckReducer(initialDeck('tab-1'), {
    type: 'exited',
    id: 'tab-1',
    code: 0,
  })
  expect(tabDetail(deck.tabs[0], labels)).toBe('exited')
})

test('a running tab shows its branch as its detail', () => {
  const deck = deckReducer(initialDeck('tab-1'), {
    type: 'workspace',
    id: 'tab-1',
    label: 'repo',
    branch: 'main',
    dirty: false,
  })
  expect(tabDetail(deck.tabs[0], labels)).toBe('main')
})

test('an untitled tab is labelled in the language it is given', () => {
  const deck = initialDeck('tab-1')
  expect(tabLabel(deck.tabs[0], labels)).toBe('New session')
  const ja = i18n.getFixedT('ja', 'chrome')
  expect(tabLabel(deck.tabs[0], ja)).toBe(ja('tab.newSession'))
})

test('history starts closed', () => {
  expect(initialDeck('tab-1').tabs[0].historyOpen).toBe(false)
})

test("setting history moves only that tab's drawer", () => {
  let deck = deckOf(2)
  deck = deckReducer(deck, { type: 'setHistory', id: 'tab-1', open: true })
  expect(deck.tabs.map((tab) => tab.historyOpen)).toEqual([true, false])

  deck = deckReducer(deck, { type: 'setHistory', id: 'tab-1', open: false })
  expect(deck.tabs[0].historyOpen).toBe(false)
})

test('an open drawer survives switching tabs and workspace polls', () => {
  let deck = deckReducer(deckOf(2), {
    type: 'setHistory',
    id: 'tab-1',
    open: true,
  })
  deck = deckReducer(deck, { type: 'activate', id: 'tab-2' })
  deck = deckReducer(deck, {
    type: 'workspace',
    id: 'tab-1',
    label: 'repo',
    branch: 'main',
    dirty: false,
  })
  expect(deck.tabs[0].historyOpen).toBe(true)
})

test('settings open in a tab of their own', () => {
  const deck = deckReducer(initialDeck('tab-1'), {
    type: 'openSettings',
    id: 'settings-tab',
  })
  expect(deck.tabs.map((tab) => tab.content.type)).toEqual([
    'launcher',
    'settings',
  ])
  expect(tabLabel(deck.tabs[1], labels)).toBe('Settings')
  expect(deck.activeId).toBe('settings-tab')
})

test('asking for settings twice focuses the tab already open', () => {
  let deck = deckReducer(initialDeck('tab-1'), {
    type: 'openSettings',
    id: 'settings-tab',
  })
  deck = deckReducer(deck, { type: 'activate', id: 'tab-1' })
  deck = deckReducer(deck, { type: 'openSettings', id: 'another-settings-tab' })
  expect(deck.tabs).toHaveLength(2)
  expect(deck.activeId).toBe('settings-tab')
})

test('closing settings leaves the other tabs alone', () => {
  let deck = deckReducer(deckOf(2), {
    type: 'openSettings',
    id: 'settings-tab',
  })
  deck = deckReducer(deck, {
    type: 'close',
    id: 'settings-tab',
    replacementId: 'fresh',
  })
  expect(deck.tabs.map((tab) => tab.id)).toEqual(['tab-1', 'tab-2'])
})

test('starting a session turns a launcher tab into a session tab', () => {
  const deck = deckReducer(initialDeck('tab-1'), {
    type: 'start',
    id: 'tab-1',
    session,
    title: 'repo',
  })
  expect(deck.tabs[0].content.type).toBe('session')
})

test('a tab starts with nothing demanding attention', () => {
  expect(initialDeck('tab-1').tabs[0].attention).toBe(false)
})

test('a background tab can be marked as waiting', () => {
  const deck = deckReducer(deckOf(2), { type: 'attention', id: 'tab-2' })
  expect(deck.tabs.map((tab) => tab.attention)).toEqual([false, true])
})

test('looking at a tab acknowledges its notice', () => {
  let deck = deckReducer(deckOf(2), { type: 'attention', id: 'tab-2' })
  deck = deckReducer(deck, { type: 'activate', id: 'tab-2' })
  expect(deck.tabs[1].attention).toBe(false)
})

test('cycling to a waiting tab acknowledges it too', () => {
  let deck = deckReducer(deckOf(3), { type: 'attention', id: 'tab-2' })
  deck = deckReducer(deck, { type: 'cycle', step: 1 })
  expect(deck.activeId).toBe('tab-2')
  expect(deck.tabs[1].attention).toBe(false)
})

test('jumping by index acknowledges the tab it lands on', () => {
  let deck = deckReducer(deckOf(3), { type: 'attention', id: 'tab-3' })
  deck = deckReducer(deck, { type: 'activateIndex', index: -1 })
  expect(deck.tabs[2].attention).toBe(false)
})

test('acknowledging one tab leaves other waiting tabs marked', () => {
  let deck = deckReducer(deckOf(3), { type: 'attention', id: 'tab-2' })
  deck = deckReducer(deck, { type: 'attention', id: 'tab-3' })
  deck = deckReducer(deck, { type: 'activate', id: 'tab-2' })
  expect(deck.tabs.map((tab) => tab.attention)).toEqual([false, false, true])
})

test('regaining window focus reads the active tab and no other', () => {
  let deck = deckReducer(deckOf(2), { type: 'attention', id: 'tab-1' })
  deck = deckReducer(deck, { type: 'attention', id: 'tab-2' })
  deck = deckReducer(deck, { type: 'seen' })
  expect(deck.tabs.map((tab) => tab.attention)).toEqual([false, true])
})

test('regaining window focus reads the tab every column shows', () => {
  let deck = moveActiveRight(deckOf(3))
  for (const id of ['tab-1', 'tab-2', 'tab-3']) {
    deck = deckReducer(deck, { type: 'attention', id })
  }
  deck = deckReducer(deck, { type: 'seen' })
  expect(deck.shown).toEqual(['tab-2', 'tab-1'])
  expect(deck.tabs.map((tab) => [tab.id, tab.attention])).toEqual([
    ['tab-2', false],
    ['tab-3', true],
    ['tab-1', false],
  ])
})

test('a tab adopted from another window arrives read, since it comes forward', () => {
  const moved = { ...deckOf(1).tabs[0], id: 'moved', attention: true }
  const deck = deckReducer(deckOf(2), { type: 'adopt', tab: moved })
  expect(deck.tabs.at(-1)?.attention).toBe(false)
})

test('a turn that ended unseen reads as unread until the tab is looked at', () => {
  let deck = deckReducer(deckOf(2), {
    type: 'status',
    id: 'tab-2',
    status: 'waiting',
  })
  deck = deckReducer(deck, { type: 'attention', id: 'tab-2' })
  expect(tabSignal(deck.tabs[1])).toBe('unread')
  deck = deckReducer(deck, { type: 'activate', id: 'tab-2' })
  expect(tabSignal(deck.tabs[1])).toBe('waiting')
})

test('a new turn outranks an unread one on the dot', () => {
  let deck = deckReducer(deckOf(2), { type: 'attention', id: 'tab-2' })
  deck = deckReducer(deck, { type: 'status', id: 'tab-2', status: 'working' })
  expect(tabSignal(deck.tabs[1])).toBe('working')
})

test('a question outranks an unread turn, and survives being looked at', () => {
  let deck = deckReducer(deckOf(2), { type: 'attention', id: 'tab-2' })
  deck = deckReducer(deck, { type: 'status', id: 'tab-2', status: 'asking' })
  expect(tabSignal(deck.tabs[1])).toBe('asking')
  deck = deckReducer(deck, { type: 'activate', id: 'tab-2' })
  expect(tabSignal(deck.tabs[1])).toBe('asking')
})

test('a session that exits mid-question is no longer asking', () => {
  let deck = deckReducer(deckOf(1), {
    type: 'status',
    id: 'tab-1',
    status: 'asking',
  })
  deck = deckReducer(deck, { type: 'exited', id: 'tab-1', code: 0 })
  expect(deck.tabs[0].status).toBe('waiting')
})

test('an ended agent says so on the dot, seen or not, whatever it last reported', () => {
  let deck = deckReducer(deckOf(2), {
    type: 'status',
    id: 'tab-2',
    status: 'working',
  })
  deck = deckReducer(deck, { type: 'exited', id: 'tab-2', code: 1 })
  deck = deckReducer(deck, { type: 'attention', id: 'tab-2' })
  expect(tabSignal(deck.tabs[1])).toBe('exited')
  deck = deckReducer(deck, { type: 'activate', id: 'tab-2' })
  expect(tabSignal(deck.tabs[1])).toBe('exited')
})

test('an agent that hands back has ended, though the shell after it still shows its work', () => {
  let deck = deckReducer(deckOf(1), {
    type: 'handedBack',
    id: 'tab-1',
    code: 2,
  })
  expect(tabSignal(deck.tabs[0])).toBe('exited')
  expect(endedCode(deck.tabs[0])).toBe(2)
  deck = deckReducer(deck, { type: 'status', id: 'tab-1', status: 'working' })
  expect(tabSignal(deck.tabs[0])).toBe('working')
  deck = deckReducer(deck, { type: 'status', id: 'tab-1', status: 'waiting' })
  expect(tabSignal(deck.tabs[0])).toBe('exited')
  deck = deckReducer(deck, { type: 'exited', id: 'tab-1', code: 0 })
  expect(endedCode(deck.tabs[0])).toBe(0)
  deck = deckReducer(deck, { type: 'relaunch', id: 'tab-1' })
  expect(tabSignal(deck.tabs[0])).toBeNull()
})

test('the next tab that wants you includes one whose agent ended unseen', () => {
  let deck = deckReducer(deckOf(2), { type: 'exited', id: 'tab-2', code: 1 })
  deck = deckReducer(deck, { type: 'attention', id: 'tab-2' })
  expect(deckReducer(deck, { type: 'nextWanting' }).activeId).toBe('tab-2')
})

test('a tab that announces nothing has no signal', () => {
  expect(tabSignal(initialDeck('tab-1').tabs[0])).toBeNull()
})

test('a tab can go back to the launcher after its session ends', () => {
  let deck = deckReducer(initialDeck('tab-1'), {
    type: 'start',
    id: 'tab-1',
    session,
    title: 'repo',
  })
  deck = deckReducer(deck, { type: 'exited', id: 'tab-1', code: 1 })
  deck = deckReducer(deck, { type: 'relaunch', id: 'tab-1' })

  expect(deck.tabs[0].content.type).toBe('launcher')
  expect(tabLabel(deck.tabs[0], labels)).toBe('New session')
})

test('going back to the launcher clears everything the dead session left', () => {
  let deck = deckReducer(initialDeck('tab-1'), {
    type: 'start',
    id: 'tab-1',
    session,
    title: 'repo',
  })
  deck = deckReducer(deck, {
    type: 'workspace',
    id: 'tab-1',
    label: 'repo',
    branch: 'main',
    dirty: true,
  })
  deck = deckReducer(deck, { type: 'setHistory', id: 'tab-1', open: true })
  deck = deckReducer(deck, { type: 'exited', id: 'tab-1', code: 130 })
  deck = deckReducer(deck, { type: 'attention', id: 'tab-1' })
  deck = deckReducer(deck, { type: 'relaunch', id: 'tab-1' })

  expect(deck.tabs[0]).toMatchObject({
    detail: '',
    dirty: false,
    exitCode: null,
    attention: false,
    historyOpen: false,
    reviewOpen: false,
  })
})

test('going back keeps the tab in place rather than opening a new one', () => {
  let deck = deckOf(3)
  deck = deckReducer(deck, {
    type: 'start',
    id: 'tab-2',
    session,
    title: 'repo',
  })
  deck = deckReducer(deck, { type: 'relaunch', id: 'tab-2' })

  expect(deck.tabs.map((tab) => tab.id)).toEqual(['tab-1', 'tab-2', 'tab-3'])
})

test('a new tab opens with the search bar closed', () => {
  expect(initialDeck('tab-1').tabs[0].findOpen).toBe(false)
})

test('opening search on an already-open bar leaves it open, so the shortcut refocuses', () => {
  let deck = initialDeck('tab-1')
  deck = deckReducer(deck, { type: 'setFind', id: 'tab-1', open: true })
  deck = deckReducer(deck, { type: 'setFind', id: 'tab-1', open: true })
  expect(deck.tabs[0].findOpen).toBe(true)
})

test('closing search leaves the history drawer alone', () => {
  let deck = initialDeck('tab-1')
  deck = deckReducer(deck, { type: 'setHistory', id: 'tab-1', open: true })
  deck = deckReducer(deck, { type: 'setFind', id: 'tab-1', open: true })
  deck = deckReducer(deck, { type: 'setFind', id: 'tab-1', open: false })
  expect(deck.tabs[0].findOpen).toBe(false)
  expect(deck.tabs[0].historyOpen).toBe(true)
})

test('a search opened on the launcher does not carry into the session it starts', () => {
  let deck = initialDeck('tab-1')
  deck = deckReducer(deck, { type: 'setFind', id: 'tab-1', open: true })
  deck = deckReducer(deck, {
    type: 'start',
    id: 'tab-1',
    session: {
      agentId: 'claude',
      agentName: 'Claude Code',
      accent: '#d97757',
      program: 'claude',
      args: [],
      cwd: '/work',
      backend: 'native',
      distro: '',
      scrollback: false,
    },
    title: 'work',
  })
  expect(deck.tabs[0].findOpen).toBe(false)
})

test('a change that changes nothing leaves the deck identical', () => {
  // The git poll dispatches `workspace` per tab per interval whether or not the
  // tree moved, and a new deck identity reads as "something happened" — which
  // is what made it write to localStorage every few seconds.
  const deck = deckReducer(initialDeck('tab-1'), {
    type: 'workspace',
    id: 'tab-1',
    label: 'muster',
    branch: 'main',
    dirty: false,
  })
  const again = deckReducer(deck, {
    type: 'workspace',
    id: 'tab-1',
    label: 'muster',
    branch: 'main',
    dirty: false,
  })
  expect(again).toBe(deck)
})

test('a real change still produces a new deck', () => {
  const deck = initialDeck('tab-1')
  const moved = deckReducer(deck, {
    type: 'workspace',
    id: 'tab-1',
    label: 'muster',
    branch: 'main',
    dirty: true,
  })
  expect(moved).not.toBe(deck)
  expect(moved.tabs[0].dirty).toBe(true)
})

test('an action for a tab that is gone leaves the deck alone', () => {
  const deck = initialDeck('tab-1')
  expect(deckReducer(deck, { type: 'attention', id: 'tab-404' })).toBe(deck)
})

test('the review panel starts closed', () => {
  expect(initialDeck('tab-1').tabs[0].reviewOpen).toBe(false)
})

test("setting review moves only that tab's panel", () => {
  let deck = deckOf(2)
  deck = deckReducer(deck, { type: 'setReview', id: 'tab-1', open: true })
  expect(deck.tabs.map((tab) => tab.reviewOpen)).toEqual([true, false])

  deck = deckReducer(deck, { type: 'setReview', id: 'tab-1', open: false })
  expect(deck.tabs[0].reviewOpen).toBe(false)
})

test('a changed path clicked in the output opens the panel, open or not', () => {
  // The click is a request to see that diff, so it must not toggle the panel
  // shut when it happens to be open already.
  let deck = initialDeck('tab-1')
  deck = deckReducer(deck, { type: 'setReview', id: 'tab-1', open: true })
  deck = deckReducer(deck, { type: 'setReview', id: 'tab-1', open: true })
  expect(deck.tabs[0].reviewOpen).toBe(true)
})

test('review and history are independent drawers', () => {
  let deck = initialDeck('tab-1')
  deck = deckReducer(deck, { type: 'setReview', id: 'tab-1', open: true })
  deck = deckReducer(deck, { type: 'setHistory', id: 'tab-1', open: true })
  expect(deck.tabs[0]).toMatchObject({ reviewOpen: true, historyOpen: true })
})

test('a review panel left open does not follow a relaunched tab', () => {
  // The panel reads the session's directory, and a relaunched tab has none
  // until it is started again.
  let deck = deckReducer(initialDeck('tab-1'), {
    type: 'start',
    id: 'tab-1',
    session,
    title: 'repo',
  })
  deck = deckReducer(deck, { type: 'setReview', id: 'tab-1', open: true })
  deck = deckReducer(deck, { type: 'relaunch', id: 'tab-1' })
  expect(deck.tabs[0].reviewOpen).toBe(false)
})

test('a status chip opens its drawer whether or not it was open', () => {
  // The click means "show me these files", never "hide them".
  let deck = initialDeck('tab-1')
  deck = deckReducer(deck, { type: 'setHistory', id: 'tab-1', open: true })
  deck = deckReducer(deck, { type: 'setHistory', id: 'tab-1', open: true })
  expect(deck.tabs[0].historyOpen).toBe(true)
})

test("the drawer's own tabs switch without ever closing it", () => {
  let deck = deckReducer(initialDeck('tab-1'), {
    type: 'setReview',
    id: 'tab-1',
    open: true,
  })
  deck = deckReducer(deck, {
    type: 'setReviewView',
    id: 'tab-1',
    view: 'changes',
  })

  expect(deck.tabs[0]).toMatchObject({
    reviewOpen: true,
    reviewView: 'changes',
  })
})

test('a new tab starts on the changes view', () => {
  expect(initialDeck('tab-1').tabs[0].reviewView).toBe('changes')
})

test('a tab remembers what its agent said it was doing', () => {
  const deck = deckReducer(initialDeck('tab-1'), {
    type: 'status',
    id: 'tab-1',
    status: 'working',
  })
  expect(deck.tabs[0].status).toBe('working')
})

test('a tab whose agent has said nothing claims no status', () => {
  expect(initialDeck('tab-1').tabs[0].status).toBe('unknown')
})

test('relaunching forgets what the previous session was doing', () => {
  const working = deckReducer(initialDeck('tab-1'), {
    type: 'status',
    id: 'tab-1',
    status: 'working',
  })
  const relaunched = deckReducer(working, { type: 'relaunch', id: 'tab-1' })
  expect(relaunched.tabs[0].status).toBe('unknown')
})

test('a tab whose agent handed back stops claiming the agent is doing anything', () => {
  let deck = deckReducer(initialDeck('tab-1'), {
    type: 'start',
    id: 'tab-1',
    session,
    title: 'repo',
  })
  deck = deckReducer(deck, { type: 'status', id: 'tab-1', status: 'working' })
  deck = deckReducer(deck, { type: 'handedBack', id: 'tab-1', code: 0 })

  expect(deck.tabs[0].handedBack).toBe(true)
  expect(deck.tabs[0].status).toBe('unknown')
  // The session is still the agent's, and still running: a hand-back is not
  // an exit.
  expect(deck.tabs[0].exitCode).toBeNull()
})

test('a new session in the tab is the agent again', () => {
  let deck = deckReducer(initialDeck('tab-1'), {
    type: 'start',
    id: 'tab-1',
    session,
    title: 'repo',
  })
  deck = deckReducer(deck, { type: 'handedBack', id: 'tab-1', code: 0 })
  deck = deckReducer(deck, { type: 'relaunch', id: 'tab-1' })
  expect(deck.tabs[0].handedBack).toBe(false)

  deck = deckReducer(deck, { type: 'handedBack', id: 'tab-1', code: 0 })
  deck = deckReducer(deck, {
    type: 'start',
    id: 'tab-1',
    session,
    title: 'repo',
  })
  expect(deck.tabs[0].handedBack).toBe(false)
})

test('moving a tab reorders the strip and keeps the active tab', () => {
  const deck = deckReducer(deckOf(4), { type: 'move', id: 'tab-1', index: 2 })
  expect(deck.tabs.map((tab) => tab.id)).toEqual([
    'tab-2',
    'tab-3',
    'tab-1',
    'tab-4',
  ])
  expect(deck.activeId).toBe('tab-1')
})

test('moving a tab past either end clamps it there', () => {
  const ids = (deck: Deck) => deck.tabs.map((tab) => tab.id)
  expect(
    ids(deckReducer(deckOf(3), { type: 'move', id: 'tab-1', index: 9 })),
  ).toEqual(['tab-2', 'tab-3', 'tab-1'])
  expect(
    ids(deckReducer(deckOf(3), { type: 'move', id: 'tab-3', index: -4 })),
  ).toEqual(['tab-3', 'tab-1', 'tab-2'])
})

test('moving a tab onto its own place, or an unknown tab, changes nothing', () => {
  const deck = deckOf(3)
  expect(deckReducer(deck, { type: 'move', id: 'tab-2', index: 1 })).toBe(deck)
  expect(deckReducer(deck, { type: 'move', id: 'nope', index: 0 })).toBe(deck)
})

test('a tab moved in from another window joins the strip and comes forward', () => {
  const moved = { ...deckOf(1).tabs[0], id: 'moved', title: 'from afar' }
  const deck = deckReducer(deckOf(2), { type: 'adopt', tab: moved })
  expect(deck.tabs.map((tab) => tab.id)).toEqual(['tab-1', 'tab-2', 'moved'])
  expect(deck.activeId).toBe('moved')
  expect(deckReducer(deck, { type: 'adopt', tab: moved })).toBe(deck)
})

test('a tab dropped onto the strip joins where it was dropped', () => {
  const moved = { ...deckOf(1).tabs[0], id: 'moved' }
  const deck = deckReducer(deckOf(3), { type: 'adopt', tab: moved, index: 1 })
  expect(deck.tabs.map((tab) => tab.id)).toEqual([
    'tab-1',
    'moved',
    'tab-2',
    'tab-3',
  ])
})

/** Each column's tab ids, left to right. */
const layout = (deck: Deck) =>
  deck.shown.map((_, column) => columnTabs(deck, column).map((tab) => tab.id))

/** Moves the active tab into a new column on its right, as the tab menu does. */
const moveActiveRight = (deck: Deck) =>
  deckReducer(deck, {
    type: 'moveToColumn',
    id: deck.activeId,
    column: focusedColumn(deck) + 1,
    split: true,
  })

test('splitting opens a start screen on the right and leaves the tab in place', () => {
  let deck = deckReducer(deckOf(3), { type: 'activate', id: 'tab-2' })
  deck = deckReducer(deck, { type: 'split', id: 'fresh' })
  expect(layout(deck)).toEqual([['tab-1', 'tab-2', 'tab-3'], ['fresh']])
  expect(deck.shown).toEqual(['tab-2', 'fresh'])
  expect(deck.activeId).toBe('fresh')
})

test("a split's start screen does not offer to reopen its neighbour's conversation", () => {
  let deck = deckReducer(initialDeck('tab-1'), {
    type: 'start',
    id: 'tab-1',
    session,
    title: 'repo',
  })
  deck = deckReducer(deck, { type: 'split', id: 'fresh' })
  const fresh = deck.tabs.find((tab) => tab.id === 'fresh')
  if (fresh?.content.type !== 'launcher') throw new Error('expected a launcher')
  expect(fresh.content.start?.cwd).toBe('/work/repo')
  expect(fresh.content.start?.from).toBeUndefined()
})

test('a split from a column without the keyboard halves that column', () => {
  let deck = deckReducer(deckOf(3), { type: 'activate', id: 'tab-3' })
  deck = moveActiveRight(deck)
  deck = deckReducer(deck, { type: 'activate', id: 'tab-2' })
  deck = moveActiveRight(deck)
  deck = deckReducer(deck, { type: 'activate', id: 'tab-3' })
  deck = deckReducer(deck, { type: 'resize', widths: [0.5, 0.2, 0.3] })
  deck = deckReducer(deck, { type: 'split', id: 'fresh', column: 0 })
  expect(layout(deck)).toEqual([['tab-1'], ['fresh'], ['tab-2'], ['tab-3']])
  expect(columnWidths(deck)).toEqual([0.25, 0.25, 0.2, 0.3])
})

test('a moved tab leaves its column showing the tab that slid into its place', () => {
  let deck = deckReducer(deckOf(3), { type: 'activate', id: 'tab-2' })
  deck = moveActiveRight(deck)
  expect(layout(deck)).toEqual([['tab-1', 'tab-3'], ['tab-2']])
  expect(deck.activeId).toBe('tab-2')
  expect(deck.shown).toEqual(['tab-3', 'tab-2'])
})

test('a split opens its start screen in the directory of the tab it splits', () => {
  let deck = deckReducer(initialDeck('tab-1'), {
    type: 'start',
    id: 'tab-1',
    session,
    title: 'repo',
  })
  deck = deckReducer(deck, { type: 'split', id: 'fresh' })
  expect(layout(deck)).toEqual([['tab-1'], ['fresh']])
  expect(deck.activeId).toBe('fresh')
  const content = deck.tabs.find((tab) => tab.id === 'fresh')?.content
  expect(content?.type === 'launcher' && content.start?.cwd).toBe('/work/repo')
})

test('a tab dragged to another column lands at the slot it was dropped on', () => {
  let deck = deckReducer(deckOf(4), { type: 'activate', id: 'tab-4' })
  deck = moveActiveRight(deck)
  deck = deckReducer(deck, {
    type: 'moveToColumn',
    id: 'tab-1',
    column: 1,
    index: 0,
  })
  expect(layout(deck)).toEqual([
    ['tab-2', 'tab-3'],
    ['tab-1', 'tab-4'],
  ])
  expect(deck.activeId).toBe('tab-1')
})

test('a column emptied by a move or a close goes, and the rest renumber', () => {
  let deck = deckReducer(deckOf(3), { type: 'activate', id: 'tab-1' })
  deck = moveActiveRight(deck)
  deck = deckReducer(deck, { type: 'activate', id: 'tab-2' })
  deck = moveActiveRight(deck)
  expect(layout(deck)).toEqual([['tab-3'], ['tab-2'], ['tab-1']])

  // Back into the first column: the middle one is gone.
  deck = deckReducer(deck, { type: 'moveToColumn', id: 'tab-2', column: 0 })
  expect(layout(deck)).toEqual([['tab-3', 'tab-2'], ['tab-1']])

  // Closing the focused column's only tab focuses the column beside it.
  deck = deckReducer(deck, { type: 'activate', id: 'tab-1' })
  deck = deckReducer(deck, { type: 'close', id: 'tab-1', replacementId: 'x' })
  expect(layout(deck)).toEqual([['tab-3', 'tab-2']])
  expect(deck.activeId).toBe('tab-2')
})

test('a split at an edge opens the new column there, shifting the rest', () => {
  let deck = deckReducer(deckOf(3), { type: 'activate', id: 'tab-3' })
  deck = moveActiveRight(deck)
  deck = deckReducer(deck, {
    type: 'moveToColumn',
    id: 'tab-1',
    column: 0,
    split: true,
  })
  expect(layout(deck)).toEqual([['tab-1'], ['tab-2'], ['tab-3']])
})

test('closing a background tab keeps the column showing what it showed', () => {
  let deck = deckReducer(deckOf(3), { type: 'activate', id: 'tab-3' })
  deck = moveActiveRight(deck)
  deck = deckReducer(deck, { type: 'activate', id: 'tab-1' })
  deck = deckReducer(deck, { type: 'close', id: 'tab-2', replacementId: 'x' })
  expect(deck.shown).toEqual(['tab-1', 'tab-3'])
})

test('a new tab and the digits stay within the focused column', () => {
  let deck = deckReducer(deckOf(3), { type: 'activate', id: 'tab-3' })
  deck = moveActiveRight(deck)
  deck = deckReducer(deck, { type: 'open', id: 'tab-4' })
  expect(layout(deck)).toEqual([
    ['tab-1', 'tab-2'],
    ['tab-3', 'tab-4'],
  ])
  deck = deckReducer(deck, { type: 'activateIndex', index: 0 })
  expect(deck.activeId).toBe('tab-3')
  deck = deckReducer(deck, { type: 'open', id: 'tab-5', column: 0 })
  expect(layout(deck)[0]).toEqual(['tab-1', 'tab-2', 'tab-5'])
})

test('cycling walks past a column into the next, so every tab is reachable', () => {
  let deck = deckReducer(deckOf(3), { type: 'activate', id: 'tab-1' })
  deck = moveActiveRight(deck)
  // Columns: [tab-2, tab-3] then [tab-1].
  deck = deckReducer(deck, { type: 'cycle', step: 1 })
  expect(deck.activeId).toBe('tab-2')
  deck = deckReducer(deck, { type: 'cycle', step: -1 })
  expect(deck.activeId).toBe('tab-1')
})

test('moving between columns lands on the tab each column shows', () => {
  let deck = deckReducer(deckOf(3), { type: 'activate', id: 'tab-1' })
  deck = moveActiveRight(deck)
  deck = deckReducer(deck, { type: 'activate', id: 'tab-3' })
  deck = deckReducer(deck, { type: 'activate', id: 'tab-1' })
  // Columns: [tab-2, tab-3] then [tab-1], with tab-3 shown on the left.
  deck = deckReducer(deck, { type: 'focusColumn', step: -1 })
  expect(deck.activeId).toBe('tab-3')
  deck = deckReducer(deck, { type: 'focusColumn', step: 1 })
  expect(deck.activeId).toBe('tab-1')
})

test('moving between columns stops at the outer ones', () => {
  let deck = deckReducer(deckOf(2), { type: 'activate', id: 'tab-2' })
  deck = moveActiveRight(deck)
  expect(deckReducer(deck, { type: 'focusColumn', step: 1 })).toBe(deck)
  deck = deckReducer(deck, { type: 'activate', id: 'tab-1' })
  expect(deckReducer(deck, { type: 'focusColumn', step: -1 })).toBe(deck)
})

test('reordering a tab leaves the other columns alone', () => {
  let deck = deckReducer(deckOf(4), { type: 'activate', id: 'tab-2' })
  deck = moveActiveRight(deck)
  deck = deckReducer(deck, { type: 'move', id: 'tab-4', index: 0 })
  expect(layout(deck)).toEqual([['tab-4', 'tab-1', 'tab-3'], ['tab-2']])
})

test('a tab from another window joins the column and slot it was dropped on', () => {
  let deck = deckReducer(deckOf(2), { type: 'activate', id: 'tab-2' })
  deck = moveActiveRight(deck)
  deck = deckReducer(deck, {
    type: 'adopt',
    tab: initialDeck('moved').tabs[0],
    column: 1,
    index: 0,
  })
  expect(layout(deck)).toEqual([['tab-1'], ['moved', 'tab-2']])
  expect(deck.activeId).toBe('moved')
})

/** Three columns of one tab each, with tab-1 on the right. */
function threeColumns(): Deck {
  let deck = moveActiveRight(deckOf(3))
  deck = deckReducer(deck, { type: 'activate', id: 'tab-2' })
  return moveActiveRight(deck)
}

test('columns share the window equally until one is resized', () => {
  expect(columnWidths(deckOf(2))).toEqual([1])
  const deck = moveActiveRight(deckOf(2))
  expect(columnWidths(deck)).toEqual([0.5, 0.5])
  expect(columnWidths(threeColumns())).toEqual([1 / 3, 1 / 3, 1 / 3])
})

test('a split takes half of the column it splits, and the rest keep theirs', () => {
  let deck = moveActiveRight(deckOf(3))
  deck = deckReducer(deck, { type: 'resize', widths: [0.8, 0.2] })
  deck = deckReducer(deck, { type: 'activate', id: 'tab-2' })
  deck = moveActiveRight(deck)
  expect(columnWidths(deck)).toEqual([0.4, 0.4, 0.2])
})

test("a drop on a column's left edge halves that column, not its neighbour", () => {
  let deck = deckReducer(threeColumns(), {
    type: 'resize',
    widths: [0.2, 0.2, 0.6],
  })
  deck = deckReducer(deck, { type: 'activate', id: 'tab-1' })
  deck = deckReducer(deck, { type: 'open', id: 'tab-4' })
  deck = deckReducer(deck, {
    type: 'moveToColumn',
    id: 'tab-4',
    column: 2,
    split: true,
    of: 2,
  })
  expect(columnWidths(deck)).toEqual([0.2, 0.2, 0.3, 0.3])
})

test('a closed column gives its share to the column on its left', () => {
  let deck = deckReducer(threeColumns(), {
    type: 'resize',
    widths: [0.5, 0.3, 0.2],
  })
  deck = deckReducer(deck, { type: 'close', id: 'tab-2', replacementId: 'x' })
  expect(columnWidths(deck)).toEqual([0.8, 0.2])
  deck = deckReducer(deck, { type: 'close', id: 'tab-3', replacementId: 'x' })
  expect(columnWidths(deck)).toEqual([1])
})

test('a resize is read as proportions, and no widths at all is equal', () => {
  let deck = deckReducer(threeColumns(), {
    type: 'resize',
    widths: [600, 300, 300],
  })
  expect(columnWidths(deck)).toEqual([0.5, 0.25, 0.25])
  deck = deckReducer(deck, { type: 'resize' })
  expect(deck.widths).toBeUndefined()
})

test('widths for another number of columns, or unusable ones, change nothing', () => {
  const deck = deckReducer(threeColumns(), {
    type: 'resize',
    widths: [2, 1, 1],
  })
  for (const widths of [
    [1, 1],
    [1, 0, 1],
    [1e308, 1e308, 1e308],
    [5e-324, 2, 2],
    [1e-310, 1, 1],
  ]) {
    expect(deckReducer(deck, { type: 'resize', widths })).toBe(deck)
  }
})

const withStatus = (deck: Deck, id: string, status: AgentStatus) =>
  deckReducer(deck, { type: 'status', id, status })

test('the jump goes to a tab asking a question before an unread one', () => {
  let deck = deckReducer(deckOf(3), { type: 'attention', id: 'tab-2' })
  deck = withStatus(deck, 'tab-3', 'asking')
  deck = deckReducer(deck, { type: 'nextWanting' })
  expect(deck.activeId).toBe('tab-3')
  deck = withStatus(deck, 'tab-3', 'working')
  deck = deckReducer(deck, { type: 'nextWanting' })
  expect(deck.activeId).toBe('tab-2')
  expect(deck.tabs[1].attention).toBe(false)
})

test('the jump wraps past the end of the strip', () => {
  let deck = deckReducer(deckOf(3), { type: 'activate', id: 'tab-3' })
  deck = deckReducer(deck, { type: 'attention', id: 'tab-1' })
  expect(deckReducer(deck, { type: 'nextWanting' }).activeId).toBe('tab-1')
})

test('the jump crosses into another column', () => {
  let deck = deckReducer(deckOf(2), { type: 'split', id: 'right' })
  deck = withStatus(deck, 'right', 'asking')
  deck = deckReducer(deck, { type: 'activate', id: 'tab-1' })
  deck = deckReducer(deck, { type: 'nextWanting' })
  expect(deck.activeId).toBe('right')
  expect(deck.shown).toContain('right')
})

test('with nothing wanting you, the jump leaves the deck alone', () => {
  const deck = deckOf(3)
  expect(deckReducer(deck, { type: 'nextWanting' })).toBe(deck)
})
