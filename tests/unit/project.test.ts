import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import DialogProvider from '../../components/Dialog'
import ProjectRow from '../../components/project/ProjectRow'
import ProjectDialog from '../../components/project/ProjectDialog'
import { bersihkanAngka, tampilAngka, angka, biayaKosong, biayaDariDb, costRatio, persen, nilaiRatio, rupiah, ringkasBiaya, susunBiaya, periksaProject, sdmTersedia, cariSdm, kunciForm, BATAS_DIGIT, produkAktifDariGabungan, hariKerjaOtomatis, hariEfektif, hitungBiaya, totalBiayaProject, periodeIni, namaPeriode, periodeValid, type FormProject } from '../../lib/project'

const noop = () => {}
const fls = [
  { id: 'f1', user_id: '0300-TMTB01', nama: 'Marianah', cabang_id: 'c1', project_id: 'p1' },
  { id: 'f2', user_id: '0300-TMTB02', nama: 'Budi', cabang_id: 'c1', project_id: 'p2' },
  { id: 'f3', user_id: '0300-TMTB03', nama: 'Sari', cabang_id: 'c1', project_id: null },
  { id: 'f4', user_id: '0400-TMTB01', nama: 'Lain Cabang', cabang_id: 'c2', project_id: null },
  { id: 'f5', user_id: '0300-TMTB05', nama: 'Dewi', cabang_id: 'c1', project_id: null },
]
const katalog = [{ id: 'a', product: 'BONTEH MATCHA', brand: 'BONTEH', active: true }, { id: 'b', product: 'SAYANG LIQUID', brand: 'SAYANG', active: true }, { id: 'c', product: 'LAMA', active: false }]
const form = (o: Partial<FormProject> = {}): FormProject => ({ nama: 'Proyek', sdm: ['f3'], produk: ['a'], fokus: ['a'], periode: '2026-12', hari: '', biaya: biayaKosong(), ...o })

test('angka biaya: hanya digit, tanpa nol di depan, dibatasi di bawah 1e12, tampil dengan pemisah ribuan Indonesia', () => {
  assert.equal(bersihkanAngka('Rp 1.500.000'), '1500000'); assert.equal(bersihkanAngka('007'), '7'); assert.equal(bersihkanAngka('0'), '0'); assert.equal(bersihkanAngka('abc'), '')
  assert.equal(bersihkanAngka('9'.repeat(20)).length, BATAS_DIGIT); assert.ok(angka('9'.repeat(20)) < 1e12)
  assert.equal(tampilAngka('1500000'), '1.500.000'); assert.equal(tampilAngka(''), ''); assert.equal(angka(''), 0); assert.equal(angka(250), 250)
})

test('hari kerja otomatis: Senin-Sabtu atau Senin-Jumat menurut kalender; periode tidak valid = 0', () => {
  assert.equal(hariKerjaOtomatis('2026-12', 6), 27); assert.equal(hariKerjaOtomatis('2026-12', 5), 23)       // Des 2026: 31 hari, 4 Minggu, 4 Sabtu
  assert.equal(hariKerjaOtomatis('2026-02', 6), 24); assert.equal(hariKerjaOtomatis('2024-02', 6), 25)         // Februari biasa dan kabisat
  assert.equal(hariKerjaOtomatis('2026-13', 6), 0); assert.equal(hariKerjaOtomatis('', 6), 0)
  assert.equal(periodeIni(new Date(2026, 11, 9)), '2026-12'); assert.equal(periodeIni(new Date(2027, 0, 1)), '2027-01')
  assert.ok(periodeValid('2026-12')); assert.ok(!periodeValid('2026-00')); assert.ok(!periodeValid('26-12')); assert.equal(namaPeriode('2026-12'), 'Desember 2026')
})

test('hari kerja yang diisi manual menggantikan hitungan kalender (libur nasional), dibatasi 0 sampai 31', () => {
  assert.equal(hariEfektif({ periode: '2026-12', hari: '' }, 6), 27); assert.equal(hariEfektif({ periode: '2026-12', hari: '' }, 5), 23)
  assert.equal(hariEfektif({ periode: '2026-12', hari: '24' }, 6), 24); assert.equal(hariEfektif({ periode: '2026-12', hari: '0' }, 6), 0)
  assert.equal(hariEfektif({ periode: '2026-12', hari: '99' }, 6), 31); assert.equal(hariEfektif({ periode: '2026-12', hari: ' ' }, 6), 27)
})

test('biaya dihitung per project: gaji dan sewa motor x SDM, bensin dan makan x SDM x hari kerja, insentif total', () => {
  const b = { gaji: '3000000', uang_bensin: '20000', uang_makan: '25000', sewa_motor: '500000', insentif: '1000000' }
  const h = hitungBiaya(b, 5, 26)
  assert.deepEqual(h.baris.map(x => [x.kunci, x.jumlah]), [['gaji', 15000000], ['uang_bensin', 2600000], ['uang_makan', 3250000], ['sewa_motor', 2500000], ['insentif', 1000000]])
  assert.equal(h.total, 24350000); assert.equal(h.perSdm, 4870000)
  assert.match(h.baris[1].rumus, /5 SDM × 26 hari × Rp 20\.000/); assert.equal(h.baris[4].rumus, 'total project')
  const nol = hitungBiaya(biayaKosong(), 0, 26); assert.equal(nol.total, 0); assert.equal(nol.perSdm, 0)             // tanpa SDM tidak membagi dengan nol
  assert.equal(hitungBiaya(b, 0, 26).total, 1000000); assert.equal(hitungBiaya(b, 0, 26).perSdm, 0)                  // hanya insentif yang tersisa
})

test('baris biaya project dari database dibaca aman (null, string, desimal) dan dijumlah per SDM', () => {
  assert.deepEqual(biayaDariDb({ gaji: '2000000.00', uang_bensin: null, insentif: 5 }), { gaji: '2000000', uang_bensin: '', uang_makan: '', sewa_motor: '', insentif: '5' })
  assert.deepEqual(biayaDariDb(null), biayaKosong())
  assert.equal(totalBiayaProject({ periode: '2026-12-01', hari_kerja: 26, gaji: 3000, uang_bensin: 10, uang_makan: 20, sewa_motor: 500, insentif: 400 }, 2), 8960)   // 2x3500 + 2x26x30 + 400
  assert.equal(totalBiayaProject(undefined, 3), 0); assert.equal(totalBiayaProject(null, 3), 0)
})

test('cost ratio = biaya / omzet; tanpa omzet tidak ada rasio; penilaian warna', () => {
  assert.equal(costRatio(1000, 4000), 0.25); assert.equal(costRatio(1000, 0), null)
  assert.equal(persen(0.252), '25,2%'); assert.equal(persen(null), '-'); assert.equal(persen(1.5), '150%')
  assert.equal(nilaiRatio(null), 'kosong'); assert.equal(nilaiRatio(0.2), 'sehat'); assert.equal(nilaiRatio(0.3), 'pantau'); assert.equal(nilaiRatio(0.36), 'tinggi')
  assert.equal(rupiah(1234567), 'Rp 1.234.567')
  const f = form({ sdm: ['f1', 'f3'], hari: '10', biaya: { ...biayaKosong(), gaji: '1000', uang_makan: '100', insentif: '200' } })   // 2x1000 + 2x10x100 + 200 = 4200
  const r = ringkasBiaya(f, 6, { f1: 2100, f3: 6300 })
  assert.equal(r.total, 4200); assert.equal(r.perSdm, 2100); assert.equal(r.omzet, 8400); assert.equal(r.ratio, 0.5)
  const tanpa = ringkasBiaya(f, 6, null); assert.equal(tanpa.omzet, null); assert.equal(tanpa.ratio, null)
  assert.equal(ringkasBiaya(form({ sdm: ['f1'] }), 6, { f1: 5000 }).ratio, null)                                   // biaya belum diisi: tidak ada rasio
})

test('kiriman ke server: periode, hari kerja efektif, dan lima nominal berupa angka', () => {
  const k = susunBiaya(form({ biaya: { ...biayaKosong(), gaji: '1.000', insentif: '50' } }), 6)
  assert.deepEqual(k, { periode: '2026-12', hari_kerja: 27, gaji: 1000, uang_bensin: 0, uang_makan: 0, sewa_motor: 0, insentif: 50 })
  assert.equal(susunBiaya(form({ hari: '24' }), 5).hari_kerja, 24); assert.equal(susunBiaya(form(), 5).hari_kerja, 23)
})

test('SDM yang bisa ditambahkan: satu cabang, belum di project lain, belum dipilih; bisa dicari nama atau ID', () => {
  assert.deepEqual(sdmTersedia(fls, 'c1', null, []).map(f => f.id), ['f3', 'f5'])                              // f1 di p1 dan f2 di p2 tidak muncul; f4 cabang lain tidak muncul
  assert.deepEqual(sdmTersedia(fls, 'c1', 'p1', []).map(f => f.id), ['f1', 'f3', 'f5'])                        // anggota project ini boleh dipilih lagi (mis. setelah dikeluarkan di popup)
  assert.deepEqual(sdmTersedia(fls, 'c1', 'p1', ['f3']).map(f => f.id), ['f1', 'f5'])                          // yang sudah dipilih tidak ditawarkan dua kali
  const bebas = sdmTersedia(fls, 'c1', null, [])
  assert.deepEqual(cariSdm(bebas, 'sar').map(f => f.id), ['f3']); assert.deepEqual(cariSdm(bebas, 'TMTB05').map(f => f.id), ['f5'])
  assert.deepEqual(cariSdm(bebas, '  ').map(f => f.id), ['f3', 'f5']); assert.deepEqual(cariSdm(bebas, 'zzz'), [])
})

test('validasi form: project baru wajib nama, produk, dan periode (SDM boleh menyusul); fokus harus bagian dari produk; hari kerja 0-31', () => {
  const ok = form()
  assert.equal(periksaProject(ok, true), null)
  assert.match(periksaProject({ ...ok, nama: '  ' }, true)!, /Nama project/)
  assert.equal(periksaProject({ ...ok, sdm: [] }, true), null)                                                   // SDM boleh menyusul
  assert.match(periksaProject({ ...ok, produk: [], fokus: [] }, true)!, /minimal satu produk/)
  assert.match(periksaProject({ ...ok, fokus: ['b'] }, true)!, /Produk fokus harus termasuk/)
  assert.match(periksaProject({ ...ok, periode: '' }, true)!, /bulan periode/)
  assert.match(periksaProject({ ...ok, hari: '40' }, true)!, /antara 0 dan 31/); assert.match(periksaProject({ ...ok, hari: 'x' }, true)!, /antara 0 dan 31/)
  assert.equal(periksaProject({ ...ok, hari: '0' }, true), null); assert.equal(periksaProject({ ...ok, hari: '31' }, true), null)
  assert.equal(periksaProject({ ...ok, sdm: [], produk: [], fokus: [] }, false), null)                          // project lama boleh dikosongkan
})

test('penanda perubahan form tidak terpengaruh urutan, tetapi peka pada biaya, periode, dan hari kerja', () => {
  const a = form({ sdm: ['1', '2'], produk: ['a', 'b'], fokus: [] })
  assert.equal(kunciForm(a), kunciForm({ ...a, sdm: ['2', '1'], nama: ' Proyek ' }))
  assert.notEqual(kunciForm(a), kunciForm({ ...a, produk: ['b', 'a'] }))                                      // urutan produk ikut dihitung sebagai perubahan
  assert.notEqual(kunciForm(a), kunciForm({ ...a, biaya: { ...biayaKosong(), gaji: '1' } }))
  assert.notEqual(kunciForm(a), kunciForm({ ...a, periode: '2027-01' })); assert.notEqual(kunciForm(a), kunciForm({ ...a, hari: '20' }))
  assert.equal(kunciForm(a, 6), kunciForm({ ...a, hari: '27' }, 6))                                            // sama dengan hitungan otomatis = tidak berubah
  assert.notEqual(kunciForm(a, 6), kunciForm(a, 5))                                                            // ganti kalender mengubah hari kerja
})

test('baris project: hanya nama dan ringkasan, seluruh baris bisa diklik, total biaya tampil', () => {
  const html = renderToStaticMarkup(h(ProjectRow, { p: { id: 'p1', name: 'TASKFORCE SUNTER' }, sdm: 3, produk: 5, fokus: 2, totalBiaya: 12500000, onBuka: noop }))
  assert.match(html, /TASKFORCE SUNTER/); assert.match(html, /3 SDM · 5 produk · 2 fokus/); assert.match(html, /Rp 12\.500\.000/)
  assert.match(html, /<button type="button" class="projrow"/); assert.match(html, /aria-label="Buka detail project TASKFORCE SUNTER"/)
})

const popup = (o: Record<string, unknown> = {}) => renderToStaticMarkup(h(DialogProvider, null, h(ProjectDialog, {
  proj: null, kode: '0300', fls, cabangId: 'c1', katalog, awal: form({ nama: '', sdm: [], produk: [], fokus: [] }), omzet: null, lain: [], produkLain: {}, onSimpan: async () => null, onTutup: noop, ...o } as never)))

test('popup project baru: nama, dua daftar SDM (tersedia dan anggota) dengan pencarian, biaya per project, produk; tanpa catatan panjang', () => {
  const html = popup()
  assert.match(html, /Buat project baru/); assert.match(html, /Nama project/); assert.match(html, /aria-label="Cari SDM"/); assert.match(html, /aria-label="Cari produk"/)
  assert.match(html, /aria-label="Tambah Sari"/); assert.match(html, /aria-label="Tambah Dewi"/)
  assert.doesNotMatch(html, /Marianah/); assert.doesNotMatch(html, /Budi/); assert.doesNotMatch(html, /Lain Cabang/)                      // SDM project lain dan cabang lain tidak muncul sama sekali
  assert.match(html, /Tersedia di cabang 0300/); assert.match(html, /Anggota project/); assert.match(html, /Belum ada anggota/); assert.match(html, /Tambah semua/)
  assert.doesNotMatch(html, /Belum ada SDM di project ini/); assert.doesNotMatch(html, /projempty/); assert.doesNotMatch(html, /combobox/)
  for (const t of ['hanya terlihat oleh MDS', 'Hanya SDM cabang', 'katalog yang dibuat MDM', 'Pindah project: keluarkan', 'Frontliner tidak bisa melihatnya']) assert.doesNotMatch(html, new RegExp(t))
  for (const k of ['Gaji', 'Uang bensin', 'Uang makan', 'Sewa motor', 'Insentif']) assert.match(html, new RegExp(`aria-label="${k}"`))
  assert.match(html, /aria-label="Periode biaya"/); assert.match(html, /aria-label="Hari kerja"/); assert.match(html, /aria-label="Hari kerja per minggu"/)
  assert.match(html, /per SDM \/ bulan/); assert.match(html, /per SDM \/ hari/); assert.match(html, /total project/)
  assert.match(html, /BONTEH MATCHA/); assert.match(html, /SAYANG LIQUID/); assert.doesNotMatch(html, />LAMA</)          // produk nonaktif tidak ditawarkan untuk project baru
  assert.match(html, /aria-label="Tambah produk BONTEH MATCHA"/); assert.doesNotMatch(html, /aria-label="Fokus BONTEH MATCHA"/); assert.match(html, /Belum ada produk\. Pilih dari katalog\./)   // belum dipilih: ada di katalog, belum di daftar dibawa
  assert.match(html, /Buat project<\/button>/); assert.match(html, /Batal/); assert.doesNotMatch(html, /Hapus project/)
  assert.doesNotMatch(html, /aria-label="Gaji Marianah"/)                                                    // tidak ada lagi isian biaya per SDM
})

test('popup project: produk dibawa tampil berurutan sesuai daftar (bukan abjad) dan tidak ada lagi di katalog', () => {
  const html = popup({ proj: { id: 'p1', name: 'P' }, awal: form({ nama: 'P', sdm: [], produk: ['b', 'a'], fokus: [] }) })
  const daftar = html.slice(html.indexOf('aria-label="Daftar produk project"'))
  assert.ok(daftar.indexOf('SAYANG LIQUID') < daftar.indexOf('BONTEH MATCHA'))                              // urutan didaftarkan: b lebih dulu dari a
  assert.match(daftar, /aria-label="Naikkan BONTEH MATCHA"/); assert.match(daftar, /aria-label="Lepas SAYANG LIQUID dari project"/)
  assert.doesNotMatch(html, /aria-label="Tambah produk BONTEH MATCHA"/); assert.match(html, /Semua produk katalog sudah masuk project/)   // daftar katalog tidak memanjang
})

test('popup project yang ada: anggota dengan cost ratio, rincian biaya per project (x SDM, x hari kerja), total, tombol hapus', () => {
  const b = { ...biayaKosong(), gaji: '3000000', uang_bensin: '20000', uang_makan: '30000', sewa_motor: '200000', insentif: '0' }
  const html = popup({ proj: { id: 'p1', name: 'TASKFORCE SUNTER' }, awal: form({ nama: 'TASKFORCE SUNTER', sdm: ['f1'], produk: ['a'], fokus: ['a'], hari: '26', biaya: b }), omzet: { f1: 20000000 }, onHapus: noop })
  assert.match(html, />TASKFORCE SUNTER</); assert.match(html, /Marianah/); assert.match(html, /aria-label="Keluarkan Marianah dari project"/)
  assert.match(html, /value="3\.000\.000"/); assert.match(html, /value="26"/)
  assert.match(html, /1 SDM × 26 hari × Rp 20\.000/); assert.match(html, /Total biaya project/); assert.match(html, /Rp 4\.500\.000/)               // 3.000.000 + 200.000 + 26x(20.000+30.000)
  assert.match(html, /Biaya per SDM/); assert.match(html, /Omzet Desember 2026/); assert.match(html, /Rp 20\.000\.000/)
  assert.match(html, /Cost ratio <b>22,5%/); assert.match(html, /Cost ratio project/); assert.match(html, /pm-ratio pantau/)                        // 4.500.000 / 20.000.000 = 22,5%
  assert.match(html, /Hapus project/); assert.match(html, />Simpan<\/button>/); assert.match(html, /aria-label="Fokus BONTEH MATCHA"[^>]*checked/)
  assert.match(html, /Hari kerja diisi manual/)                                                              // 26 beda dari hitungan Senin-Sabtu Des 2026 (27)
  const oto = popup({ proj: { id: 'p1', name: 'P' }, awal: form({ nama: 'P', sdm: ['f1'], hari: '27' }) })
  assert.match(oto, /Hari kerja otomatis dari kalender/); assert.match(oto, /value="27"/); assert.doesNotMatch(oto, /Hari kerja diisi manual/)
})

test('popup: hari kerja yang beda dari kalender ditandai manual dan bisa dikembalikan; biaya kosong tidak menampilkan rasio palsu', () => {
  const html = popup({ proj: { id: 'p1', name: 'P' }, awal: form({ nama: 'P', sdm: ['f1'], hari: '24' }), omzet: { f1: 5000 } })
  assert.match(html, /Hari kerja diisi manual/); assert.match(html, /Pakai otomatis \(27\)/); assert.match(html, /value="24"/)
  assert.doesNotMatch(html, /pm-ratio sehat/); assert.match(html, /Cost ratio <b>-<\/b>/)                       // omzet ada tetapi biaya belum diisi
})

test('popup: tanpa omzet tidak menampilkan rasio; produk nonaktif yang masih di project tetap terlihat agar bisa dilepas', () => {
  const html = popup({ proj: { id: 'p1', name: 'P' }, awal: form({ nama: 'P', sdm: ['f1'], produk: ['c'], fokus: [] }), omzet: null })
  assert.doesNotMatch(html, /Cost ratio <b>/); assert.doesNotMatch(html, /Cost ratio belum bisa dihitung/); assert.match(html, />LAMA</); assert.match(html, /nonaktif/)
})

test('produk project: yang nonaktif tidak ikut, urut nama, hasil gabungan bisa objek atau larik', () => {
  const rows = [{ products: { id: 'b', product: 'B', price: 1, active: true } }, { products: { id: 'x', product: 'X', price: 1, active: false } }, { products: [{ id: 'a', product: 'A', price: 1, active: true }] }, { products: null }]
  assert.deepEqual(produkAktifDariGabungan(rows as never).map(p => p.product), ['A', 'B']); assert.deepEqual(produkAktifDariGabungan(null), [])
})

test('produk project: urutan mengikuti urutan didaftarkan (kolom urutan), bukan abjad', () => {
  const mk = (id: string, product: string, urutan?: number) => ({ urutan, products: { id, product, price: 1, active: true } })
  const rows = [mk('c', 'ZETA', 3), mk('a', 'ALFA', 1), mk('b', 'MIKE', 2), { urutan: 4, products: { id: 'n', product: 'NONAKTIF', price: 1, active: false } }]
  assert.deepEqual(produkAktifDariGabungan(rows as never).map(p => p.product), ['ALFA', 'MIKE', 'ZETA'])
  assert.deepEqual(produkAktifDariGabungan([mk('c', 'ZETA', 1), mk('a', 'ALFA', 2)] as never).map(p => p.product), ['ZETA', 'ALFA'])
  assert.deepEqual(produkAktifDariGabungan([mk('c', 'ZETA'), mk('a', 'ALFA')] as never).map(p => p.product), ['ALFA', 'ZETA'])   // tanpa urutan: abjad
})

test('layar penjualan dan stok frontliner: satu daftar sesuai urutan project, fokus hanya lencana (tidak dipindah ke atas)', async () => {
  const { readFileSync } = await import('node:fs')
  const jual = readFileSync('components/hp/SellScreen.tsx', 'utf8'), stok = readFileSync('components/StokForm.tsx', 'utf8')
  for (const src of [jual, stok]) { assert.doesNotMatch(src, /Produk lain/); assert.doesNotMatch(src, /Produk fokus<\/(span|h4)>/) }
  assert.match(jual, /shown\.map\(prodRow\)/); assert.doesNotMatch(stok, /focusIds\.has\(b\.id\)/)
})

test('popup project: katalog dikelompokkan per kategori (abjad, tanpa kategori paling bawah), tiap kelompok punya tombol tambah semua', () => {
  const kat = [{ id: 'a', product: 'BONTEH MATCHA', brand: 'BONTEH', category_product: 'BONTEH FESTIVE', active: true }, { id: 'b', product: 'BIO+ 90ML', brand: 'BIO', category_product: 'BD NON FOOD', active: true },
    { id: 'c', product: 'BIO+ 210ML', brand: 'BIO', category_product: 'BD NON FOOD', active: true }, { id: 'd', product: 'LAIN', brand: 'X', active: true }]
  const html = popup({ katalog: kat })
  const pos = (t: string) => html.indexOf(t)
  assert.ok(pos('BD NON FOOD') > 0 && pos('BD NON FOOD') < pos('BONTEH FESTIVE') && pos('BONTEH FESTIVE') < pos('Tanpa kategori'))
  assert.match(html, /aria-label=\"Tambah semua produk BD NON FOOD\">Tambah 2</); assert.doesNotMatch(html, /Tambah semua produk BONTEH FESTIVE/)   // kelompok satu produk tidak perlu tombol
  assert.match(html, /aria-expanded=\"true\"/)
})

test('popup project: tombol urutan memakai panah naik/turun (bukan ikon grafik tren)', () => {
  const html = popup({ awal: form({ produk: ['a', 'b'], fokus: [] }), proj: { id: 'p1', name: 'X' } })
  assert.match(html, /M12 19V6M6 11\.500l6-6 6 6/); assert.match(html, /M12 5v13M6 12\.500l6 6 6-6/); assert.doesNotMatch(html, /m4 16 6-6 4 4 6-7/)
})
