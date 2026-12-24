import { NextRequest, NextResponse } from 'next/server'
import { admin, caller, fail, handler } from '../../../../lib/server'
import { formatBelum, formatNotifikasi, kirimKePenerima, kirimPanjang } from '../../../../lib/telegram'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

// Mengirim antrean notifikasi. Boleh dipicu oleh: (1) penjadwal luar dengan header x-cron-secret = TELEGRAM_CRON_SECRET,
// (2) pengguna yang sedang login (aplikasi memanggilnya setelah menyimpan sesuatu). Aman dipanggil berulang: baris yang sedang
// dikirim proses lain tidak diambil lagi (diklaim 2 menit) dan setiap baris dicoba paling banyak 5 kali.
async function izinkan(req: NextRequest) {
  const k = process.env.TELEGRAM_CRON_SECRET
  if (k && req.headers.get('x-cron-secret') === k) return true
  return !!(await caller(req))
}

async function alirkan() {
  const db = admin(), mulai = Date.now()
  // Alarm belum input yang jatuh tempo
  const alarm = await db.rpc('telegram_alarm_ambil')
  if (alarm.error) console.error('telegram_alarm_ambil:', alarm.error.message)
  for (const a of (alarm.data || []) as { chat_id: number; pemilik: string; label: string }[]) {
    const { data, error } = await db.rpc('telegram_belum_input', { p_profile: a.pemilik })
    if (error) console.error('telegram_belum_input:', error.message)
    else if (data.belum.length) await kirimPanjang(Number(a.chat_id), formatBelum(data, a.label, 'BELUM INPUT PENJUALAN'))
  }
  const { data: baris, error } = await db.rpc('notif_ambil', { p_n: 10 })
  if (error) throw error
  let terkirim = 0, gagal = 0
  for (const r of (baris || []) as { id: number; jenis: string; cabang_id: string | null; kecuali: string | null; teks: string }[]) {
    if (Date.now() - mulai > 20000) break   // sisanya diambil pada putaran berikutnya
    const { data: pen } = await db.rpc('notif_penerima', { p_jenis: r.jenis, p_cabang: r.cabang_id, p_kecuali: r.kecuali })
    const chats = [...new Set(((pen || []) as { chat_id: number | string }[]).map(x => Number(x.chat_id)))]
    // terkirim_ke (migrasi 36) mencatat yang sudah menerima, supaya percobaan ulang tidak dobel.
    const { data: catatan, error: tanpaKolom } = await db.from('notif_antrean').select('terkirim_ke').eq('id', r.id).maybeSingle()
    const h = await kirimKePenerima(chats, ((catatan?.terkirim_ke || []) as (number | string)[]).map(Number), c => kirimPanjang(c, formatNotifikasi(r.teks)))
    for (const c of h.blokir) { await db.from('telegram_akun').delete().eq('chat_id', c); await db.from('telegram_grup').delete().eq('chat_id', c) }
    terkirim += h.baru
    if (h.tunda === 0 || (tanpaKolom && h.baru > 0)) await db.from('notif_antrean').update({ terkirim_at: new Date().toISOString() }).eq('id', r.id)
    else { gagal++; if (!tanpaKolom) await db.from('notif_antrean').update({ terkirim_ke: h.terima }).eq('id', r.id) }
  }
  await db.from('notif_antrean').delete().lt('at', new Date(Date.now() - 7 * 864e5).toISOString())
  return { diproses: (baris || []).length, terkirim, gagal }
}

const jalankan = handler(async req => {
  if (!(await izinkan(req))) return fail('Tidak diizinkan', 401)
  return NextResponse.json(await alirkan())
})
export const POST = jalankan
export const GET = jalankan
