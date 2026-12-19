import { NextRequest, NextResponse } from 'next/server'
import { admin, caller, fail, handler } from '../../../../lib/server'
import { formatNotifikasi, kirimTelegram } from '../../../../lib/telegram'

export const dynamic = 'force-dynamic'
export const maxDuration = 30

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
  const { data: baris, error } = await db.rpc('notif_ambil', { p_n: 10 })
  if (error) throw error
  let terkirim = 0, gagal = 0
  for (const r of (baris || []) as { id: number; jenis: string; cabang_id: string | null; kecuali: string | null; teks: string }[]) {
    if (Date.now() - mulai > 20000) break   // sisanya diambil pada putaran berikutnya
    const { data: pen } = await db.rpc('notif_penerima', { p_jenis: r.jenis, p_cabang: r.cabang_id, p_kecuali: r.kecuali })
    const chats = [...new Set(((pen || []) as { chat_id: number | string }[]).map(x => Number(x.chat_id)))]
    let sukses = 0, tunda = 0
    for (const c of chats) {
      const h = await kirimTelegram(c, formatNotifikasi(r.teks))
      if (h.ok) sukses++
      else if (h.blokir) await db.from('telegram_akun').delete().eq('chat_id', c)   // pengguna memblokir bot: tautan dilepas
      else if (h.tunda) tunda++
    }
    // Selesai bila ada yang terkirim atau memang tidak ada penerima; dicoba lagi hanya bila semua gagal sementara (jaringan/batas laju).
    if (sukses > 0 || tunda === 0) { await db.from('notif_antrean').update({ terkirim_at: new Date().toISOString() }).eq('id', r.id); terkirim += sukses } else gagal++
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
