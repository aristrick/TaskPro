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
