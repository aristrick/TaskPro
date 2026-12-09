import { test } from 'node:test'
import assert from 'node:assert/strict'
import { balikUrutan, asciiBersih, bungkus, kiriKanan, barisStruk, teksPolos, escpos, rawbtUrl, angka, type Struk } from '../../lib/escpos'

const struk: Struk = { judul: 'FAKTUR PENJUALAN', footer: '', kodePelanggan: '5200-98021012', cetakan: 2, cabang: 'Jl. Raya Bekasi KM 5, Cakung', nomor: 'AB12CD34', waktu: '05/10/2026 09.12', outlet: 'Wr Sambel Seruit', alamat: 'Jalan Dokter KRT Radjiman Widyodiningrat, Cakung, Jakarta Timur',
  frontliner: 'Amiruddin', userId: '0300-TMTB01', total: 25100,
  items: [{ nama: 'MAX BIO+ DISHWASH LIQUID 650ML SUPER PANJANG', qty: 2, harga: 8000, satuan: 'Bag' }, { nama: 'MBP - BONTEH MATCHA', qty: 1, harga: 9100, satuan: 'Bks' }] }

test('ASCII bersih: aksen dihapus, simbol diganti, karakter asing jadi ?', () => {
  assert.equal(asciiBersih('Café × 2 · Rp'), 'Cafe x 2 - Rp'); assert.equal(asciiBersih('日本'), '??')
  assert.equal(angka(1234567), '1.234.567')
})
test('bungkus kata dan potong kata yang terlalu panjang', () => {
  assert.deepEqual(bungkus('satu dua tiga empat', 9), ['satu dua', 'tiga', 'empat']); assert.deepEqual(bungkus('abcdefghij', 4), ['abcd', 'efgh', 'ij']); assert.deepEqual(bungkus('', 5), [''])
})
test('kiriKanan selalu pas selebar kolom', () => {
  assert.equal(kiriKanan('TOTAL', 'Rp 1.000', 20).length, 20); assert.equal(kiriKanan('NAMA PRODUK YANG SANGAT PANJANG SEKALI', '99.000', 20).length, 20)
})
test('tidak ada baris yang melebihi lebar kertas (58 mm = 32 kolom, 80 mm = 48 kolom)', () => {
  for (const w of [32, 48]) for (const b of barisStruk(struk, w)) assert.ok(b.t.length <= w, `"${b.t}" ${b.t.length} > ${w}`)
})
test('isi struk: item, subtotal, total, dan nomor', () => {
  const t = teksPolos(barisStruk(struk, 32), 32)
  assert.match(t, /FAKTUR PENJUALAN/); assert.match(t, /2 Bag\s+8\.000\s+0\s+16\.000/); assert.match(t, /Total\(Inc PPN\)\s+Rp\. 25\.100/); assert.match(t, /AB12CD34/); assert.match(t, /0300-TMTB01/)
  assert.match(t, /Cetakan ke 2/); assert.match(t, /Total Qty\s+0 Box \| 3 Non Box/); assert.match(t, /Sub Total\s+:?\s*25\.100/); assert.match(t, /P: 0 R: 0 E: 0/); assert.match(t, /FRM-FAA-019\.B Rev\.06/)
})
test('ESC/POS: diawali reset printer, berisi teks, diakhiri dorong kertas dan potong', () => {
  const d = escpos(barisStruk(struk, 32))
  assert.deepEqual([...d.slice(0, 2)], [0x1b, 0x40]); assert.deepEqual([...d.slice(-4)], [0x1d, 0x56, 0x42, 0x00])
  assert.ok(Buffer.from(d).toString('latin1').includes('Total(Inc PPN)')); assert.ok(d.every(b => b <= 0x7f))                    // murni ASCII/perintah
})
test('RawBT: format intent resmi dan isi base64 yang bisa dibaca kembali', () => {
  const d = Uint8Array.from([0x1b, 0x40, 0x41, 0x42]), u = rawbtUrl(d)
  assert.match(u, /^intent:base64,[A-Za-z0-9+/=]+#Intent;scheme=rawbt;package=ru\.a402d\.rawbtprinter;end;$/)
  assert.deepEqual([...Buffer.from(u.split(',')[1].split('#')[0], 'base64')], [0x1b, 0x40, 0x41, 0x42])
})

test('urutan struk mengikuti faktur Fastrata: kop, info faktur, item, total, QR, tanda terima', () => {
  const t = teksPolos(barisStruk(struk, 48), 48), at = (re: RegExp) => t.search(re)
  const urut = [/\*\* ASLI \*\*/, /PT\. FASTRATA BUANA/, /PUSAT/, /CABANG\s*:\s*Jl\. Raya Bekasi KM 5/, /FAKTUR PENJUALAN/, /No\.Faktur/, /Tanggal/, /Wiraniaga\s*:\s*0300-TMTB01/, /Pelanggan\s*:\s*5200-98021012 Wr Sambel Seruit/, /Kredit\/TEMPO\s*:\s*CASH\/05-10-2026/,
    /1\. MAX BIO/, /2\. MBP - BONTEH MATCHA/, /Total Qty/, /Total\(Inc PPN\)/, /\[ QR AB12CD34 \]/, /SARAN & KELUHAN/, /Barang diterima/, /FRM-FAA/].map(at)
  assert.ok(urut.every(i => i >= 0), urut.join()); assert.deepEqual(urut, [...urut].sort((a, b) => a - b))
})
test('total dicetak tinggi dua kali, QR berisi nomor faktur, dan ESC/POS memuat perintahnya', () => {
  const B = barisStruk(struk, 32)
  assert.ok(B.find(x => x.big && /Rp\. 25\.100/.test(x.t))); assert.equal(B.find(x => x.qr)?.t, 'AB12CD34')
  const d = [...escpos(B)], cari = (p: number[]) => d.some((_, i) => p.every((v, j) => d[i + j] === v))
  assert.ok(cari([0x1d, 0x21, 0x01])); assert.ok(cari([0x1d, 0x28, 0x6b, 3, 0, 49, 81, 48]))     // tinggi 2x, cetak QR
})
test('balik urutan: baris pertama jadi terakhir, tidak mengubah isi atau jumlah baris', () => {
  const B = barisStruk(struk, 32), R = balikUrutan(B)
  assert.equal(R.length, B.length); assert.equal(R[0].t, 'FRM-FAA-019.B Rev.06'); assert.equal(R[R.length - 1].t.trim(), '** ASLI **'); assert.equal(B[0].t.trim(), '** ASLI **')   // aslinya tidak berubah
  assert.deepEqual([...R].reverse(), B)
})

test('nomor faktur Fastrata (22 karakter) tetap utuh di 58 mm dan 80 mm, dan jadi isi QR', () => {
  const s: Struk = { ...struk, nomor: '101178799_0007602.1001' }
  for (const w of [32, 48]) {
    const B = barisStruk(s, w), t = teksPolos(B, w)
    for (const b of B) assert.ok(b.t.length <= w)
    assert.ok(t.includes('101178799_0007602.1001'), `nomor terpotong di ${w} kolom`)
    assert.equal(B.find(b => b.qr)?.t, '101178799_0007602.1001')
  }
  assert.match(teksPolos(barisStruk(s, 48), 48), /No\.Faktur\s+: 101178799_0007602\.1001/)
})
