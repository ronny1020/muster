import { expect, test } from 'bun:test'

import {
  announcesTurn,
  endsTurn,
  parseAgentEvent,
  wroteFile,
} from './agentevents'

/** The payload Claude Code actually emitted, minus the `777;` identifier. */
const stop =
  'notify;warp://cli-agent;' +
  JSON.stringify({
    v: 1,
    agent: 'claude',
    event: 'stop',
    session_id: 'de4b1743',
    cwd: '/Users/ronny/Documents/temp/ai-terminal',
    project: 'ai-terminal',
    query: 'reply with exactly: probe-ok',
    response: 'probe-ok',
    transcript_path: '/Users/ronny/.claude/projects/x.jsonl',
  })

test('a turn ending carries the reply, which is what a notification reads', () => {
  expect(parseAgentEvent(stop)).toEqual({
    name: 'stop',
    response: 'probe-ok',
  })
})

test('an event with nothing to carry is still recognised', () => {
  expect(
    parseAgentEvent(
      'notify;warp://cli-agent;{"event":"tool_complete","session_id":"x"}',
    ),
  ).toEqual({ name: 'tool_complete' })
})

test('a payload whose json holds semicolons survives the split', () => {
  const event = parseAgentEvent(
    'notify;warp://cli-agent;{"event":"stop","response":"a;b;c"}',
  )
  expect(event?.response).toBe('a;b;c')
})

test('an agent printing a novel cannot become a wall of notification text', () => {
  const event = parseAgentEvent(
    `notify;warp://cli-agent;{"event":"stop","response":"${'x'.repeat(5000)}"}`,
  )
  expect(event?.response).toHaveLength(200)
})

test('a cap landing inside a surrogate pair drops it rather than halving it', () => {
  // The 200th code unit is the high half of the emoji.
  const response = `${'x'.repeat(199)}\u{1F600}tail`
  const event = parseAgentEvent(
    `notify;warp://cli-agent;${JSON.stringify({ event: 'stop', response })}`,
  )
  expect(event?.response).toHaveLength(199)
  expect(event?.response).toBe('x'.repeat(199))
})

test('an oversized payload is refused before it is parsed', () => {
  const huge = JSON.stringify({ event: 'stop', response: 'x'.repeat(20_000) })
  expect(parseAgentEvent(`notify;warp://cli-agent;${huge}`)).toBeNull()
})

test.each([
  ['a plain human-facing notification', 'notify;Build done;All tests passed'],
  ['an unknown event', 'notify;warp://cli-agent;{"event":"heartbeat"}'],
  ['a body that is not json', 'notify;warp://cli-agent;not json'],
  ['a body that is json but not an object', 'notify;warp://cli-agent;42'],
  ['an event of the wrong type', 'notify;warp://cli-agent;{"event":7}'],
  ['no event at all', 'notify;warp://cli-agent;{"agent":"claude"}'],
  ['another osc 777 verb', 'ping;warp://cli-agent;{"event":"stop"}'],
  ['too few fields', 'notify;warp://cli-agent'],
  ['nothing', ''],
])('%s is not a status event', (_label, data) => {
  expect(parseAgentEvent(data)).toBeNull()
})

test('a field of the wrong type is dropped rather than carried', () => {
  expect(
    parseAgentEvent(
      'notify;warp://cli-agent;{"event":"stop","response":{"a":1}}',
    ),
  ).toEqual({ name: 'stop' })
})

test('a turn that ended in an API error hands control back like a finished one', () => {
  const failed = parseAgentEvent(
    'notify;warp://cli-agent;{"event":"stop_failure","response":"rate limited"}',
  )
  expect(failed).toEqual({ name: 'stop_failure', response: 'rate limited' })
  expect(failed && endsTurn(failed)).toBe(true)
})

test('only the end of a turn hands control back', () => {
  for (const name of [
    'session_start',
    'prompt_submit',
    'tool_complete',
    'idle_prompt',
  ]) {
    const event = parseAgentEvent(`notify;warp://cli-agent;{"event":"${name}"}`)
    expect(event && endsTurn(event)).toBe(false)
  }
})

test('a finished Edit says a file was written; a finished Bash does not', () => {
  const after = (tool: string) =>
    parseAgentEvent(
      `notify;warp://cli-agent;${JSON.stringify({ event: 'tool_complete', tool_name: tool })}`,
    )
  const edit = after('Edit')
  expect(edit?.tool).toBe('Edit')
  expect(edit && wroteFile(edit)).toBe(true)
  const bash = after('Bash')
  expect(bash && wroteFile(bash)).toBe(false)
})

const stopWith = (fields: Record<string, unknown>) =>
  parseAgentEvent(
    `notify;warp://cli-agent;${JSON.stringify({ event: 'stop', ...fields })}`,
  )

test('a turn that started subagents or shells and waits on them is not announced', () => {
  const working = stopWith({ background_task_count: 2 })
  expect(working?.backgroundTasks).toBe(2)
  expect(working && endsTurn(working)).toBe(true)
  expect(working && announcesTurn(working, 0)).toBe(false)
})

test('a turn woken by one task while others still run is not announced', () => {
  const woken = stopWith({ background_task_count: 1 })
  expect(woken && announcesTurn(woken, 2)).toBe(false)
})

test('an answer given while older background work keeps running is announced', () => {
  const answered = stopWith({ background_task_count: 1 })
  expect(answered && announcesTurn(answered, 1)).toBe(true)
})

test('the turn that ends with nothing left running is announced', () => {
  const done = stopWith({ background_task_count: 0, session_cron_count: 1 })
  expect(done).toEqual({ name: 'stop' })
  expect(done && announcesTurn(done, 3)).toBe(true)
})

test('a failed turn is announced whatever is still running', () => {
  const failed = stopWith({ event: 'stop_failure', background_task_count: 3 })
  expect(failed && announcesTurn(failed, 0)).toBe(true)
})

test('a turn whose predecessor went unseen is announced rather than guessed quiet', () => {
  const unseen = stopWith({ background_task_count: 2 })
  expect(unseen && announcesTurn(unseen, null)).toBe(true)
})

test('only the end of a turn is ever announced', () => {
  const started = parseAgentEvent(
    'notify;warp://cli-agent;{"event":"prompt_submit"}',
  )
  expect(started && announcesTurn(started, 0)).toBe(false)
})

test.each([['-1'], ['1.5'], ['"2"'], ['null']])(
  'a background count of %s is ignored rather than trusted',
  (count) => {
    const event = parseAgentEvent(
      `notify;warp://cli-agent;{"event":"stop","background_task_count":${count}}`,
    )
    expect(event).toEqual({ name: 'stop' })
  },
)
