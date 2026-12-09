// Menyusun struk dari kunjungan yang sedang berjalan. Dipanggil SEBELUM check-out, selagi daftar produk dan jumlahnya masih ada.
import type { Struk } from './escpos'
import type { Kunjungan, Me, Produk } from './types'

// Format tanggal faktur: 27-10-2026 / 16:00
export function waktuFaktur(d: Date, tz: string) {
  const f = new Intl.DateTimeFormat('id-ID', { timeZone: tz, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(d)
  const g = (t: string) => f.find(x => x.type === t)?.value ?? ''
  return `${g('day')}-${g('month')}-${g('year')} / ${g('hour')}:${g('minute')}`
}

export function susunStruk(p: { judul: string; footer: string; visit: Kunjungan; me: Me; produk: Produk[]; qty: Record<string, number>; tz: string; cabang?: string; sekarang?: Date }): Struk | null {
  const rinci = p.produk.filter(x => p.qty[x.id] > 0)
  if (!rinci.length) return null
  return {
    judul: p.judul, footer: p.footer, nomor: p.visit.no_faktur || String(p.visit.id).slice(0, 8).toUpperCase(),   // no_faktur dari database (migrasi 25); cadangan: ID kunjungan
    waktu: waktuFaktur(p.sekarang ?? new Date(), p.tz), kodePelanggan: p.visit.outlets?.code || undefined, cetakan: 1, cabang: p.cabang || undefined,
    outlet: p.visit.outlets?.name || '', alamat: p.visit.outlets?.address || '', frontliner: p.me.nama, userId: p.me.user_id,
    items: rinci.map(x => ({ nama: x.product, qty: p.qty[x.id], harga: Number(x.price) })),
    total: rinci.reduce((a, x) => a + p.qty[x.id] * Number(x.price), 0),
  }
}
