import { NextRequest, NextResponse } from 'next/server'
import { tautanExcel } from '../../../../lib/telegramApp'
import { perintahAlarm } from '../../../../lib/telegramAlarm'
import { tanganiGrup } from '../../../../lib/telegramGrup'
import { admin } from '../../../../lib/server'
import { BANTUAN, SAMBUTAN, TANYA_TANGGAL, gabungan, panggilTelegram, esc, formatBelum, formatNotif, formatRekap, kirimPanjang, kirimTelegram, pesanKode, parsePerintah, parseTanggal } from '../../../../lib/telegram'

type Pesan = { chat: { id: number; type: string; title?: string }; from?: { id?: number; username?: string }; text: string }
type Profil = { user_id: string; nama: string; role: string }
type AkunRow = { profile_id: string; notif: Record<string, unknown> | null; profiles: Profil | Profil[] | null }
const pesanGalat = (e: unknown) => (e instanceof Error ? e.message : typeof e === 'object' && e && 'message' in e ? String((e as { message: unknown }).message) : String(e))

export const maxDuration = 60
export const dynamic = 'force-dynamic'
const OK = () => NextResponse.json({ ok: true })
const hariIniWib = () => new Date(Date.now() + 7 * 36e5).toISOString().slice(0, 10)

// Pesan masuk dari Telegram. Selalu dijawab 200 agar Telegram tidak mengulang kiriman; kegagalan dibalas sebagai pesan ke pengguna.
export async function POST(req: NextRequest) {
  const rahasia = process.env.TELEGRAM_WEBHOOK_SECRET
  if (!rahasia || req.headers.get('x-telegram-bot-api-secret-token') !== rahasia) return NextResponse.json({ error: 'Tidak diizinkan' }, { status: 401 })
  let upd: { message?: Partial<Pesan> } | null
  try { upd = await req.json() } catch { return OK() }
  const pesan = upd?.message
  // Grup yang naik menjadi supergrup mendapat ID baru
  const pindah = (pesan as { migrate_to_chat_id?: number } | undefined)?.migrate_to_chat_id
  if (pesan?.chat && pindah) await admin().from('telegram_grup').update({ chat_id: pindah }).eq('chat_id', pesan.chat.id)
  if (!pesan?.chat || typeof pesan.text !== 'string') return OK()
  try { await tangani(pesan as Pesan, req.nextUrl.origin) } catch (e) {
    try { await kirimTelegram(pesan.chat.id, `⚠️ Terjadi kesalahan di server. Coba lagi sebentar lagi. (kode: ${esc(String((e as { code?: string })?.code || (e as Error)?.name || '-'))})`) } catch { /* abaikan */ }
    console.error('telegram webhook:', pesanGalat(e))
  }
  return OK()
}

// Pesan galat dari fungsi database yang memang ditulis untuk pengguna; selain itu dibuat generik.
const pesanDb = (m?: string) => (m && /^(ID |Tautan |Kode |Akun |Jenis )/.test(m) ? m : 'Gagal memproses permintaan. Coba lagi sebentar lagi.')

async function tangani(pesan: Pesan, asal: string) {
  const chat = pesan.chat.id, user = pesan.from?.username ? String(pesan.from.username) : null
  const balas = (t: string) => kirimPanjang(chat, t)
  // ID yang diketik begitu saja (setelah /daftarkan) dianggap pendaftaran
  const teks = pesan.text.trim()
  const p = gabungan(parsePerintah((teks.length <= 40 && /^[\w ]*\w[.-][\w.-]+$/.test(teks)) ? `/daftar ${teks}` : /^\d{1,2}\/\d{1,2}\/\d{4}$/.test(teks) ? `/rekap ${teks}` : teks))
  // Tombol Mini App menempel pada pesan (hanya berlaku di chat pribadi)
  const denganTombol = (t: string) => panggilTelegram('sendMessage', { chat_id: chat, text: t, parse_mode: 'HTML',
    reply_markup: { inline_keyboard: [[{ text: '📱 Buka Mini App', web_app: { url: `${asal}/tg` } }]] } })
  if (pesan.chat.type !== 'private') return tanganiGrup(pesan)
  if (!p) return void (await balas('Ketik /bantuan untuk melihat perintah yang tersedia.'))

  const db = admin()
  const { data } = await db.from('telegram_akun').select('profile_id,notif,profiles(user_id,nama,role)').eq('chat_id', chat).maybeSingle()
  const akun = data as AkunRow | null
  const prof: Profil | null | undefined = Array.isArray(akun?.profiles) ? akun?.profiles[0] : akun?.profiles

  if (p.cmd === 'start' || p.cmd === 'daftar' || p.cmd === 'bantuan' || p.cmd === 'help' || p.cmd === 'putus') {
    if (p.cmd === 'bantuan' || p.cmd === 'help') return void (await denganTombol(BANTUAN))
    if (p.cmd === 'putus') {
      if (!akun) return void (await balas('Telegram ini belum terhubung ke akun TaskPro.'))
      await db.from('telegram_akun').delete().eq('chat_id', chat)
      return void (await balas('Akun diputus. Anda tidak akan menerima notifikasi lagi. Ketik /daftar untuk menghubungkan kembali.'))
    }
    if (p.cmd === 'start') {
      if (!p.arg) return void (await denganTombol(akun ? `Halo <b>${esc(prof?.nama || '')}</b>! Akun Anda sudah terhubung. Ketik /bantuan untuk daftar perintah.` : SAMBUTAN))
      const { data: hasil, error } = await db.rpc('telegram_bot_start', { p_kode: p.arg, p_chat: chat, p_username: user })
      if (error) return void (await balas('❌ ' + esc(pesanDb(error.message))))
      const d = hasil as Profil
      return void (await balas(`✅ Terhubung sebagai <b>${esc(d.nama)}</b> (${esc(d.user_id)}).\nNotifikasi TaskPro akan dikirim ke sini. Ketik /bantuan untuk daftar perintah.`))
    }
    // daftar
    if (!p.arg) return void (await balas('Ketik ID TaskPro Anda. Contoh: <code>cabang.mdgt</code>'))
    const { data: kode, error } = await db.rpc('telegram_bot_daftar', { p_user_id: p.arg, p_chat: chat, p_username: user })
    if (error) return void (await balas('❌ ' + esc(pesanDb(error.message))))
    return void (await balas(pesanKode(String(kode), p.arg)))
  }

  if (!akun || !prof) return void (await balas('Telegram ini belum terhubung ke akun TaskPro. Ketik <code>/daftar ID_TASKPRO</code> untuk memulai.'))

  switch (p.cmd) {
    case 'alarm': return void (await balas(await perintahAlarm(chat, false, chat, p.arg)))
    case 'aplikasi': return void (await denganTombol('Tekan tombol di bawah untuk membuka TaskPro.'))
    case 'rekap_tanggal': {
      if (!p.arg) return void (await balas(TANYA_TANGGAL))
      return tangani({ ...pesan, text: `/rekap ${p.arg}` }, asal)
    }
    case 'akun': {
      const { data: cab } = await db.rpc('telegram_cabang_saya', { p_profile: akun.profile_id })
      const n = Array.isArray(cab) ? cab.length : 0
      return void (await balas(`👤 <b>${esc(prof.nama)}</b>\nID: ${esc(prof.user_id)}\nRole: ${esc(String(prof.role).toUpperCase())}\nCakupan: ${n} cabang`))
    }
    case 'rekap': {
      const t = parseTanggal(p.arg, hariIniWib())
      if ('galat' in t) return void (await balas('❌ ' + esc(t.galat)))
      const { data: rekap, error } = await db.rpc('telegram_rekap_frontliner', { p_profile: akun.profile_id, p_tgl: t.tgl })
      if (error) throw error
      return void (await balas(formatRekap(rekap, tautanExcel(asal, akun.profile_id, rekap.tanggal))))
    }
    case 'belum': {
      const { data: belum, error } = await db.rpc('telegram_belum', { p_profile: akun.profile_id })
      if (error) throw error
      return void (await balas(formatBelum(belum as Parameters<typeof formatBelum>[0], prof.user_id)))
    }
    case 'notification':
    case 'notif': {
      const notif = akun.notif || {}
      const [jenis, nilai] = p.arg.toLowerCase().split(/\s+/)
      if (!jenis) return void (await balas(formatNotif(prof.role, notif)))
      if (!['report', 'backtrack', 'audit'].includes(jenis) || !['on', 'off'].includes(nilai || '')) return void (await balas('Format: <code>/notif backtrack on</code> atau <code>/notification report off</code>'))
      if (jenis === 'audit' && prof.role !== 'mdm') return void (await balas('Notifikasi perubahan data hanya untuk MDM.'))
      const baru = { ...notif, [jenis]: nilai === 'on' }
      const { error } = await db.from('telegram_akun').update({ notif: baru }).eq('chat_id', chat)
      if (error) throw error
      return void (await balas(formatNotif(prof.role, baru)))
    }
    default:
      return void (await balas('Perintah tidak dikenal. Ketik /bantuan untuk daftar perintah.'))
  }
}
