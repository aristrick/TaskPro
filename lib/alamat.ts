import { kanon } from './wilayah'

export type Wil = { province_name?: string; city_name?: string; district?: string; village?: string }
const padat = (s: string) => s.toLowerCase().replace(/^(kota administrasi|kabupaten administrasi|kota|kabupaten|kab\.?|kecamatan|kelurahan|desa)\s+/, '').replace(/[^a-z0-9]/g, '')

// Susun ulang alamat setelah wilayah dipilih manual: bagian jalan/patokan di depan dipertahankan,
// lalu diikuti Kelurahan, Kecamatan, Kota, Provinsi yang baru. `lama` = wilayah sebelum diganti.
export function susunAlamat(alamat: string, lama: Wil, baru: Wil): string {
  const bagian = alamat.split(',').map(s => s.trim()).filter(Boolean)
  const wilayahLama = new Set([lama.village, lama.district, lama.city_name, lama.province_name].filter(Boolean).map(x => padat(x as string)))
  const jalan = (s: string) => /^(jalan|jl\.?|gang|gg\.?)\s/i.test(s)
  const batas = bagian.findIndex(s => !jalan(s) && (wilayahLama.has(padat(s)) || kanon(s) !== null))
  const depan = batas < 0 ? bagian : bagian.slice(0, batas)
  return [...depan, baru.village, baru.district, baru.city_name, baru.province_name]
    .filter((x, i, a): x is string => !!x && a.indexOf(x) === i).join(', ')
}

// Benar bila wilayah pilihan jelas berbeda dari wilayah di titik GPS. Kota hanya dibandingkan bila keduanya memakai nama resmi.
export function bedaDariTitik(pilih: Wil, titik: Wil | null): boolean {
  if (!titik?.province_name || !pilih.province_name) return false
  if (pilih.province_name !== titik.province_name) return true
  const resmi = (s?: string) => !!s && /^(kota|kabupaten) /i.test(s)
  return resmi(pilih.city_name) && resmi(titik.city_name) && pilih.city_name !== titik.city_name
}
