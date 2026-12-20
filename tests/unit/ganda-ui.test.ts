import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import OutletTabel from '../../components/schedule/OutletTabel'
import RayonTag from '../../components/schedule/RayonTag'
import WeekBoard from '../../components/schedule/WeekBoard'
import { perRayon, ronaRayon, type OutletJadwal } from '../../lib/jadwal'

const o = (id: number, name: string, rayon: number, tambahan: number[] = [], ext_id: string | null = null): OutletJadwal => ({ id, ext_id, name, address: 'Jl. Contoh', rayon, tambahan })
const noop = () => {}
const lokasi = { pos: null, pesan: '', muat: false, ambil: noop }

test('RayonTag: kode rayon tertulis dan warna lewat --rh; aktif = terisi penuh', () => {
  const a = renderToStaticMarkup(h(RayonTag, { r: 3, aktif: true })), b = renderToStaticMarkup(h(RayonTag, { r: 3 }))
  assert.match(a, />R03</); assert.match(a, new RegExp(`--rh:${ronaRayon(3)}`)); assert.match(a, /rtag aktif/); assert.doesNotMatch(b, /aktif/)
})
test('OutletTabel: outlet ganda bertanda Ganda dengan semua rayonnya; tombol Lepas hanya untuk rayon tambahan hari itu', () => {
  const html = renderToStaticMarkup(h(OutletTabel, { baris: [o(1, 'Wr Mariyanah', 1, [3], '000910000'), o(2, 'Toko Biasa', 3)], rayonHari: [3], bisaUbah: true, onLepas: noop }))
  const [ganda, biasa] = html.split('<tr').slice(2)
  assert.match(ganda, /class="gd"/); assert.match(ganda, />Ganda</); assert.match(ganda, />R01</); assert.match(ganda, />R03</); assert.match(ganda, /000910000/)
  assert.match(ganda, /aria-label="Lepas Wr Mariyanah dari R03"/)          // R03 adalah rayon tambahan outlet ini
  assert.match(ganda, /rtag aktif[^>]*>R03/); assert.doesNotMatch(ganda, /rtag aktif[^>]*>R01/)   // hanya rayon hari ini yang terisi penuh
  assert.doesNotMatch(biasa, /Ganda/); assert.doesNotMatch(biasa, /Lepas/)
  assert.match(html, /<th scope="col">Outlet ID<\/th>/)                     // tabel punya kepala kolom (aksesibel)
})
test('OutletTabel: admin hanya-baca (tanpa hak ubah) tidak melihat kolom aksi', () => {
  const html = renderToStaticMarkup(h(OutletTabel, { baris: [o(1, 'Wr A', 1, [3])], rayonHari: [3], bisaUbah: false, onLepas: noop }))
  assert.doesNotMatch(html, /Lepas/); assert.doesNotMatch(html, />Aksi</)
})
test('WeekBoard: ubin hari menghitung outlet ganda dan rincian memuat tombol tambah outlet dari rayon lain', () => {
  const per = perRayon([o(1, 'Wr Mariyanah', 1, [3], '000910000'), o(2, 'Toko A', 3), o(3, 'Toko B', 1)])
  const html = renderToStaticMarkup(h(WeekBoard, { minggu: 1, rows: [{ id: 'a', minggu: 1, hari: 1, rayon: 3 }], per, posisi: null, hari: 1, onHari: noop, bisaUbah: true, onAtur: noop, onTambahOutlet: noop, onLepasOutlet: noop, lokasi }))
  assert.match(html, /2 outlet/); assert.match(html, /1 ganda/); assert.match(html, /Outlet dari rayon lain/); assert.match(html, /Menampilkan 2 dari 2 outlet/)
  assert.match(html, /Atur rayon/); assert.match(html, /aria-label="Atur rayon Senin Minggu ke 1"/); assert.doesNotMatch(html, /Rayon<\/button>/)   // kartu hari bisa diklik; tidak ada lagi tombol + Rayon dan x di tiap chip
  assert.doesNotMatch(html, /Lepas R03 dari/); assert.match(html, /Hitung jarak/)
  const baca = renderToStaticMarkup(h(WeekBoard, { minggu: 1, rows: [{ id: 'a', minggu: 1, hari: 1, rayon: 3 }], per, posisi: null, hari: 1, onHari: noop, bisaUbah: false, onAtur: noop, onTambahOutlet: noop, onLepasOutlet: noop, lokasi }))
  assert.doesNotMatch(baca, /Outlet dari rayon lain/); assert.doesNotMatch(baca, /Atur rayon/)
})

import BottomSheet from '../../components/ui/BottomSheet'
test('BottomSheet: tombol X dan tinggi tetap hanya bila diminta; sheet lain tidak berubah', () => {
  const dgn = renderToStaticMarkup(h(BottomSheet, { judul: 'Cari', onClose: noop, tombolTutup: true, children: h('p', null, 'isi') }))
  assert.match(dgn, /aria-label="Tutup"/); assert.match(dgn, /bsheet fix/); assert.match(dgn, /bsheet-hd/)
  const tanpa = renderToStaticMarkup(h(BottomSheet, { judul: 'Pilih rayon', onClose: noop, children: h('p', null, 'isi') }))
  assert.doesNotMatch(tanpa, /Tutup/); assert.doesNotMatch(tanpa, /bsheet fix/)
})
