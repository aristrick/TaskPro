import { NextRequest, NextResponse } from 'next/server'
import { admin, fail, handler } from '../../../../lib/server'
import { BANTUAN, formatBelum, formatRekap, parseTanggal, pesanKode } from '../../../../lib/telegram'
import { chatDariInitData, tautanExcel } from '../../../../lib/telegramApp'

export const dynamic = 'force-dynamic'

// Data untuk Mini App (/tg). Wewenang sama dengan perintah bot: ditentukan akun yang tertaut ke pengguna Telegram.
export const POST = handler(async (req: NextRequest) => {
  const token = process.env.TELEGRAM_BOT_TOKEN
  if (!token) return fail('Bot belum diatur.', 500)
  const { initData, menu, jenis, aktif, id, tanggal } = await req.json()
  const chat = chatDariInitData(String(initData || ''), token)
  if (!chat) return fail('Buka halaman ini dari tombol Menu di bot Telegram.', 401)
  if (menu === 'bantuan') return NextResponse.json({ teks: BANTUAN })
  const db = admin()
  if (menu === 'daftar') {
    const { data: kode, error } = await db.rpc('telegram_bot_daftar', { p_user_id: String(id || ''), p_chat: chat, p_username: null })
    if (error) return fail(/^(ID |Akun )/.test(error.message) ? error.message : 'Gagal mendaftar.', 400)
    return NextResponse.json({ teks: pesanKode(String(kode), String(id)) })
  }
  const { data: akun, error: e1 } = await db.from('telegram_akun').select('profile_id,notif,profiles(user_id,nama,role)').eq('chat_id', chat).maybeSingle()
  if (e1) throw e1
  const prof = (Array.isArray(akun?.profiles) ? akun?.profiles[0] : akun?.profiles) as { user_id: string; nama: string; role: string } | undefined
  if (!akun || !prof) return menu ? fail('Telegram ini belum terhubung. Buka TaskPro > Aturan & Sistem > Telegram.', 403) : NextResponse.json({ belum: true })
  let notif = (akun.notif || {}) as Record<string, boolean>

  if (menu === 'rekap' || menu === 'kemarin' || menu === 'tanggal') {
    const t = parseTanggal(menu === 'kemarin' ? 'kemarin' : menu === 'tanggal' ? String(tanggal || '') : '', new Date(Date.now() + 7 * 36e5).toISOString().slice(0, 10))
    if ('galat' in t) return fail(t.galat, 400)
    const { data, error } = await db.rpc('telegram_rekap_frontliner', { p_profile: akun.profile_id, p_tgl: t.tgl })
    if (error) throw error
    return NextResponse.json({ teks: formatRekap(data, tautanExcel(req.nextUrl.origin, akun.profile_id, data.tanggal)) })
  }
  if (menu === 'belum') {
    const { data, error } = await db.rpc('telegram_belum', { p_profile: akun.profile_id })
    if (error) throw error
    return NextResponse.json({ teks: formatBelum(data) })
  }
  if (menu === 'notif' && (jenis === 'report' || jenis === 'backtrack' || (jenis === 'audit' && prof.role === 'mdm'))) {
    notif = { ...notif, [jenis]: aktif === true }
    const { error } = await db.from('telegram_akun').update({ notif }).eq('chat_id', chat)
    if (error) throw error
  }
  return NextResponse.json({ nama: prof.nama, id: prof.user_id, role: prof.role, notif })
})
