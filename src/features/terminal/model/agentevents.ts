/**
 * Turn-by-turn status an agent CLI broadcasts as an `OSC 777` sequence.
 *
 * A Claude Code session emits `OSC 777;notify;warp://cli-agent;<json>` at each
 * turn boundary and never rings the terminal bell, so this is the only signal
 * that it has handed control back. The sequence comes from a hook plugin, not
 * the CLI, and the plugin emits it only when the session's environment carries
 * `CLI_AGENT_ENV` from `pty.rs`.
 */
export interface AgentEvent {
  name: EventName
  /**
   * The agent's last reply, on a turn's end. It becomes the notification body.
   */
  response?: string
  /** The tool a `tool_complete` reports, such as `Edit` or `Bash`. */
  tool?: string
  /**
   * Subagents and background shells still running when a turn ended; absent
   * when zero or not a positive integer.
   */
  backgroundTasks?: number
}

const NAMES = [
  'session_start',
  'prompt_submit',
  'tool_complete',
  'stop',
  'stop_failure',
  'idle_prompt',
] as const

type EventName = (typeof NAMES)[number]

const isEventName = (value: unknown): value is EventName =>
  typeof value === 'string' && (NAMES as readonly string[]).includes(value)

/**
 * Enough of a notification body to be worth reading, and short enough that an
 * agent printing a novel cannot turn one into a wall of text.
 */
const MAX_TEXT = 200

/**
 * Far past any real status payload, and far below the 10 MB xterm will
 * accumulate for one OSC string — which is what a process writing to the pty
 * could otherwise hand to `JSON.parse`, synchronously, on the thread drawing
 * the window.
 */
const MAX_PAYLOAD = 8192

/**
 * Reads one `OSC 777` payload, or answers `null` for anything that is not a
 * status event this understands.
 *
 * Total by construction, and for a stronger reason than a stored setting is:
 * the string comes from a process that chooses its own bytes. An oversized
 * payload, a malformed body or an unknown event answers `null`; a field of
 * the wrong type is dropped and the event kept without it. Nothing throws
 * inside xterm's parser.
 */
export function parseAgentEvent(data: string): AgentEvent | null {
  if (data.length > MAX_PAYLOAD) return null

  // Hand-split rather than `split(';', 3)`, which in JS discards the
  // remainder instead of keeping it — and the remainder is the payload.
  const kindEnd = data.indexOf(';')
  const titleEnd = data.indexOf(';', kindEnd + 1)
  if (kindEnd < 0 || titleEnd < 0) return null
  if (data.slice(0, kindEnd) !== 'notify') return null

  let payload: unknown
  try {
    payload = JSON.parse(data.slice(titleEnd + 1))
  } catch {
    return null
  }
  // Asserted behind the guard on the line above, the same shape and the same
  // reason as `normalizeSettings`: every field is checked before it is read.
  const fields = (
    typeof payload === 'object' && payload !== null ? payload : {}
  ) as Record<string, unknown>
  if (!isEventName(fields.event)) return null

  // Only the fields something reads are carried: parsing what nothing reads
  // is surface with a cost.
  const event: AgentEvent = { name: fields.event }
  const response = capped(fields.response)
  if (response) event.response = response
  const tool = capped(fields.tool_name)
  if (tool) event.tool = tool
  const background = fields.background_task_count
  if (
    typeof background === 'number' &&
    Number.isInteger(background) &&
    background > 0
  ) {
    event.backgroundTasks = background
  }
  return event
}

/** Claude Code's tools that write a file; `Bash` may too, but says nothing. */
const WRITING_TOOLS = new Set(['Edit', 'MultiEdit', 'Write', 'NotebookEdit'])

/**
 * Whether the event says a file was just written, which is the moment to
 * look at the tree rather than wait for the next poll.
 */
export const wroteFile = (event: AgentEvent) =>
  event.name === 'tool_complete' &&
  event.tool !== undefined &&
  WRITING_TOOLS.has(event.tool)

/**
 * Whether the event hands control back to the user: a turn that finished, or
 * one that ended in an API error — a rate limit, an overload — which is the
 * same moment for someone who walked away, and reported as `stop_failure`.
 */
export const endsTurn = (event: AgentEvent) =>
  event.name === 'stop' || event.name === 'stop_failure'

/**
 * Whether a turn's end is worth telling someone who walked away, given how
 * many background tasks the previous turn left running — `null` when that is
 * unknown: a `stop` that leaves none, or the same number as before, or any
 * `stop_failure`. The reasons are in `src/features/terminal/AGENTS.md`.
 */
export function announcesTurn(event: AgentEvent, runningBefore: number | null) {
  if (event.name === 'stop_failure') return true
  if (event.name !== 'stop') return false
  const running = event.backgroundTasks ?? 0
  return running === 0 || runningBefore === null || running === runningBefore
}

/** The field as text the interface can carry, or `undefined` if it is not. */
function capped(value: unknown): string | undefined {
  if (typeof value !== 'string' || value === '') return undefined
  const cut = value.slice(0, MAX_TEXT)
  // A cut landing between a surrogate pair leaves half a character, which the
  // OS renders as a replacement glyph in the notification. Dropping the orphan
  // costs one code point; iterating the whole string to count them would cost
  // an array as long as whatever the agent chose to print.
  const last = cut.charCodeAt(cut.length - 1)
  return last >= 0xd800 && last <= 0xdbff ? cut.slice(0, -1) : cut
}
