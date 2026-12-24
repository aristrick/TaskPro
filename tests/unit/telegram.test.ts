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

test('formatRekap: per frontliner, total, tautan Excel, HTML di-escape', () => {
  const t = formatRekap({ tanggal: '2026-12-18', frontliner: [{ user_id: '0300-TMTB07', nama: 'A <B>', cabang: 'Pulogadung', tz: 'Asia/Jakarta', call: 35, oc: 20, selesai: '19:00', produk: [{ nama: 'Matcha', ec: 10, qty: 10, value: 200000 }] }] }, 'https://x/y?a=1&b=2')
  for (const s of ['Jumat, 18 Desember 2026', 'A &lt;B&gt;', 'EC Matcha: 10', 'Total Value: Rp 200.000', 'Selesai Input 19:00 WIB', 'a=1&amp;b=2']) assert.ok(t.includes(s), s)
})
test('formatBelum', () => {
  assert.match(formatBelum({ total: 2, belum: [{ user_id: '0300-TMTB07', nama: 'Adin', cabang: 'Pulogadung' }] }), /- PULOGADUNG-0300-TMTB07-ADIN-BELUM CHECKIN/)
  assert.match(formatBelum({ total: 2, belum: [] }), /sudah check-in/)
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
