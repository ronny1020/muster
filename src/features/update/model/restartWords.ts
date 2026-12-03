import type { TFunction } from 'i18next'

import { KEEP_PLACEHOLDERS } from '../../../shared/i18n/i18n'
import type { RestartWords } from '../../../shared/ipc'

/** The restart question's words in the language `t` speaks. */
export function restartWords(t: TFunction<'workspace'>): RestartWords {
  const body = (count: number) =>
    t('update.restartBody', { count, interpolation: KEEP_PLACEHOLDERS })
  return {
    title: t('update.restartTitle'),
    bodyOne: body(1),
    bodyOther: body(2),
    restart: t('update.restart'),
    cancel: t('update.cancel'),
  }
}
