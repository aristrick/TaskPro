import test from 'node:test'
import assert from 'node:assert/strict'
import { susunAlamat, bedaDariTitik } from '../../lib/alamat'

const jkt = { province_name: 'DKI Jakarta', city_name: 'Kota Administrasi Jakarta Timur', district: 'Cakung', village: 'Rawa Terate' }
const bdg = { province_name: 'Jawa Barat', city_name: 'Kota Bandung', district: 'Andir', village: 'Campaka' }

test('alamat mengikuti wilayah pilihan, nama jalan tetap', () => {
  assert.equal(susunAlamat('Jalan Pulo Gadung I, Rawa Terate, Cakung, Daerah Khusus Ibukota Jakarta', jkt, bdg),
    'Jalan Pulo Gadung I, Campaka, Andir, Kota Bandung, Jawa Barat')
  assert.equal(susunAlamat('Jalan Jawa Barat, depan masjid', jkt, { province_name: 'Banten' }), 'Jalan Jawa Barat, depan masjid, Banten')
})

test('peringatan hanya bila wilayah jelas berbeda dari titik', () => {
  assert.equal(bedaDariTitik(bdg, jkt), true)
  assert.equal(bedaDariTitik(jkt, jkt), false)
  assert.equal(bedaDariTitik(jkt, { ...jkt, city_name: 'Daerah Khusus Ibukota Jakarta' }), false)
  assert.equal(bedaDariTitik(bdg, null), false)
})
