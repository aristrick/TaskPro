// Susunan struk dan perintah printer thermal (ESC/POS). Murni (tanpa React/browser) agar bisa diuji.
export type Struk = {
  judul: string; footer: string; nomor: string; waktu: string
  outlet: string; alamat: string; frontliner: string; userId: string
  items: { nama: string; qty: number; harga: number; satuan?: string }[]; total: number
  kodePelanggan?: string   // kode outlet, tampil di depan nama pelanggan
  cabang?: string          // alamat cabang frontliner (dari tabel cabang), tampil di baris CABANG
  cetakan?: number         // "Cetakan ke N": 1 untuk cetak pertama, naik setiap cetak ulang
}
export type Baris = { t: string; c?: boolean; b?: boolean; big?: boolean; qr?: boolean }   // teks, rata tengah, tebal, tinggi dua kali, kode QR (isinya di t)

// Kop dan penutup faktur (tetap, sama untuk semua struk; alamat CABANG berbeda per cabang dan datang dari Struk). Ubah di sini jika alamat atau kontak berubah.
export const KOP = {
  perusahaan: 'PT. FASTRATA BUANA',
  pusat: 'Jl. Suci No. 75 RT.009/RW.04 Susukan - Ciracas', npwp: '01.548.048.6-007.000',
  hotline: '150 220', whatsapp: '+62 85880 150 220 (chat only)', email: 'pelanggan@fastratabuana.co.id', kodeForm: 'FRM-FAA-019.B Rev.06',
}

// Printer thermal murah hanya paham ASCII: hilangkan aksen dan ganti karakter khusus.
export const asciiBersih = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[×✕]/g, 'x').replace(/[·•–—]/g, '-').replace(/[^\x20-\x7E]/g, '?')
export const angka = (n: number) => Math.round(n).toLocaleString('id-ID')

// Bungkus per kata sesuai lebar kolom; kata yang lebih panjang dari lebar dipotong.
export function bungkus(teks: string, lebar: number): string[] {
  const out: string[] = []; let cur = ''
  for (let w of teks.split(/\s+/).filter(Boolean)) {
    while (w.length > lebar) { if (cur) { out.push(cur); cur = '' } out.push(w.slice(0, lebar)); w = w.slice(lebar) }
    if (!cur) cur = w; else if (cur.length + 1 + w.length <= lebar) cur += ' ' + w; else { out.push(cur); cur = w }
  }
  if (cur) out.push(cur)
  return out.length ? out : ['']
}
// "kiri ........ kanan" dalam satu baris selebar `lebar`.
export function kiriKanan(kiri: string, kanan: string, lebar: number) {
  const k = kiri.length + kanan.length + 1 > lebar ? kiri.slice(0, Math.max(0, lebar - kanan.length - 1)) : kiri
  return k + ' '.repeat(Math.max(1, lebar - k.length - kanan.length)) + kanan
}

// Tata letak mengikuti "Faktur Penjualan" PT. Fastrata Buana: kop, info faktur, tabel item, total, QR, lalu tanda terima.
export function barisStruk(s: Struk, w: number): Baris[] {
  const B: Baris[] = [], garis = '-'.repeat(w), lebar = w >= 48, kosong = () => B.push({ t: '' })
  const tengah = (t: string, b = false) => { if (t.trim()) bungkus(asciiBersih(t), w).forEach(x => B.push({ t: x, c: true, b })) }
  // "Label   : nilai", nilai yang panjang dilipat dan sejajar di bawah nilai pertama
  const kv = (label: string, val: string, lw: number, big = false) =>
    bungkus(asciiBersih(val), Math.max(8, w - lw - 2)).forEach((x, i) => B.push({ t: i === 0 ? `${label.padEnd(lw)}: ${x}` : ' '.repeat(lw + 2) + x, big }))
  const tanggal = (s.waktu.match(/\d{2}[-/.]\d{2}[-/.]\d{4}/)?.[0] ?? '').replace(/[/.]/g, '-')

  tengah('** ASLI **'); tengah(`Cetakan ke ${s.cetakan || 1}`); kosong()
  tengah(KOP.perusahaan, true); kosong()
  kv('PUSAT', KOP.pusat, 7); kv('NPWP', KOP.npwp, 7); kv('CABANG', s.cabang || '-', 7); kv('NPWP', '-', 7); kosong()

  tengah(s.judul, true); kosong()
  if (s.nomor.length > w - 14) { B.push({ t: 'No.Faktur' }); B.push({ t: '  ' + s.nomor }) } else kv('No.Faktur', s.nomor, 12)   // nomor panjang di 58 mm: baris sendiri
  kv('Tanggal', s.waktu, 12); kv('Wiraniaga', s.userId, 12)
  kv('Pelanggan', `${s.kodePelanggan ? s.kodePelanggan + ' ' : ''}${s.outlet}`, 12); kv('Alamat', s.alamat || '-', 12)
  kv('Kredit/TEMPO', `CASH/${tanggal}`, 12)

  // kolom tabel: Qty (kiri), Harga, Potongan, Jumlah (rata kanan)
  const jw = lebar ? 16 : 10, pw = lebar ? 10 : 5, hw = lebar ? 8 : 7, aw = w - jw - pw - hw
  const kolom = (a: string, h: string, p: string, j: string) => a.padEnd(aw) + h.padStart(hw) + p.padStart(pw) + j.padStart(jw)
  B.push({ t: kolom(lebar ? '  Qty' : 'Qty', 'Harga', lebar ? 'Potongan' : 'Pot.', lebar ? 'Jumlah(INC PPN)' : 'Jumlah') })
  s.items.forEach((it, i) => {
    bungkus(asciiBersih(`${i + 1}. ${it.nama}`), w).forEach(x => B.push({ t: x }))
    B.push({ t: kolom(`  ${it.qty} ${it.satuan || 'Pcs'}`, angka(it.harga), '0', angka(it.qty * it.harga)) })
    B.push({ t: '  P: 0 R: 0 E: 0' })
  })
  B.push({ t: garis })

  // ringkasan: berformat "Label : nilai" di 80 mm, "Label ...... nilai" di 58 mm (supaya tidak terlipat)
  const ringkas = (l: string, v: string, big = false) => lebar ? kv(l, v, 17, big) : B.push({ t: kiriKanan(l, v, w), big })
  ringkas('Total Qty', `0 Box | ${s.items.reduce((a, x) => a + x.qty, 0)} Non Box`)
  ringkas('Sub Total', angka(s.total)); ringkas('Potongan', '0'); ringkas('Potongan Tambahan', '0'); ringkas('Potongan OTP', '0')
  ringkas('Total(Inc PPN)', `Rp. ${angka(s.total)}`, true)
  B.push({ t: garis })

  B.push({ t: s.nomor, c: true, qr: true }); kosong()
  tengah('SARAN & KELUHAN'); tengah(`Hotline: ${KOP.hotline}`); tengah(`WhatsApp: ${KOP.whatsapp}`); tengah(`Email: ${KOP.email}`)
  tengah(s.footer); kosong()
  B.push({ t: kiriKanan('Barang diterima', `Tgl.${tanggal}`, w) }); B.push({ t: kiriKanan('Oleh:', KOP.perusahaan, w) })
  kosong(); kosong()
  B.push({ t: kiriKanan('(..........)', '(..........)', w) }); B.push({ t: KOP.kodeForm })
  return B
}

// Sebagian printer portable mengeluarkan kertas dengan baris pertama di bagian bawah (hasil terbaca dari bawah ke atas).
// Untuk printer seperti itu, baris dikirim terbalik supaya kertas yang dipegang terbaca: outlet, frontliner, produk, lalu terima kasih.
export const balikUrutan = (B: Baris[]): Baris[] => [...B].reverse()

// Teks polos untuk pratinjau layar.
export const teksPolos = (B: Baris[], w: number) => B.map(x => { const t = x.qr ? `[ QR ${x.t} ]` : x.t; return x.c ? ' '.repeat(Math.max(0, Math.floor((w - t.length) / 2))) + t : t }).join('\n')

// Kode QR bawaan printer (GS ( k, model 2, koreksi galat M). Printer tanpa fitur ini mengabaikannya.
export function qrBytes(isi: string): number[] {
  const d = [...asciiBersih(isi)].map(c => c.charCodeAt(0)), n = d.length + 3
  return [0x1d, 0x28, 0x6b, 4, 0, 49, 65, 50, 0,  0x1d, 0x28, 0x6b, 3, 0, 49, 67, 5,  0x1d, 0x28, 0x6b, 3, 0, 49, 69, 49,
    0x1d, 0x28, 0x6b, n & 255, n >> 8, 49, 80, 48, ...d,  0x1d, 0x28, 0x6b, 3, 0, 49, 81, 48]
}

// Byte ESC/POS: reset, rata tengah/kiri, tebal, teks ASCII, lalu dorong kertas dan potong (printer tanpa pemotong mengabaikannya).
export function escpos(B: Baris[]): Uint8Array {
  const o: number[] = [0x1b, 0x40]
  // Lebar blok struk = baris terpanjang (garis pemisah = lebar kertas yang dipilih). Baris rata kiri diberi spasi sampai selebar blok
  // lalu ikut dikirim rata tengah: seluruh struk berada di tengah kertas yang lebih lebar, dan kolom tetap sejajar.
  const w = Math.max(0, ...B.filter(x => !x.qr).map(x => asciiBersih(x.t).length))
  for (const x of B) {
    o.push(0x1b, 0x61, 1, 0x1b, 0x45, x.b ? 1 : 0)
    if (x.qr) { o.push(...qrBytes(x.t)); o.push(0x0a); continue }
    if (x.big) o.push(0x1d, 0x21, 0x01)                                   // tinggi dua kali, lebar tetap (jumlah kolom tidak berubah)
    const teks = asciiBersih(x.t)
    for (const ch of x.c || !teks ? teks : teks.padEnd(w)) o.push(ch.charCodeAt(0))
    o.push(0x0a); if (x.big) o.push(0x1d, 0x21, 0x00)
  }
  o.push(0x1b, 0x61, 0, 0x1b, 0x45, 0, 0x1b, 0x64, 4, 0x1d, 0x56, 0x42, 0x00)
  return Uint8Array.from(o)
}

// Android + aplikasi RawBT: format intent resmi RawBT (isi struk dikirim sebagai base64).
export function rawbtUrl(data: Uint8Array) {
  let bin = ''; for (let i = 0; i < data.length; i++) bin += String.fromCharCode(data[i])
  return `intent:base64,${btoa(bin)}#Intent;scheme=rawbt;package=ru.a402d.rawbtprinter;end;`
}
