import { test } from 'node:test'
import assert from 'node:assert/strict'
import { petakan } from '../../lib/petakan'
import { kanon } from '../../lib/wilayah'
import { cariKecamatan } from '../../lib/wilayah-cari'

const prov = (j: any) => petakan(j).province_name

test('Provinsi ditemukan dari berbagai bentuk jawaban layanan peta', () => {
  assert.equal(prov({ address: { state: 'Daerah Khusus Ibukota Jakarta' } }), 'DKI Jakarta')                           // kolom state
  assert.equal(prov({ address: { 'ISO3166-2-lvl4': 'ID-JK' } }), 'DKI Jakarta')                                         // kode ISO
  assert.equal(prov({ address: {}, display_name: 'Jalan A, Cakung, Jakarta Timur, Daerah Khusus Ibukota Jakarta, 13910, Indonesia' }), 'DKI Jakarta')
  assert.equal(prov({ address: { city: 'Kota Bekasi' } }), 'Jawa Barat')                                                // petunjuk kota
  assert.equal(prov({ address: { state: 'Daerah Istimewa Yogyakarta' } }), 'DI Yogyakarta')
  assert.equal(prov({ address: { 'ISO3166-2-lvl4': 'ID-PD' } }), 'Papua Barat Daya')                                    // bukan "Papua"
  assert.equal(prov({ address: { state: 'Banten' } }), 'Banten')
})

test('tanpa petunjuk apa pun hasilnya kosong, bukan tebakan', () => {
  assert.equal(prov({ address: { road: 'Jl X' }, display_name: 'Jalan X, Indonesia' }), null)
  assert.equal(kanon('Negara Antah Berantah'), null)
})

test('alamat disusun dari jalan, kelurahan, kecamatan, kota', () => {
  const r = petakan({ address: { road: 'Jl. Melati', village: 'Cakung Barat', suburb: 'Cakung', city: 'Kota Administrasi Jakarta Timur', state: 'DKI Jakarta' } })
  assert.equal(r.village, 'Cakung Barat'); assert.equal(r.district, 'Cakung'); assert.equal(r.city_name, 'Kota Administrasi Jakarta Timur')
  assert.match(r.address, /Jl\. Melati, Cakung Barat, Cakung/)
})

// Jawaban Nominatim sungguhan untuk Hypermart Tole Iskandar, Depok: tanpa kecamatan sama sekali.
const HYPERMART = { display_name: 'Hypermart Tole Iskandar Depok, RT.02 / RW.08, Tole Iskandar, Abadijaya, Depok, Jawa Barat, 16414, Indonesia',
  address: { shop: 'Hypermart Tole Iskandar Depok', house_number: 'RT.02 / RW.08', road: 'Tole Iskandar', village: 'Abadijaya', city: 'Depok', state: 'Jawa Barat', 'ISO3166-2-lvl4': 'ID-JB', postcode: '16414' } }

test('kecamatan yang tidak dikirim Nominatim dilengkapi dari tabel wilayah', () => {
  const polos = petakan(HYPERMART)
  assert.equal(polos.district, null)                                   // tanpa pelengkap: kosong, tidak menebak
  const r = petakan(HYPERMART, cariKecamatan)
  assert.equal(r.village, 'Abadijaya'); assert.equal(r.district, 'Sukmajaya'); assert.equal(r.city_name, 'Depok'); assert.equal(r.province_name, 'Jawa Barat')
  assert.match(r.address, /Tole Iskandar, Abadijaya, Sukmajaya, Depok/)
})

test('kecamatan dari Nominatim tidak ditimpa tabel', () => {
  const r = petakan({ address: { road: 'Jl. A', village: 'Abadijaya', city_district: 'Cinere', city: 'Depok', state: 'Jawa Barat' } }, cariKecamatan)
  assert.equal(r.district, 'Cinere')
})

test('kabupaten: municipality adalah kecamatan, bukan kota', () => {
  const r = petakan({ address: { village: 'Sukamaju', municipality: 'Kecamatan Cibinong', county: 'Kabupaten Bogor', state: 'Jawa Barat' } })
  assert.equal(r.district, 'Cibinong'); assert.equal(r.city_name, 'Kabupaten Bogor'); assert.equal(r.village, 'Sukamaju')
})

test('RT/RW (neighbourhood) tidak dianggap kelurahan; kelurahan dan kecamatan tidak tertukar', () => {
  const r = petakan({ address: { neighbourhood: 'RW 05', suburb: 'Kebon Melati', city_district: 'Tanah Abang', city: 'Jakarta Pusat', state: 'DKI Jakarta' } })
  assert.equal(r.village, 'Kebon Melati'); assert.equal(r.district, 'Tanah Abang')
})

test('suburb saja = kelurahan; kecamatan tidak disamakan dengan kelurahan', () => {
  const r = petakan({ address: { suburb: 'Kebon Melati', city: 'Jakarta Pusat', state: 'DKI Jakarta' } })
  assert.equal(r.village, 'Kebon Melati'); assert.equal(r.district, null)
})

test('state_district berawalan Kabupaten dipakai sebagai kota bila tidak ada yang lain', () => {
  assert.equal(petakan({ address: { village: 'Kuta', state_district: 'Kabupaten Badung', state: 'Bali' } }).city_name, 'Kabupaten Badung')
})

test('tabel wilayah: nama kelurahan ganda atau tidak dikenal tidak ditebak', () => {
  assert.equal(cariKecamatan({ village: 'Tidak Ada Kelurahan Ini', city: 'Depok', province: 'Jawa Barat' }), null)
  const a = cariKecamatan({ village: 'Abadijaya', city: null, province: 'Jawa Barat' })    // tanpa kota: tetap pasti satu di Jawa Barat
  assert.equal(a?.district, 'Sukmajaya'); assert.equal(a?.city, 'Kota Depok')
  const banyak = cariKecamatan({ village: 'Sukamaju', city: null, province: null })        // nama umum di banyak tempat
  assert.equal(banyak, null)
})

test('tabel wilayah: Kota/Kabupaten dengan nama sama dibedakan awalannya', () => {
  const kab = cariKecamatan({ village: 'Pasir Mulya', city: 'Kota Bogor', province: 'Jawa Barat' })
  assert.equal(kab?.city, 'Kota Bogor')
  assert.equal(cariKecamatan({ village: 'Abadijaya', city: 'Kabupaten Depok', province: 'Jawa Barat' }), null)   // tidak ada Kabupaten Depok
})
