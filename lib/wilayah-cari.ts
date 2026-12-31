// Khusus server (jangan diimpor dari komponen): data wilayah ~1,2 MB akan ikut terkirim ke browser.
// Mencari Kecamatan dari nama Kelurahan/Desa + Kota + Provinsi memakai daftar kode wilayah Kemendagri (lib/wilayah-data.json, dibuat oleh scripts/bangun-wilayah.mjs).
import data from './wilayah-data.json'
import { kanon } from './wilayah'

type Baris = { kec: string; kota: string; nk: string; tipe: 'kota' | 'kab'; prov: string }
const rapi = (s: string) => s.toLowerCase().replace(/[.,'’]/g, ' ').replace(/\s+/g, ' ').trim()
const kel = (s: string) => rapi(s).replace(/^(kelurahan|kel|desa)\s+/, '')
const nmKota = (s: string) => rapi(s).replace(/^(kota|kabupaten|kab)\s+/, '').replace(/^(administrasi|adm)\s+/, '').trim()

let indeks: Map<string, Baris[]> | null = null
function muat() {
  if (indeks) return indeks
  indeks = new Map()
  for (const [prov, namaKota, kecs] of data as [string, string, Record<string, string[]>][]) {
    const b = { kota: namaKota, nk: nmKota(namaKota), tipe: /^kota\b/i.test(namaKota) ? 'kota' as const : 'kab' as const, prov: kanon(prov) || prov }
    for (const [kec, list] of Object.entries(kecs)) for (const nama of list) {
      const k = kel(nama), arr = indeks.get(k)
      if (arr) arr.push({ ...b, kec }); else indeks.set(k, [{ ...b, kec }])
    }
  }
  return indeks
}

// Kecamatan hanya dikembalikan bila hasilnya pasti satu. Nama kelurahan yang sama di dua kecamatan pada kota yang sama = null (tidak menebak).
export function cariKecamatan(w: { village: string; city: string | null; province: string | null }): { district: string; city: string } | null {
  let hit = muat().get(kel(w.village)) || []
  const prov = w.province && (kanon(w.province) || w.province)
  if (prov) hit = hit.filter(h => h.prov === prov)
  if (w.city) {
    const nk = nmKota(w.city), c = w.city.trim()
    hit = hit.filter(h => h.nk === nk)
    const tipe = /^kab/i.test(c) ? 'kab' : /^kota/i.test(c) ? 'kota' : null
    if (tipe) hit = hit.filter(h => h.tipe === tipe)
    else if (hit.some(h => h.tipe === 'kota') && hit.some(h => h.tipe === 'kab')) hit = hit.filter(h => h.tipe === 'kota')   // "Bandung" tanpa awalan = kotanya
  }
  const kec = [...new Set(hit.map(h => h.kec))]
  return kec.length === 1 ? { district: kec[0], city: hit[0].kota } : null
}

// ---- Daftar pilihan manual di form outlet (Provinsi -> Kota -> Kecamatan -> Kelurahan) ----
type Pohon = Map<string, Map<string, Record<string, string[]>>>
let pohonCache: Pohon | null = null
function pohon(): Pohon {
  if (pohonCache) return pohonCache
  pohonCache = new Map()
  for (const [prov, kota, kecs] of data as [string, string, Record<string, string[]>][]) {
    const p = kanon(prov) || prov
    if (!pohonCache.has(p)) pohonCache.set(p, new Map())
    pohonCache.get(p)!.set(kota.trim(), kecs)
  }
  return pohonCache
}
const urut = (a: string[]) => [...new Set(a.map(x => x.trim()))].sort((x, y) => x.localeCompare(y, 'id'))

// Isi satu tingkat: hanya prov = daftar kota; + kota = daftar kecamatan; + kec = daftar kelurahan.
export function daftarWilayah(prov: string, kota?: string | null, kec?: string | null): string[] {
  const p = pohon().get(kanon(prov) || prov)
  if (!p) return []
  if (!kota) return urut([...p.keys()])
  const k = p.get(kota)
  if (!k) return []
  if (!kec) return urut(Object.keys(k))
  return urut(Object.entries(k).find(([n]) => n.trim() === kec)?.[1] || [])
}

const padat = (s: string) => s.toLowerCase().replace(/^(kecamatan|kelurahan|desa)\s+/, '').replace(/[^a-z0-9]/g, '')   // "Pulo Gadung" = "Pulogadung"
type Wil = { province_name: string | null; city_name: string | null; district: string | null; village: string | null }

// Samakan hasil peta dengan nama resmi di daftar, supaya dropdown terisi benar. Hanya diubah bila cocoknya pasti satu (tidak menebak).
export function rapikanWilayah<T extends Wil>(w: T): T {
  const p = w.province_name ? pohon().get(kanon(w.province_name) || w.province_name) : undefined
  if (!p) return w
  const semua = [...p].flatMap(([kota, kecs]) => Object.entries(kecs).map(([kec, desa]) => ({ kota, kec: kec.trim(), desa })))
  const d = padat(w.district || ''), v = padat(w.village || '')
  const nk = w.city_name ? nmKota(w.city_name) : ''
  const kotaCocok = [...p.keys()].filter(k => nk && nmKota(k) === nk)
  const punyaDesa = (x: { desa: string[] }) => !!v && x.desa.some(n => padat(n) === v)
  let hit = semua.filter(x => padat(x.kec) === d && punyaDesa(x))
  if (!hit.length) hit = semua.filter(punyaDesa)
  if (!hit.length) hit = semua.filter(x => padat(x.kec) === d)
  if (hit.length > 1 && kotaCocok.length) hit = hit.filter(x => kotaCocok.includes(x.kota))
  if (hit.length === 1) {
    const x = hit[0]
    return { ...w, city_name: x.kota, district: x.kec, village: x.desa.find(n => padat(n) === v)?.trim() || w.village }
  }
  return kotaCocok.length === 1 ? { ...w, city_name: kotaCocok[0] } : w
}

// ---- Periksa Kecamatan/Kelurahan yang tersimpan terhadap daftar resmi ----
export type Periksa = { jenis: 'induk' | 'kec' | 'kel'; saran?: { district: string; village?: string } } | null

const samaTulis = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim()   // beda huruf besar/kecil dan spasi ganda bukan kesalahan

// Jumlah huruf yang harus diubah/ditambah/dibuang (huruf bersebelahan tertukar dihitung satu).
function jarakKata(a: string, b: string) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => Array.from({ length: b.length + 1 }, (_, j) => (i && j ? 0 : i + j)))
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1)
  }
  return d[a.length][b.length]
}

// Saran perbaikan hanya bila ada satu nama yang paling mirip; selain itu tidak menebak.
function mirip(nama: string, daftar: string[]): string | undefined {
  const n = padat(nama)
  if (!n) return
  const batas = n.length <= 4 ? 1 : 2
  const nilai = daftar.map(x => ({ x, j: jarakKata(n, padat(x)) })).filter(h => h.j <= batas).sort((a, b) => a.j - b.j)
  return nilai.length && (nilai.length === 1 || nilai[0].j < nilai[1].j) ? nilai[0].x : undefined
}

// null = sesuai, atau Kecamatan dan Kelurahan sama-sama kosong (tidak ada yang diperiksa).
export function periksaWilayah(w: Wil): Periksa {
  const d = samaTulis(w.district || ''), v = samaTulis(w.village || '')
  if (!d && !v) return null
  const p = w.province_name ? pohon().get(kanon(w.province_name) || w.province_name) : undefined
  if (!p || !w.city_name) return { jenis: 'induk' }
  const c = samaTulis(w.city_name)
  let kota = [...p.keys()].filter(k => samaTulis(k) === c)
  if (!kota.length) {   // "Jakarta Timur" = "Kota Administrasi Jakarta Timur"
    kota = [...p.keys()].filter(k => nmKota(k) === nmKota(c))
    if (/^kab/.test(c)) kota = kota.filter(k => /^kab/i.test(k))
    else if (kota.length > 1) kota = kota.filter(k => /^kota/i.test(k))
  }
  if (kota.length !== 1) return { jenis: 'induk' }
  const kecs = Object.entries(p.get(kota[0])!).map(([nama, desa]) => ({ nama: nama.trim(), desa: desa.map(x => x.trim()) }))
  const kec = kecs.find(k => samaTulis(k.nama) === d)
  if (kec) {
    if (!v || kec.desa.some(x => samaTulis(x) === v)) return null
    const s = mirip(v, kec.desa)
    return { jenis: 'kel', saran: s ? { district: kec.nama, village: s } : undefined }
  }
  // Kecamatan salah: cari dari namanya; bila tidak ketemu, dari Kelurahan yang hanya ada di satu kecamatan.
  let nama = mirip(d, kecs.map(k => k.nama))
  if (!nama && v) {
    const punya = kecs.filter(k => k.desa.some(x => samaTulis(x) === v))
    if (punya.length === 1) nama = punya[0].nama
  }
  const desa = kecs.find(k => k.nama === nama)?.desa
  return { jenis: 'kec', saran: nama ? { district: nama, village: desa?.find(x => samaTulis(x) === v) || (v ? mirip(v, desa!) : undefined) } : undefined }
}
