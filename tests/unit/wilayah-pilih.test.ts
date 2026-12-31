import test from 'node:test'
import assert from 'node:assert/strict'
import { daftarWilayah, rapikanWilayah, periksaWilayah } from '../../lib/wilayah-cari'

test('daftar wilayah berjenjang: kota, kecamatan, kelurahan mengikuti induknya', () => {
  assert.ok(daftarWilayah('DKI Jakarta').includes('Kota Administrasi Jakarta Timur'))
  assert.ok(!daftarWilayah('DKI Jakarta').includes('Kota Bekasi'))
  assert.ok(daftarWilayah('DKI Jakarta', 'Kota Administrasi Jakarta Timur').includes('Cakung'))
  assert.ok(daftarWilayah('DKI Jakarta', 'Kota Administrasi Jakarta Timur', 'Cakung').includes('Rawa Terate'))
})

test('hasil peta disamakan dengan nama resmi', () => {
  const w = rapikanWilayah({ province_name: 'DKI Jakarta', city_name: 'Daerah Khusus Ibukota Jakarta', district: 'Cakung', village: 'Rawa Terate' })
  assert.equal(w.city_name, 'Kota Administrasi Jakarta Timur')
  assert.equal(w.district, 'Cakung')
  assert.equal(w.village, 'Rawa Terate')
})

test('periksa wilayah: typo kecamatan/kelurahan ditandai beserta sarannya', () => {
  const w = { province_name: 'DKI Jakarta', city_name: 'Jakarta Timur', district: 'CAKUNG', village: 'rawa terate' }
  assert.equal(periksaWilayah(w), null)
  assert.deepEqual(periksaWilayah({ ...w, village: 'Rawa Teratte' }), { jenis: 'kel', saran: { district: 'Cakung', village: 'Rawa Terate' } })
  assert.deepEqual(periksaWilayah({ ...w, district: 'Cakugn' }), { jenis: 'kec', saran: { district: 'Cakung', village: 'Rawa Terate' } })
  assert.deepEqual(periksaWilayah({ ...w, village: 'Xyzabc' }), { jenis: 'kel', saran: undefined })
  assert.equal(periksaWilayah({ ...w, city_name: 'Antah' })?.jenis, 'induk')
  assert.equal(periksaWilayah({ ...w, district: '', village: '' }), null)
})
