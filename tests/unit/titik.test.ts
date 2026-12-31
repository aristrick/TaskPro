import { test } from 'node:test'
import assert from 'node:assert/strict'
import { bacaTitik } from '../../lib/titik'

test('titik cabang dibaca dari teks', () => {
  assert.deepEqual(bacaTitik('-6.189037, 106.919500'), { lat: -6.189037, long: 106.9195 })
  assert.deepEqual(bacaTitik(''), { lat: null, long: null })
  assert.equal(bacaTitik('-6,189 106,9'), null)
  assert.equal(bacaTitik('106.9, -6.1'), null)
})
