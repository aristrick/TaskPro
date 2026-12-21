import { provinsiDari } from './wilayah'
// Alamat otomatis dari titik lat/long (OpenStreetMap Nominatim; pemakaian ringan). Gagal = null -> isi manual.
const kota = (s?: string) => !!s && /^(kota|kabupaten|jakarta )/i.test(s)
const tanpaAwalan = (s: string | null) => s ? s.replace(/^kecamatan\s+/i, '') : s

// Kecamatan yang tidak dikirim Nominatim (sering kosong di Indonesia) bisa dilengkapi lewat `lengkapi`, mis. tabel wilayah di server.
export type Pelengkap = (w: { village: string; city: string | null; province: string | null }) => { district: string; city?: string } | null

export function petakan(j: any, lengkapi?: Pelengkap) {
  const a = j?.address || {}
  // Kelurahan/desa. RT/RW dan dusun (neighbourhood, hamlet) bukan kelurahan, jadi tidak dipakai.
  const village = a.village || a.suburb || a.quarter || null
  let city = a.city || (kota(a.municipality) ? a.municipality : null) || (kota(a.city_district) ? a.city_district : null) || a.county || (kota(a.state_district) ? a.state_district : null) || null
  // Kecamatan: di kota biasanya suburb/city_district, di kabupaten sering di municipality ("Kecamatan Cibinong").
  let district = tanpaAwalan([a.suburb, a.city_district, a.municipality, a.county].find(x => x && x !== village && x !== city && !kota(x)) || null)
  if (!city && !district && a.municipality) city = a.municipality
  const province_name = provinsiDari(j)
  if (!district && village && lengkapi) {
    const w = lengkapi({ village, city, province: province_name })
    if (w) { district = w.district; city = city || w.city || null }
  }
  const address = [a.road, village, district !== village ? district : null, city].filter(Boolean).join(', ')
    || String(j?.display_name || '').split(',').slice(0, 3).join(',').trim()
  return { address, province_name, city_name: city, district, village }
}
