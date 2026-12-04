import { useTranslation } from 'react-i18next'

import type { UpdateState } from '../../../shared/ipc'
import { IS_WINDOWS } from '../../../shared/lib/platform'
import { useUpdateActions } from '../model/useUpdateActions'

/**
 * The status bar's update control: install, then restart. It stays for as
 * long as there is an update, whatever became of the card.
 */
export function UpdateButton({ update }: { update: UpdateState }) {
  const { t } = useTranslation('workspace')
  const { pending, install, restart } = useUpdateActions()

  if (update.stage === 'installing') {
    return (
      <span role="status" className="min-w-0 truncate text-faint">
        {t(IS_WINDOWS ? 'update.downloading' : 'update.installing', {
          version: update.version,
        })}
      </span>
    )
  }
  const installs = update.stage === 'available'
  return (
    <button
      type="button"
      disabled={pending}
      title={t(buttonTitle(update), { version: update.version })}
      onClick={() => void (installs ? install() : restart())}
      // `min-w-0` gives way before the settings button is pushed off the bar.
      className="min-w-0 truncate rounded-sm px-1 text-primary hover:bg-surface-hover disabled:opacity-50"
    >
      {t(installs ? 'update.install' : 'update.restartToUpdate', {
        version: update.version,
      })}
    </button>
  )
}

function buttonTitle({ stage, failed }: UpdateState) {
  if (stage === 'installed')
    return failed ? 'update.card.installerFailed' : 'update.restartHint'
  return failed ? 'update.card.failed' : 'update.installTitle'
}
