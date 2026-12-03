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
    const unlisten = onUpdate((next) =>
      setSnapshot((prev) => newest(prev, next)),
    )
    return () => void unlisten.then((stop) => stop())
  }, [])

  useEffect(() => {
    const apply = (next: UpdateSnapshot) =>
      setSnapshot((prev) => newest(prev, next))
    if (!enabled) {
      void ask(currentUpdate, apply)
      return
    }
    void ask(() => checkForUpdate(false), apply)
    const timer = setInterval(
      () => void ask(() => checkForUpdate(false), apply),
      CHECK_EVERY_MS,
    )
    return () => clearInterval(timer)
  }, [enabled])

  return snapshot?.update ?? null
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
