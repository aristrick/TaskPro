import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parsePerintah, parseTanggal, rupiah, formatRekap, formatBelum, formatNotifikasi, formatNotif, esc, kirimKePenerima } from '../../lib/telegram'

test('parsePerintah: perintah, argumen, dan sufiks @bot', () => {
  assert.deepEqual(parsePerintah('/rekap'), { cmd: 'rekap', arg: '' })
  assert.deepEqual(parsePerintah('/REKAP@TaskProBot kemarin'), { cmd: 'rekap', arg: 'kemarin' })
  assert.deepEqual(parsePerintah('  /daftar 0300-TMTB01 '), { cmd: 'daftar', arg: '0300-TMTB01' })
  assert.equal(parsePerintah('halo'), null)
  assert.equal(parsePerintah('/'), null)
})

test('parseTanggal: kosong, kemarin, dua format, dan penolakan', () => {
  assert.deepEqual(parseTanggal('', '2026-12-14'), { tgl: null })
  assert.deepEqual(parseTanggal('kemarin', '2026-12-14'), { tgl: '2026-12-13' })
  assert.deepEqual(parseTanggal('kemarin', '2026-01-01'), { tgl: '2025-12-31' })
  assert.deepEqual(parseTanggal('2026-12-10', '2026-12-14'), { tgl: '2026-12-10' })
  assert.deepEqual(parseTanggal('10-12-2026', '2026-12-14'), { tgl: '2026-12-10' })
  assert.deepEqual(parseTanggal('1/2/2026', '2026-12-14'), { tgl: '2026-02-01' })
  assert.ok('galat' in parseTanggal('31-02-2026', '2026-12-14'))
  assert.ok('galat' in parseTanggal('15-12-2026', '2026-12-14'))   // belum terjadi
  assert.ok('galat' in parseTanggal('besok', '2026-12-14'))
})

test('rupiah memakai titik ribuan', () => {
  assert.equal(rupiah(0), 'Rp 0'); assert.equal(rupiah(39500), 'Rp 39.500'); assert.equal(rupiah(1234567.6), 'Rp 1.234.568')
})

test('formatRekap: satu cabang tanpa total, banyak cabang dengan total, HTML di-escape', () => {
  const satu = formatRekap({ tanggal: '2026-12-14', cabang: [{ kode: '0300', nama: 'Jakarta <Timur> & Co', kunjungan: 12, efektif: 8, frontliner: 5, nilai: 1234000 }] })
  assert.match(satu, /Rekap 14 Des 2026/); assert.match(satu, /Jakarta &lt;Timur&gt; &amp; Co/); assert.match(satu, /Omzet Rp 1\.234\.000/); assert.doesNotMatch(satu, /<b>Total<\/b>/)
  const dua = formatRekap({ tanggal: '2026-12-14', cabang: [{ kode: '0300', nama: 'A', kunjungan: 2, efektif: 1, frontliner: 1, nilai: 1000 }, { kode: '0400', nama: 'B', kunjungan: 3, efektif: 2, frontliner: 2, nilai: 5000 }] })
  assert.match(dua, /Total<\/b>: kunjungan 5 · efektif 3 · omzet Rp 6\.000/)
  assert.ok(dua.indexOf('0400') < dua.indexOf('0300'))   // omzet terbesar di atas
  assert.match(formatRekap({ tanggal: '2026-12-14', cabang: [] }), /Tidak ada cabang/)
})

test('formatRekap membatasi 20 cabang agar pesan tidak melebihi batas Telegram', () => {
  const cabang = Array.from({ length: 60 }, (_, i) => ({ kode: String(1000 + i), nama: 'Cabang ' + i, kunjungan: 1, efektif: 1, frontliner: 1, nilai: i * 100 }))
  const t = formatRekap({ tanggal: '2026-12-14', cabang })
  assert.match(t, /\+40 cabang lain/); assert.ok(t.length < 4000)
})

test('formatBelum', () => {
  assert.match(formatBelum({ total: 0, belum: [] }), /Tidak ada frontliner/)
  assert.match(formatBelum({ total: 9, belum: [] }), /Semua 9 frontliner sudah check-in/)
  const t = formatBelum({ total: 9, belum: [{ user_id: '0300-TMTB01', nama: 'Ani', cabang: '0300' }] })
  assert.match(t, /1 dari 9/); assert.match(t, /0300-TMTB01 · Ani/)
})

test('formatNotifikasi: judul tebal, isi di-escape; formatNotif menampilkan audit hanya untuk MDM', () => {
  const t = formatNotifikasi('⚠️ Back Tracking\nOutlet: Toko <A> & B')
  assert.equal(t, '<b>⚠️ Back Tracking</b>\nOutlet: Toko &lt;A&gt; &amp; B')
  assert.equal(esc('<&>'), '&lt;&amp;&gt;')
  assert.doesNotMatch(formatNotif('mds', { backtrack: true }), /Perubahan data/)
  assert.match(formatNotif('mdm', { backtrack: true, audit: false }), /Perubahan data penting: <b>nonaktif/)
})

test('penerima yang gagal sementara dicoba lagi, tanpa kiriman dobel', async () => {
  const r = await kirimKePenerima([1, 2, 3, 4], [1], async c => c === 2 ? { ok: true } : { ok: false, blokir: c === 4, tunda: c === 3, pesan: '' })
  assert.deepEqual(r, { terima: [1, 2], blokir: [4], baru: 1, tunda: 1 })
})
