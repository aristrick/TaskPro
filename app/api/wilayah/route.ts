import { NextResponse } from 'next/server'
import { caller, fail, handler } from '../../../lib/server'
import { daftarWilayah, periksaWilayah } from '../../../lib/wilayah-cari'

// Pilihan wilayah untuk pengisian manual. Data ~1,2 MB tetap di server; HP hanya mengambil daftar yang dibutuhkan.
export const GET = handler(async req => {
  if (!(await caller(req))) return fail('Tidak diizinkan', 403)
  const s = req.nextUrl.searchParams, prov = s.get('prov')
  if (!prov) return fail('Provinsi wajib diisi')
  return NextResponse.json(daftarWilayah(prov, s.get('kota'), s.get('kec')))
})

// Periksa banyak gabungan wilayah sekaligus. Isi: { data: [[provinsi, kota, kecamatan, kelurahan], ...] }; hasilnya berurutan sama.
export const POST = handler(async req => {
  if (!(await caller(req))) return fail('Tidak diizinkan', 403)
  const data = (await req.json().catch(() => null))?.data
  if (!Array.isArray(data) || data.length > 2000) return fail('Data wilayah tidak valid')
  const s = (x: unknown) => (typeof x === 'string' ? x.slice(0, 100) : '')
  return NextResponse.json(data.map(w => periksaWilayah({ province_name: s(w?.[0]), city_name: s(w?.[1]), district: s(w?.[2]), village: s(w?.[3]) })))
})
