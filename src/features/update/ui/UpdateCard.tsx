import { useTranslation } from 'react-i18next'

import type { UpdateState } from '../../../shared/ipc'
import { IS_WINDOWS } from '../../../shared/lib/platform'
import { useUpdateActions } from '../model/useUpdateActions'

/**
 * A newer Muster, in the corner of the tab with the keyboard: Update, then
 * Restart now — or Later. The status bar's control stays either way.
 */
export function UpdateCard({
  update,
  onLater,
}: {
  update: UpdateState
  onLater: () => void
}) {
  const { t } = useTranslation('workspace')
  const { pending, install, restart } = useUpdateActions()
  const { version, stage } = update
  const action =
    stage === 'available'
      ? { label: t('update.update'), run: install }
      : stage === 'installed'
        ? { label: t('update.restartNow'), run: restart }
        : null

  return (
    <div className="pointer-events-auto pb-1.5">
      <div
        role="status"
        className="overflow-hidden rounded-lg border border-l-2 border-line border-l-primary bg-chrome/95 px-2 py-1.5 shadow-xl backdrop-blur-sm"
      >
        <p className="m-0 truncate text-xs text-ink">
          {t(cardTitle(stage), { version })}
        </p>
        <p className="m-0 mt-0.5 text-[11px] text-muted">
          {t(cardDetail(update))}
        </p>
        <div className="mt-1.5 flex justify-end gap-1.5">
          <button
            type="button"
            onClick={onLater}
            className="h-6 rounded-md px-2 text-[11px] text-muted hover:bg-surface-hover hover:text-ink"
          >
            {t('update.later')}
          </button>
          {action && (
            <button
              type="button"
              disabled={pending}
              onClick={() => void action.run()}
              className="h-6 rounded-md border border-line bg-surface px-2 text-[11px] text-ink hover:bg-surface-hover disabled:opacity-50"
            >
              {action.label}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

/** Windows' installer runs on the restart, so there Update only downloads. */
function cardTitle(stage: UpdateState['stage']) {
  if (IS_WINDOWS && stage === 'installing') return 'update.card.downloading'
  if (IS_WINDOWS && stage === 'installed') return 'update.card.downloaded'
  return `update.card.${stage}` as const
}

function cardDetail({ stage, failed }: UpdateState) {
  if (failed)
    return stage === 'installed'
      ? 'update.card.installerFailed'
      : 'update.card.failed'
  if (stage === 'installed' && !IS_WINDOWS) return 'update.card.installedLater'
  return `update.card.${stage}Detail` as const
}
