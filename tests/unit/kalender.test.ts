import { test } from 'node:test'
import assert from 'node:assert/strict'
import { posisiTanggal, selBulan } from '../../lib/kalender'

test('posisi tanggal mengikuti siklus 4 minggu (sama dengan database)', () => {
  assert.deepEqual(posisiTanggal('2027-01-04', '2027-01-04'), { minggu: 1, hari: 1 })
  assert.deepEqual(posisiTanggal('2027-01-02', '2027-01-04'), { minggu: 4, hari: 6 })
  assert.deepEqual(posisiTanggal('2027-02-01', '2027-01-04'), { minggu: 1, hari: 1 })
})
test('kotak kalender Januari 2027 mulai hari Jumat', () => {
  const s = selBulan('2027-01')
  assert.equal(s.indexOf('2027-01-01'), 4)
  assert.equal(s.length % 7, 0)
  assert.equal(s.filter(Boolean).length, 31)
})
