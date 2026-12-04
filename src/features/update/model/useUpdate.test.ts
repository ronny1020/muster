import { expect, test } from 'bun:test'

import { newest } from '../../../shared/ipc'

const at = (revision: number) => ({
  revision,
  update: { version: '1.0.0', stage: 'installing' as const, failed: false },
})

test('a reply that crossed a newer event in flight does not undo it', () => {
  expect(newest(at(5), at(4))).toEqual(at(5))
})

test('a newer snapshot replaces the one held, and the first is taken as is', () => {
  expect(newest(at(4), at(5))).toEqual(at(5))
  expect(newest(null, at(1))).toEqual(at(1))
})
