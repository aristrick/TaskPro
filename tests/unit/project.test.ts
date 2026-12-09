import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import DialogProvider from '../../components/Dialog'
import ProjectRow from '../../components/project/ProjectRow'
import ProjectDialog from '../../components/project/ProjectDialog'
import { bersihkanAngka, tampilAngka, angka, totalBiaya, biayaKosong, biayaDariDb, costRatio, persen, nilaiRatio, rupiah, ringkasBiaya, susunSdm, periksaProject, sdmTersedia, kunciForm, BATAS_DIGIT, produkAktifDariGabungan } from '../../lib/project'

const noop = () => {}
const fls = [
  { id: 'f1', user_id: '0300-TMTB01', nama: 'Marianah', cabang_id: 'c1', project_id: 'p1' },
  { id: 'f2', user_id: '0300-TMTB02', nama: 'Budi', cabang_id: 'c1', project_id: 'p2' },
  { id: 'f3', user_id: '0300-TMTB03', nama: 'Sari', cabang_id: 'c1', project_id: null },
  { id: 'f4', user_id: '0400-TMTB01', nama: 'Lain Cabang', cabang_id: 'c2', project_id: null },
]
const katalog = [{ id: 'a', product: 'BONTEH MATCHA', brand: 'BONTEH', active: true }, { id: 'b', product: 'SAYANG LIQUID', brand: 'SAYANG', active: true }, { id: 'c', product: 'LAMA', active: false }]

test('angka biaya: hanya digit, tanpa nol di depan, dibatasi di bawah 1e12, tampil dengan pemisah ribuan Indonesia', () => {
  assert.equal(bersihkanAngka('Rp 1.500.000'), '1500000'); assert.equal(bersihkanAngka('007'), '7'); assert.equal(bersihkanAngka('0'), '0'); assert.equal(bersihkanAngka('abc'), '')
  assert.equal(bersihkanAngka('9'.repeat(20)).length, BATAS_DIGIT); assert.ok(angka('9'.repeat(20)) < 1e12)
  assert.equal(tampilAngka('1500000'), '1.500.000'); assert.equal(tampilAngka(''), ''); assert.equal(angka(''), 0); assert.equal(angka(250), 250)
})

test('total biaya menjumlah lima komponen; baris dari database dibaca aman (null, string, desimal)', () => {
  const b = { ...biayaKosong(), gaji: '3000000', uang_bensin: '500000', uang_makan: '400000', sewa_motor: '300000', insentif: '100000' }
  assert.equal(totalBiaya(b), 4300000); assert.equal(totalBiaya(biayaKosong()), 0)
  assert.deepEqual(biayaDariDb({ gaji: '2000000.00', uang_bensin: null, insentif: 5 }), { gaji: '2000000', uang_bensin: '', uang_makan: '', sewa_motor: '', insentif: '5' })
  assert.deepEqual(biayaDariDb(null), biayaKosong())
})

test('cost ratio = biaya / omzet; tanpa omzet tidak ada rasio; penilaian warna', () => {
  assert.equal(costRatio(1000, 4000), 0.25); assert.equal(costRatio(1000, 0), null)
  assert.equal(persen(0.252), '25,2%'); assert.equal(persen(null), '-'); assert.equal(persen(1.5), '150%')
  assert.equal(nilaiRatio(null), 'kosong'); assert.equal(nilaiRatio(0.2), 'sehat'); assert.equal(nilaiRatio(0.3), 'pantau'); assert.equal(nilaiRatio(0.36), 'tinggi')
  assert.equal(rupiah(1234567), 'Rp 1.234.567')
  const sdm = [{ id: 'f1', biaya: { ...biayaKosong(), gaji: '1000' } }, { id: 'f3', biaya: { ...biayaKosong(), gaji: '3000' } }]
  assert.deepEqual(ringkasBiaya(sdm, { f1: 2000, f3: 6000 }), { biaya: 4000, omzet: 8000, ratio: 0.5 })
  assert.deepEqual(ringkasBiaya(sdm, null), { biaya: 4000, omzet: null, ratio: null })
})

test('kiriman ke server: tiap SDM membawa lima nominal berupa angka', () => {
  const k = susunSdm([{ id: 'f1', biaya: { ...biayaKosong(), gaji: '1.000', insentif: '50' } }])
  assert.deepEqual(k, [{ id: 'f1', gaji: 1000, uang_bensin: 0, uang_makan: 0, sewa_motor: 0, insentif: 50 }])
})

test('SDM yang bisa ditambahkan: satu cabang, belum di project lain, belum dipilih', () => {
  assert.deepEqual(sdmTersedia(fls, 'c1', null, []).map(f => f.id), ['f3'])                                    // f1 di p1 dan f2 di p2 tidak muncul; f4 cabang lain tidak muncul
  assert.deepEqual(sdmTersedia(fls, 'c1', 'p1', []).map(f => f.id), ['f1', 'f3'])                              // anggota project ini boleh dipilih lagi (mis. setelah dikeluarkan di popup)
  assert.deepEqual(sdmTersedia(fls, 'c1', 'p1', [{ id: 'f3', biaya: biayaKosong() }]).map(f => f.id), ['f1'])  // yang sudah dipilih tidak ditawarkan dua kali
})

test('validasi form: project baru wajib nama, SDM, dan produk; fokus harus bagian dari produk', () => {
  const ok = { nama: 'Proyek', sdm: [{ id: 'f3', biaya: biayaKosong() }], produk: ['a'], fokus: ['a'] }
  assert.equal(periksaProject(ok, true), null)
  assert.match(periksaProject({ ...ok, nama: '  ' }, true)!, /Nama project/)
  assert.match(periksaProject({ ...ok, sdm: [] }, true)!, /minimal satu SDM/)
  assert.match(periksaProject({ ...ok, produk: [], fokus: [] }, true)!, /minimal satu produk/)
  assert.match(periksaProject({ ...ok, fokus: ['b'] }, true)!, /Produk fokus harus termasuk/)
  assert.equal(periksaProject({ ...ok, sdm: [], produk: [], fokus: [] }, false), null)                          // project lama boleh dikosongkan
})

test('penanda perubahan form tidak terpengaruh urutan', () => {
  const a = { nama: 'X', sdm: [{ id: '1', biaya: biayaKosong() }, { id: '2', biaya: biayaKosong() }], produk: ['a', 'b'], fokus: [] }
  assert.equal(kunciForm(a), kunciForm({ ...a, sdm: [...a.sdm].reverse(), produk: ['b', 'a'], nama: ' X ' }))
  assert.notEqual(kunciForm(a), kunciForm({ ...a, sdm: [{ id: '1', biaya: { ...biayaKosong(), gaji: '1' } }, a.sdm[1]] }))
})

test('baris project: hanya nama dan ringkasan, seluruh baris bisa diklik, total biaya tampil', () => {
  const html = renderToStaticMarkup(h(ProjectRow, { p: { id: 'p1', name: 'TASKFORCE SUNTER' }, sdm: 3, produk: 5, fokus: 2, totalBiaya: 12500000, onBuka: noop }))
  assert.match(html, /TASKFORCE SUNTER/); assert.match(html, /3 SDM · 5 produk · 2 fokus/); assert.match(html, /Rp 12\.500\.000/)
  assert.match(html, /<button type="button" class="projrow"/); assert.match(html, /aria-label="Buka detail project TASKFORCE SUNTER"/)
})

const popup = (o: Record<string, unknown> = {}) => renderToStaticMarkup(h(DialogProvider, null, h(ProjectDialog, {
  proj: null, kode: '0300', fls, cabangId: 'c1', katalog, awal: { nama: '', sdm: [], produk: [], fokus: [] }, omzet: null, lain: [], produkLain: {}, onSimpan: async () => null, onTutup: noop, ...o } as never)))

test('popup project baru: semua isian ada (nama, SDM + 5 biaya, produk, fokus) dan catatan kerahasiaan biaya', () => {
  const html = popup()
  assert.match(html, /Buat project baru/); assert.match(html, /Nama project/); assert.match(html, /aria-label="Tambah SDM"/); assert.match(html, /aria-label="Cari produk"/)
  assert.match(html, /hanya terlihat oleh MDS, RMDM, dan MDM/); assert.match(html, /Belum ada SDM di project ini/)
  assert.match(html, /BONTEH MATCHA/); assert.match(html, /SAYANG LIQUID/); assert.doesNotMatch(html, />LAMA</)          // produk nonaktif tidak ditawarkan untuk project baru
  assert.match(html, /aria-label="Dibawa BONTEH MATCHA"/); assert.match(html, /aria-label="Fokus BONTEH MATCHA"/)
  assert.match(html, /Buat project<\/button>/); assert.match(html, /Batal/); assert.doesNotMatch(html, /Hapus project/)
  assert.match(html, /katalog yang dibuat MDM\/RMDM/)
})

test('popup project yang ada: SDM dengan lima kolom biaya, cost ratio per SDM dan total, tombol hapus', () => {
  const b = { ...biayaKosong(), gaji: '3000000', uang_bensin: '500000', uang_makan: '300000', sewa_motor: '200000', insentif: '0' }
  const html = popup({ proj: { id: 'p1', name: 'TASKFORCE SUNTER' }, awal: { nama: 'TASKFORCE SUNTER', sdm: [{ id: 'f1', biaya: b }], produk: ['a'], fokus: ['a'] }, omzet: { f1: 20000000 }, onHapus: noop })
  assert.match(html, />TASKFORCE SUNTER</); assert.match(html, /Marianah/)
  for (const k of ['Gaji', 'Uang bensin', 'Uang makan', 'Sewa motor', 'Insentif']) assert.match(html, new RegExp(`aria-label="${k} Marianah"`))
  assert.match(html, /value="3\.000\.000"/); assert.match(html, /Total biaya <b>Rp 4\.000\.000/); assert.match(html, /Omzet <b>Rp 20\.000\.000/)
  assert.match(html, /Cost ratio <b>20%/); assert.match(html, /Cost ratio project <b>20%/); assert.match(html, /pm-ratio sehat/)
  assert.match(html, /Hapus project/); assert.match(html, /aria-label="Keluarkan Marianah dari project"/); assert.match(html, />Simpan<\/button>/)
  assert.match(html, /aria-label="Fokus BONTEH MATCHA"[^>]*checked/)
})

test('popup: tanpa omzet (belum ada data) tidak menampilkan rasio, produk nonaktif yang masih di project tetap terlihat agar bisa dilepas', () => {
  const html = popup({ proj: { id: 'p1', name: 'P' }, awal: { nama: 'P', sdm: [{ id: 'f1', biaya: biayaKosong() }], produk: ['c'], fokus: [] }, omzet: null })
  assert.doesNotMatch(html, /Cost ratio <b>/); assert.match(html, /Cost ratio belum bisa dihitung/); assert.match(html, />LAMA</); assert.match(html, /nonaktif/)
})

test('produk project: yang nonaktif tidak ikut, urut nama, hasil gabungan bisa objek atau larik', () => {
  const rows = [{ products: { id: 'b', product: 'B', price: 1, active: true } }, { products: { id: 'x', product: 'X', price: 1, active: false } }, { products: [{ id: 'a', product: 'A', price: 1, active: true }] }, { products: null }]
  assert.deepEqual(produkAktifDariGabungan(rows as never).map(p => p.product), ['A', 'B']); assert.deepEqual(produkAktifDariGabungan(null), [])
})
