import { test } from 'node:test'
import assert from 'node:assert/strict'
import { adalahSenin, bacaJadwalHariIni, hariIniDi, hariTerisi, kodeRayon, labelHari, letakRayon, outletHari, perRayon, rayonHari, rayonUrut, ringkasRayon, seninDari, tambahHari, namaHari, type Baris, type OutletJadwal } from '../../lib/jadwal'

const b = (id: string, minggu: number, hari: number, rayon: number): Baris => ({ id, minggu, hari, rayon })
const o = (id: number, name: string, rayon: number | null, ext_id: string | null = null, address = 'jl. x'): OutletJadwal => ({ id, ext_id, name, address, rayon })

test('kode rayon dan label hari', () => {
  assert.equal(kodeRayon(5), 'R05'); assert.equal(kodeRayon(24), 'R24'); assert.equal(ringkasRayon([3, 12]), 'R03, R12')
  assert.equal(labelHari(2, 3), 'Minggu ke 2 · Rabu'); assert.equal(namaHari(7), 'Minggu'); assert.equal(namaHari(0), 'Minggu')
})
test('isi urut: Minggu 1 Senin = R01 sampai Minggu 4 Sabtu = R24, tiap rayon sekali', () => {
  assert.equal(rayonUrut(1, 1), 1); assert.equal(rayonUrut(1, 6), 6); assert.equal(rayonUrut(2, 1), 7); assert.equal(rayonUrut(4, 6), 24)
  const semua = [1, 2, 3, 4].flatMap(m => [1, 2, 3, 4, 5, 6].map(h => rayonUrut(m, h)))
  assert.equal(new Set(semua).size, 24)
})
test('rayon per hari, hari terisi, dan letak rayon', () => {
  const rows = [b('a', 1, 1, 5), b('b', 1, 1, 2), b('c', 1, 3, 7), b('d', 2, 1, 5)]
  assert.deepEqual(rayonHari(rows, 1, 1).map(x => x.rayon), [2, 5])   // terurut, satu hari boleh lebih dari satu rayon
  assert.deepEqual(rayonHari(rows, 3, 1), [])
  assert.equal(hariTerisi(rows, 1), 2); assert.equal(hariTerisi(rows, 2), 1); assert.equal(hariTerisi(rows, 4), 0)
  assert.deepEqual(letakRayon(rows, 5).map(x => `${x.minggu}/${x.hari}`), ['1/1', '2/1'])
})
test('outlet per hari: gabungan rayon, disaring nama/Outlet ID/alamat, outlet tanpa rayon diabaikan', () => {
  const per = perRayon([o(1, 'Wr Laila', 5, '111222333'), o(2, 'Wr Opik', 5, '444555666', 'sungai tiram'), o(3, 'Tk Jaya', 2), o(4, 'Tanpa rayon', null)])
  const h = outletHari([5, 2], per)
  assert.equal(h.total, 3); assert.deepEqual(h.tampil.map(x => x.name), ['Tk Jaya', 'Wr Laila', 'Wr Opik'])   // R02 dulu, lalu R05 urut nama
  assert.deepEqual(outletHari([5], per, '4445').tampil.map(x => x.name), ['Wr Opik'])          // cari lewat Outlet ID
  assert.deepEqual(outletHari([5], per, 'TIRAM').tampil.map(x => x.name), ['Wr Opik'])         // cari lewat alamat, tanpa membedakan huruf besar/kecil
  assert.equal(outletHari([5], per, 'zzz').total, 2)                                            // jumlah (lencana) tidak berubah karena pencarian
  assert.equal(outletHari([], per).total, 0)
})
test('jadwal_hari_ini dibaca aman', () => {
  assert.deepEqual(bacaJadwalHariIni({ locked: true, minggu: 2, hari: 3, rayon: [5, 6] }), { locked: true, minggu: 2, hari: 3, rayon: [5, 6] })
  assert.deepEqual(bacaJadwalHariIni({ locked: 'true', rayon: ['7', 99, 'x', 0] }), { locked: false, minggu: null, hari: null, rayon: [7] })   // hanya `true` sungguhan yang mengunci
  assert.equal(bacaJadwalHariIni(null), null); assert.equal(bacaJadwalHariIni('x'), null)
})
test('tanggal: Senin, awal minggu, dan penambahan hari', () => {
  assert.equal(adalahSenin('2026-11-02'), true); assert.equal(adalahSenin('2026-11-03'), false)
  assert.equal(adalahSenin('2026-02-30'), false); assert.equal(adalahSenin('bukan tanggal'), false)
  assert.equal(seninDari('2026-11-11'), '2026-11-09')   // Rabu -> Senin minggu itu
  assert.equal(seninDari('2026-11-15'), '2026-11-09')   // Minggu masih termasuk minggu yang sama
  assert.equal(seninDari('2026-11-09'), '2026-11-09')
  assert.equal(tambahHari('2026-11-09', -7), '2026-11-02'); assert.equal(tambahHari('2026-12-30', 3), '2027-01-02')
  assert.equal(hariIniDi('Asia/Jakarta', new Date('2026-11-10T20:00:00Z')), '2026-11-11')   // sudah lewat tengah malam WIB
  assert.equal(hariIniDi('Asia/Jayapura', new Date('2026-11-10T15:30:00Z')), '2026-11-11')
})

import { hariAwal } from '../../lib/jadwal'
test('hari yang dibuka otomatis: hari ini bila minggu berjalan, jika tidak hari terisi pertama, jika tidak Senin', () => {
  const rows = [b('a', 3, 4, 5), b('b', 3, 2, 6)]
  assert.equal(hariAwal(rows, 2, { minggu: 2, hari: 5 }), 5)      // minggu berjalan: hari ini
  assert.equal(hariAwal(rows, 3, { minggu: 2, hari: 5 }), 2)      // minggu lain: hari terisi pertama
  assert.equal(hariAwal(rows, 4, { minggu: 2, hari: 5 }), 1)      // minggu kosong: Senin
  assert.equal(hariAwal(rows, 2, { minggu: 2, hari: 7 }), 1)      // hari ini Minggu (tanpa jadwal): jangan memilih hari 7
  assert.equal(hariAwal(rows, 1, null), 1)
})

// ---- Outlet ganda: satu outlet (Outlet ID sama) berada di beberapa rayon ----
import { adalahGanda, gabungRayon, ronaRayon, semuaRayon, tambahanDiHari } from '../../lib/jadwal'
const og = (id: number, name: string, rayon: number | null, tambahan: number[] = [], ext_id: string | null = null): OutletJadwal => ({ id, ext_id, name, address: 'jl. x', rayon, tambahan })

test('gabungRayon: utama + tambahan, terurut, tanpa kembar, nilai tidak sah dibuang', () => {
  assert.deepEqual(gabungRayon(3, [1, 3, 1]), [1, 3])                       // tambahan yang sama dengan rayon utama tidak menggandakan
  assert.deepEqual(gabungRayon(15, [{ rayon: 3 }, { rayon: 1 }]), [1, 3, 15]) // bentuk baris dari database ({rayon})
  assert.deepEqual(gabungRayon(null, [5]), [5]); assert.deepEqual(gabungRayon(undefined, undefined), [])
  assert.deepEqual(gabungRayon(2, [0, 25, 1.5, NaN]), [2])                  // di luar 1–24 atau bukan bilangan bulat diabaikan
})
test('outlet ganda: dikenali dari lebih dari satu rayon; rayon tambahan yang bisa dilepas hanya yang tampil pada hari itu', () => {
  const a = og(1, 'Wr Mariyanah', 1, [3], '000910000'), b = og(2, 'Wr Biasa', 2)
  assert.equal(adalahGanda(a), true); assert.equal(adalahGanda(b), false); assert.deepEqual(semuaRayon(a), [1, 3])
  assert.deepEqual(tambahanDiHari(a, [3]), [3])      // hari yang berisi R03: R03 adalah rayon tambahan, boleh dilepas dari hari itu
  assert.deepEqual(tambahanDiHari(a, [1]), [])       // hari yang berisi R01: itu rayon utama, tidak bisa dilepas dari sini
  assert.deepEqual(tambahanDiHari(a, [1, 3]), [3]); assert.deepEqual(tambahanDiHari(b, [2]), [])
})
test('perRayon: outlet ganda muncul di semua rayonnya; satu hari dengan dua rayon yang sama-sama memuatnya tidak menggandakan', () => {
  const per = perRayon([og(1, 'Wr Mariyanah', 1, [3], '000910000'), og(2, 'Toko A', 1), og(3, 'Toko B', 3), og(4, 'Tanpa rayon', null)])
  assert.deepEqual(per.get(1)!.map(x => x.name), ['Wr Mariyanah', 'Toko A']); assert.deepEqual(per.get(3)!.map(x => x.name), ['Wr Mariyanah', 'Toko B'])
  const r3 = outletHari([3], per); assert.equal(r3.total, 2); assert.equal(r3.ganda, 1)
  const dua = outletHari([1, 3], per)                  // hari berisi R01 dan R03: Wr Mariyanah ada di keduanya, tetapi dihitung sekali
  assert.equal(dua.total, 3); assert.equal(dua.ganda, 1); assert.deepEqual(dua.tampil.map(x => x.name), ['Toko A', 'Wr Mariyanah', 'Toko B'])
  assert.equal(outletHari([1], per, '910').tampil.length, 1)            // dicari lewat Outlet ID
  assert.equal(outletHari([1], per, 'zzz').ganda, 1)                    // jumlah ganda tidak ikut berubah karena pencarian
})
test('rona rayon: tetap, 0–359, dan 24 rayon semuanya berbeda', () => {
  const rona = Array.from({ length: 24 }, (_, i) => ronaRayon(i + 1))
  assert.ok(rona.every(x => Number.isInteger(x) && x >= 0 && x < 360)); assert.equal(new Set(rona).size, 24)
  assert.equal(ronaRayon(3), ronaRayon(3))
})
