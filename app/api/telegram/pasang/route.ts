import { NextRequest, NextResponse } from 'next/server'
import { fail, handler } from '../../../../lib/server'
import { panggilTelegram } from '../../../../lib/telegram'

export const dynamic = 'force-dynamic'

// Dijalankan sekali setelah deploy: mendaftarkan alamat webhook dan daftar perintah ke Telegram.
// Buka: https://SITUS-ANDA/api/telegram/pasang?kunci=<TELEGRAM_CRON_SECRET>
export const GET = handler(async (req: NextRequest) => {
  const k = process.env.TELEGRAM_CRON_SECRET, rahasia = process.env.TELEGRAM_WEBHOOK_SECRET
  if (!k || !rahasia) return fail('TELEGRAM_CRON_SECRET dan TELEGRAM_WEBHOOK_SECRET belum diisi di Environment Variables.', 500)
  if (req.nextUrl.searchParams.get('kunci') !== k) return fail('Tidak diizinkan', 401)
  const url = `${req.nextUrl.origin}/api/telegram/webhook`
  const hook = await panggilTelegram('setWebhook', { url, secret_token: rahasia, allowed_updates: ['message'], drop_pending_updates: true })
  const menu = await panggilTelegram('setMyCommands', { commands: [
    { command: 'daftar', description: 'Hubungkan akun TaskPro (contoh: /daftar 0300-TMTB01)' },
    { command: 'rekap', description: 'Rekap hari ini (atau /rekap kemarin)' },
    { command: 'belum', description: 'Frontliner yang belum check-in' },
    { command: 'akun', description: 'Akun yang terhubung' },
    { command: 'notif', description: 'Atur notifikasi' },
    { command: 'putus', description: 'Putuskan akun dari Telegram ini' },
    { command: 'bantuan', description: 'Daftar perintah' }] })
  const tombol = await panggilTelegram('setChatMenuButton', { menu_button: { type: 'web_app', text: 'Menu', web_app: { url: `${req.nextUrl.origin}/tg` } } })
  return NextResponse.json({ webhook: { url, ok: hook.ok, keterangan: hook.deskripsi }, perintah: { ok: menu.ok, keterangan: menu.deskripsi }, tombolMenu: { ok: tombol.ok, keterangan: tombol.deskripsi } })
})
