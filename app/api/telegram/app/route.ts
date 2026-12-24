import { NextRequest, NextResponse } from 'next/server'
import { admin, fail, handler } from '../../../../lib/server'
import { formatBelum, formatRekap, parseTanggal } from '../../../../lib/telegram'
import { chatDariInitData } from '../../../../lib/telegramApp'

export const dynamic = 'force-dynamic'

// Data untuk Mini App (/tg). Wewenang sama dengan perintah bot: ditentukan akun yang tertaut ke pengguna Telegram.
export const POST = handler(async (req: NextRequest) => {
  const token = process.env.TELEGRAM_BOT_TOKEN
  if (!token) return fail('Bot belum diatur.', 500)
  const { initData, menu, jenis, aktif } = await req.json()
  const chat = chatDariInitData(String(initData || ''), token)
  if (!chat) return fail('Buka halaman ini dari tombol Menu di bot Telegram.', 401)
  const db = admin()
  const { data: akun, error: e1 } = await db.from('telegram_akun').select('profile_id,notif,profiles(user_id,nama,role)').eq('chat_id', chat).maybeSingle()
  if (e1) throw e1
  const prof = (Array.isArray(akun?.profiles) ? akun?.profiles[0] : akun?.profiles) as { user_id: string; nama: string; role: string } | undefined
  if (!akun || !prof) return fail('Telegram ini belum terhubung. Buka TaskPro > Aturan & Sistem > Telegram.', 403)
  let notif = (akun.notif || {}) as Record<string, boolean>

  if (menu === 'rekap' || menu === 'kemarin') {
    const t = parseTanggal(menu === 'kemarin' ? 'kemarin' : '', new Date(Date.now() + 7 * 36e5).toISOString().slice(0, 10))
    const { data, error } = await db.rpc('telegram_rekap', { p_profile: akun.profile_id, p_tgl: 'tgl' in t ? t.tgl : null })
    if (error) throw error
    return NextResponse.json({ teks: formatRekap(data) })
  }
  if (menu === 'belum') {
    const { data, error } = await db.rpc('telegram_belum', { p_profile: akun.profile_id })
    if (error) throw error
    return NextResponse.json({ teks: formatBelum(data) })
  }
  if (menu === 'notif' && (jenis === 'backtrack' || (jenis === 'audit' && prof.role === 'mdm'))) {
    notif = { ...notif, [jenis]: aktif === true }
    const { error } = await db.from('telegram_akun').update({ notif }).eq('chat_id', chat)
    if (error) throw error
  }
  return NextResponse.json({ nama: prof.nama, id: prof.user_id, role: prof.role, notif })
})
