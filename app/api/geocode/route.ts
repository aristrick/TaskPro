import { NextResponse } from 'next/server'
import { caller, fail, handler } from '../../../lib/server'
import { petakan } from '../../../lib/petakan'
import { cariKecamatan, rapikanWilayah } from '../../../lib/wilayah-cari'

// Alamat dari koordinat. Dua hal menjaga layanan peta gratis tetap aman dipakai:
// 1) jawaban mentah layanan peta disimpan di tabel geocode_cache (koordinat dibulatkan 4 desimal, sekitar 11 m), jadi titik yang sama tidak ditanyakan dua kali.
//    Yang disimpan jawaban mentah, bukan hasil olahan, supaya perbaikan petakan berlaku juga untuk titik lama. Baris lama (hasil olahan, tanpa 'raw') dianggap belum ada dan diambil ulang;
// 2) permintaan ke layanan publik diberi jeda 1,1 detik (batas yang mereka tetapkan: 1 permintaan per detik) dan memakai identitas aplikasi.
let last = 0
let chain: Promise<unknown> = Promise.resolve()
const giliran = () => {
  const run = chain.then(async () => { const w = Math.max(0, last + 1100 - Date.now()); if (w) await new Promise(r => setTimeout(r, w)); last = Date.now() })
  chain = run.catch(() => {}); return run
}

export const GET = handler(async req => {
  const c = await caller(req); if (!c) return fail('Tidak diizinkan', 403)
  const lat = Number(req.nextUrl.searchParams.get('lat')), lng = Number(req.nextUrl.searchParams.get('lng'))
  if (!isFinite(lat) || !isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return fail('Koordinat tidak valid')
  const la = Math.round(lat * 1e4) / 1e4, ln = Math.round(lng * 1e4) / 1e4
  const { data: hit } = await c.db.from('geocode_cache').select('hasil').eq('lat4', la).eq('lng4', ln).maybeSingle()
  let raw = hit?.hasil?.raw
  if (!raw) {
    await giliran()
    const headers: Record<string, string> = { 'User-Agent': `TaskPro/1.0 (${process.env.GEOCODE_CONTACT || 'kontak belum diisi'})` }
    if (process.env.NEXT_PUBLIC_SITE_URL) headers.Referer = process.env.NEXT_PUBLIC_SITE_URL
    const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&addressdetails=1&zoom=18&accept-language=id&lat=${la}&lon=${ln}`, { headers, signal: AbortSignal.timeout(8000) })
    if (!r.ok) return fail(`Layanan alamat sedang tidak tersedia (${r.status}). Isi manual.`, 502)
    const j = await r.json()
    raw = { address: j?.address, display_name: j?.display_name }
    if (raw.address) await c.db.from('geocode_cache').upsert({ lat4: la, lng4: ln, hasil: { raw } }, { onConflict: 'lat4,lng4' })   // jawaban kosong/galat tidak disimpan
  }
  return NextResponse.json(rapikanWilayah(petakan(raw, cariKecamatan)))
})
