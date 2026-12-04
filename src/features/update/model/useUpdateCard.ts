import { useState } from 'react'

import type { UpdateState } from '../../../shared/ipc'

/**
 * Whether the update card shows. Later puts it away for the stage it was
 * pressed at, so it returns when the update moves on — installed, say, or
 * failed.
 */
export function useUpdateCard(update: UpdateState | null) {
  const [laterAt, setLaterAt] = useState<string | null>(null)
  const stage = update && `${update.version}:${update.stage}:${update.failed}`
  return {
    shown: stage !== null && stage !== laterAt,
    later: () => setLaterAt(stage),
  }
}
