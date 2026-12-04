import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { installUpdate, report, restartToUpdate } from '../../../shared/ipc'
import { restartWords } from './restartWords'

/**
 * Install and restart, shared by the status bar and the card. `pending` holds
 * this control between a click and the backend's answer, so a double click
 * asks once; the backend refuses a second install or restart from another
 * control.
 */
export function useUpdateActions() {
  const { t } = useTranslation('workspace')
  const [pending, setPending] = useState(false)
  const run = (action: () => Promise<unknown>) => async () => {
    if (pending) return
    setPending(true)
    try {
      await action()
    } catch (error) {
      report(error)
    } finally {
      setPending(false)
    }
  }
  return {
    pending,
    install: run(installUpdate),
    restart: run(() => restartToUpdate(restartWords(t))),
  }
}
