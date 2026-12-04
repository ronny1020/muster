import { useEffect, useState } from 'react'

import {
  checkForUpdate,
  currentUpdate,
  newest,
  onUpdate,
  type UpdateSnapshot,
  type UpdateState,
} from '../../../shared/ipc'

/**
 * How often a window asks. The backend answers from its last check for six
 * hours, so this sets how soon a window hears, not how often GitHub is asked.
 */
const CHECK_EVERY_MS = 60 * 60 * 1000

/**
 * The newer release, if there is one, as every window sees it. `enabled`
 * is whether to check on a timer; an update found otherwise — by a check by
 * hand, or before checks were turned off — is still offered.
 *
 * Called once in `App`, never in a pane: a hook in `Pane` runs in every
 * mounted tab, and each would keep its own timer.
 */
export function useUpdate(enabled: boolean): UpdateState | null {
  const [snapshot, setSnapshot] = useState<UpdateSnapshot | null>(null)

  useEffect(() => {
    const apply = (next: UpdateSnapshot) =>
      setSnapshot((prev) => newest(prev, next))
    const listening = onUpdate(apply)
    const read = enabled ? () => checkForUpdate(false) : currentUpdate
    void listenThenAsk(listening, () => ask(read, apply))
    const timer = enabled
      ? setInterval(() => void ask(read, apply), CHECK_EVERY_MS)
      : undefined
    return () => {
      clearInterval(timer)
      void listening.then((stop) => stop())
    }
  }, [enabled])

  return snapshot?.update ?? null
}

/**
 * Reads only once the listener is in: a change sent between a read and the
 * listener would otherwise never reach this window.
 */
async function listenThenAsk(
  listening: Promise<unknown>,
  first: () => Promise<void>,
) {
  await listening
  await first()
}

async function ask(
  read: () => Promise<UpdateSnapshot>,
  apply: (snapshot: UpdateSnapshot) => void,
) {
  try {
    apply(await read())
  } catch {
    // Offline, or GitHub unreachable: the next check tries again, and nothing
    // the reader can do would help sooner.
  }
}
