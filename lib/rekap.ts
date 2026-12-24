export const TZ = 'Asia/Jakarta'
// Zona waktu mengikuti cabang (WIB/WITA/WIT). Tanpa argumen = WIB.
export const OFFSET: Record<string, string> = { 'Asia/Jakarta': '+07:00', 'Asia/Makassar': '+08:00', 'Asia/Jayapura': '+09:00' }
export const day = (d: string | Date, tz = TZ) => new Date(d).toLocaleDateString('sv-SE', { timeZone: tz })
export const jam = (d: string | Date, tz = TZ) => new Date(d).toLocaleTimeString('sv-SE', { timeZone: tz })
export const hari = (d: string | Date, tz = TZ) => new Date(d).toLocaleDateString('en-US', { timeZone: tz, weekday: 'long' })
export const dt = (d: string | Date, tz = TZ) => `${day(d, tz)} ${jam(d, tz)}`
// Awal hari (00:00) di zona itu, n hari lalu, sebagai teks ISO yang dipahami database.
export const startOfDay = (tz = TZ, daysAgo = 0) => `${day(new Date(Date.now() - daysAgo * 864e5), tz)}T00:00:00${OFFSET[tz] || '+07:00'}`
export const dur = (a: string, b: string | null) => { if (!b) return ''; const s = Math.max(0, Math.round((+new Date(b) - +new Date(a)) / 1000)); return `${Math.floor(s / 3600)}:${Math.floor((s % 3600) / 60)}:${s % 60}` }
export const rp = (n: number) => 'Rp ' + Math.round(n).toLocaleString('id-ID')
export const VSEL = 'id,checkin_at,outlet_id,cabang(tz),outlets(name),sales(qty,value,is_focus,products(product))'

// Bentuk baris kunjungan sesuai VSEL.
export type KunjunganBaris = { checkin_at: string; outlet_id: string | number; cabang?: { tz?: string | null } | null; outlets?: { name?: string | null } | null
  sales?: { qty: number; value: number | string; is_focus?: boolean | null; products?: { product?: string | null } | null }[] | null }

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- dipakai banyak query dengan bentuk baris berbeda
export async function fetchAll(make: (from: number, to: number) => PromiseLike<{ data: any[] | null; error: any }>) {
  let all: any[] = []
  for (let f = 0; ; f += 1000) { const { data, error } = await make(f, f + 999); if (error) throw error; all = all.concat(data || []); if (!data || data.length < 1000) break }
  return all
}

export type OutletProd = { name: string; qty: number; value: number }
export type OutletRekap = { id: string | number; name: string; value: number; prod: OutletProd[] }
export type DayRekap = { value: number; oc: number; visits: number; prod: Record<string, { qty: number; value: number; focus: boolean; ec: number }>; outlets: OutletRekap[] }

// OC = jumlah outlet yang bertransaksi. EC produk fokus = jumlah outlet yang membeli produk itu; qty = total pcs.
export function rekap(visits: KunjunganBaris[]): Record<string, DayRekap> {
  const out: Record<string, DayRekap> = {}, oc: Record<string, Set<string | number>> = {}, ec: Record<string, Record<string, Set<string | number>>> = {}, ol: Record<string, Record<string, { id: string | number; name: string; value: number; prod: Record<string, { qty: number; value: number }> }>> = {}
  for (const v of visits) {
    const d = day(v.checkin_at, v.cabang?.tz || TZ); const r = (out[d] ||= { value: 0, oc: 0, visits: 0, prod: {}, outlets: [] })
    r.visits++
    for (const s of v.sales || []) {
      const p = s.products?.product || '-'; const q = (r.prod[p] ||= { qty: 0, value: 0, focus: !!s.is_focus, ec: 0 })
      q.qty += s.qty; q.value += Number(s.value); r.value += Number(s.value)
      ;(oc[d] ||= new Set()).add(v.outlet_id); ;((ec[d] ||= {})[p] ||= new Set()).add(v.outlet_id)
      const o = ((ol[d] ||= {})[v.outlet_id] ||= { id: v.outlet_id, name: v.outlets?.name || '-', value: 0, prod: {} }); o.value += Number(s.value)
      const op = (o.prod[p] ||= { qty: 0, value: 0 }); op.qty += s.qty; op.value += Number(s.value)
    }
  }
  for (const d in out) {
    out[d].oc = oc[d]?.size || 0
    for (const p in out[d].prod) out[d].prod[p].ec = ec[d]?.[p]?.size || 0
    out[d].outlets = Object.values(ol[d] || {}).map(o => ({ id: o.id, name: o.name, value: o.value, prod: Object.entries(o.prod).map(([name, x]) => ({ name, ...x })).sort((a, b) => b.value - a.value) })).sort((a, b) => b.value - a.value)
  }
  return out
}

// Rekap dari database bisa kekurangan kolom (fungsi rekap_saya versi lama, atau data tersimpan lama). Dirapikan agar tampilan tidak pernah
// membaca .map/.length dari undefined: tiap hari selalu punya prod (objek) dan outlets (larik, tiap outlet punya prod larik).
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- data mentah, tiap kolom diperiksa di bawah
type Mentah = any
export function rapikanRekap(data: unknown): Record<string, DayRekap> {
  const out: Record<string, DayRekap> = {}
  if (!data || typeof data !== 'object' || Array.isArray(data)) return out
  for (const [d, v] of Object.entries(data as Record<string, Mentah>)) {
    if (!v || typeof v !== 'object') continue
    const prod: DayRekap['prod'] = {}
    for (const [n, p] of Object.entries(v.prod && typeof v.prod === 'object' && !Array.isArray(v.prod) ? v.prod : {}) as [string, Mentah][])
      prod[n] = { qty: Number(p?.qty) || 0, value: Number(p?.value) || 0, focus: !!p?.focus, ec: Number(p?.ec) || 0 }
    const outlets: OutletRekap[] = (Array.isArray(v.outlets) ? v.outlets as Mentah[] : []).filter(o => o && typeof o === 'object').map(o => ({
      id: o.id, name: o.name || '-', value: Number(o.value) || 0,
      prod: (Array.isArray(o.prod) ? o.prod as Mentah[] : []).filter(p => p && typeof p === 'object').map(p => ({ name: p.name || '-', qty: Number(p.qty) || 0, value: Number(p.value) || 0 })) }))
    out[d] = { value: Number(v.value) || 0, oc: Number(v.oc) || 0, visits: Number(v.visits) || 0, prod, outlets }
  }
  return out
}

// Rupiah ringkas untuk grafik dan kartu: Rp 850 rb, Rp 1,2 jt, Rp 3,4 M
export const rpk = (n: number) => {
  const a = Math.abs(n), f = (x: number) => x.toFixed(1).replace('.', ',')
  if (a >= 1e9) return `Rp ${f(n / 1e9)} M`
  if (a >= 1e6) return `Rp ${f(n / 1e6)} jt`
  if (a >= 1e3) return `Rp ${Math.round(n / 1e3)} rb`
  return `Rp ${Math.round(n)}`
}

// Angka ringkas tanpa "Rp" untuk label di dalam grafik: 850 rb, 1,2 jt, 3,4 M
export const rpc = (n: number) => rpk(n).replace(/^Rp /, '')
// Skala sumbu Y yang rapi: 4 selang dengan langkah bulat (1, 2, 2,5, atau 5 x 10^n). Nilai tertinggi selalu muat.
export function skala(max: number): { top: number; ticks: number[] } {
  if (!(max > 0)) return { top: 0, ticks: [0] }
  const mentah = max / 4, mag = Math.pow(10, Math.floor(Math.log10(mentah)))
  const langkah = ([1, 2, 2.5, 5, 10].map(k => k * mag).find(x => x >= mentah) as number)
  return { top: langkah * 4, ticks: [0, 1, 2, 3, 4].map(i => langkah * i) }
}

// ---- Zona waktu untuk layar yang melihat banyak cabang (Home) ----
const ZONA = ['Asia/Jakarta', 'Asia/Makassar', 'Asia/Jayapura']   // urut dari barat ke timur
export const labelTz = (tz: string) => (({ 'Asia/Jakarta': 'WIB', 'Asia/Makassar': 'WITA', 'Asia/Jayapura': 'WIT' }) as Record<string, string>)[tz] || tz
// Zona acuan = zona paling timur di antara cabang yang terlihat, supaya "hari ini" tidak tertinggal untuk cabang WITA/WIT. Tanpa data: WIB.
export const tzAcuan = (tzs: string[]) => [...ZONA].reverse().find(z => tzs.includes(z)) || TZ
// Database mengelompokkan hari menurut zona tiap cabang (kunci tanggal lokal). Agar tidak ada yang terlewat, ambil jendela terlebar
// (00:00 di zona terdepan sampai 00:00 di zona paling belakang), lalu saring hasilnya dengan kunci tanggal.
export const jendela = (tglMulai: string, tglAkhirEksklusif: string) => ({ from: `${tglMulai}T00:00:00+09:00`, to: `${tglAkhirEksklusif}T00:00:00+07:00` })
export const tglBulanDepan = (tgl: string) => { const [y, m] = tgl.split('-').map(Number); return `${m === 12 ? y + 1 : y}-${String(m === 12 ? 1 : m + 1).padStart(2, '0')}-01` }
export const hanyaBulan = <T,>(rk: Record<string, T>, tgl: string): Record<string, T> => Object.fromEntries(Object.entries(rk).filter(([k]) => k.startsWith(tgl.slice(0, 7))))
