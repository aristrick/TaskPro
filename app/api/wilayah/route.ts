import { NextResponse } from 'next/server'
import { caller, fail, handler } from '../../../lib/server'
import { daftarWilayah } from '../../../lib/wilayah-cari'

// Pilihan wilayah untuk pengisian manual. Data ~1,2 MB tetap di server; HP hanya mengambil daftar yang dibutuhkan.
export const GET = handler(async req => {
  if (!(await caller(req))) return fail('Tidak diizinkan', 403)
  const s = req.nextUrl.searchParams, prov = s.get('prov')
  if (!prov) return fail('Provinsi wajib diisi')
  return NextResponse.json(daftarWilayah(prov, s.get('kota'), s.get('kec')))
})
