import test from 'node:test'
import assert from 'node:assert/strict'
import { satuLokasi } from '../../lib/satuLokasi'

test('satuLokasi: yang berdekatan dikelompokkan, tidak berantai, tanpa koordinat diabaikan', () => {
  const o = (id: number, lat: number | null) => ({ id, lat, long: lat == null ? null : 106.9 })
  const m = 1 / 111195
  const g = satuLokasi([o(1, -6), o(2, -6 + 4 * m), o(3, -6 + 8 * m), o(4, -6.5), o(5, null)], 5)
  assert.deepEqual(g.map(k => k.map(x => x.id)), [[1, 2]])
})
