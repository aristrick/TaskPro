import test from 'node:test'
import assert from 'node:assert/strict'
import { daftarWilayah, rapikanWilayah } from '../../lib/wilayah-cari'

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
