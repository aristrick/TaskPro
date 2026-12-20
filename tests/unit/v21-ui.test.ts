import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import OutletTabel from '../../components/schedule/OutletTabel'
import RayonPicker from '../../components/schedule/RayonPicker'
import RentangTanggal, { labelRentang } from '../../components/ui/RentangTanggal'
import KetentuanSistem from '../../components/KetentuanSistem'
import { perRayon, type OutletJadwal } from '../../lib/jadwal'

const noop = () => {}
const o = (id: number, name: string, rayon: number, lat: number | null, long: number | null): OutletJadwal => ({ id, ext_id: `ID${id}`, name, address: 'Jl. Contoh', rayon, tambahan: [], lat, long })

test('OutletTabel: kolom Jarak hanya ada bila lokasi aktif; outlet tanpa koordinat tampil strip', () => {
  const baris = [o(1, 'Wr Dekat', 1, -6.1, 106.9), o(2, 'Wr Tanpa Lokasi', 1, null, null)]
  const tanpa = renderToStaticMarkup(h(OutletTabel, { baris, rayonHari: [1], bisaUbah: false, onLepas: noop }))
  assert.doesNotMatch(tanpa, />Jarak</)
  const dgn = renderToStaticMarkup(h(OutletTabel, { baris, rayonHari: [1], bisaUbah: false, onLepas: noop, jarak: x => (x.lat == null ? null : 850) }))
  assert.match(dgn, /<th scope=\"col\" class=\"jr\">Jarak<\/th>/); assert.match(dgn, /<b>850 m<\/b>/); assert.match(dgn, /belum punya koordinat/)
})

test('RayonPicker: 24 rayon bisa dipilih lebih dari satu, yang terjadwal sudah terpilih, Simpan nonaktif sampai ada perubahan', () => {
  const per = perRayon([o(1, 'A', 1, null, null), o(2, 'B', 2, null, null), o(3, 'C', 2, null, null)])
  const rows = [{ id: 'x', minggu: 3, hari: 1, rayon: 1 }, { id: 'y', minggu: 3, hari: 1, rayon: 2 }, { id: 'z', minggu: 4, hari: 2, rayon: 2 }]
  const html = renderToStaticMarkup(h(RayonPicker, { minggu: 3, hari: 1, rows, per, onSimpan: noop, onTutup: noop }))
  assert.match(html, /Atur rayon · Senin/); assert.match(html, /Minggu ke 3/)
  assert.equal((html.match(/class=\"rp /g) || []).length, 24)
  assert.match(html, /aria-pressed=\"true\"[^>]*aria-label=\"R01, 1 outlet\"|aria-label=\"R01, 1 outlet\"[^>]*aria-pressed=\"true\"/)
  assert.match(html, /<b>2<\/b> rayon dipilih · <b>3<\/b> outlet/)                                  // R01 (1) + R02 (2)
  assert.match(html, /Juga dijadwalkan di Minggu ke 4 · Selasa/)                                      // R02 dipakai di hari lain
  assert.match(html, /<button type=\"button\" disabled=\"\">Simpan<\/button>/)
  assert.doesNotMatch(html, /Pilih rayon<\/h3>/)
})

test('RentangTanggal: satu tombol dengan label rentang; hari ini ditandai; kalender tertutup sampai diklik', () => {
  assert.equal(labelRentang('2026-12-20', '2026-12-20', '2026-12-20'), 'Hari ini · 20 Des 2026')
  assert.equal(labelRentang('2026-12-18', '2026-12-18', '2026-12-20'), '18 Des 2026')
  assert.equal(labelRentang('2026-12-01', '2026-12-20', '2026-12-20'), '1 Des – 20 Des 2026')
  assert.equal(labelRentang('2026-12-28', '2027-01-03', '2027-01-03'), '28 Des 2026 – 3 Jan 2027')
  const html = renderToStaticMarkup(h(RentangTanggal, { dari: '2026-12-20', sampai: '2026-12-20', hariIni: '2026-12-20', onPilih: noop }))
  assert.match(html, /Hari ini · 20 Des 2026/); assert.equal((html.match(/<button/g) || []).length, 1); assert.doesNotMatch(html, /rt-pop/)
})

test('Ketentuan & Panduan: bab bernomor dan pasal bernomor, semua bab tertutup di awal', () => {
  const html = renderToStaticMarkup(h(KetentuanSistem))
  assert.match(html, /Ketentuan &amp; Panduan Penggunaan/)
  for (const b of ['Peran dan hak akses', 'Project', 'Schedule', 'Outlet', 'Import DMP', 'Akun dan Frontliner', 'Produk dan harga', 'Stok pembawaan', 'Edit Penjualan', 'Tracking Go', 'Pantau', 'Report', 'Check-in, penjualan, dan stok']) assert.match(html, new RegExp(b))
  assert.equal((html.match(/aria-expanded=\"false\"/g) || []).length, 13); assert.doesNotMatch(html, /tnc-pasal/)
})
