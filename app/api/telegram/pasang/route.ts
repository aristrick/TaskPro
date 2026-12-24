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
  const daftar = (x: [string, string][]) => x.map(([command, description]) => ({ command, description }))
  const rekap: [string, string][] = [['rekap_hari_ini', '📊 Rekap hari ini'], ['rekap_kemarin', '🗓 Rekap kemarin'], ['rekap_tanggal', '📅 Rekap pilih tanggal'], ['belum_checkin', '🕘 Belum check-in']]
  const menu = await panggilTelegram('setMyCommands', { commands: daftar([['aplikasi', '📱 Buka Mini App'], ...rekap,
    ['report_on', '🔔 Ingatkan belum input: hidupkan'], ['report_off', '🔕 Ingatkan belum input: matikan'],
    ['backtrack_on', '⚠️ Notif Back Tracking: hidupkan'], ['backtrack_off', '⚠️ Notif Back Tracking: matikan'],
    ['audit_on', '🛡 Notif audit: hidupkan (MDM)'], ['audit_off', '🛡 Notif audit: matikan (MDM)'],
    ['alarm', '⏰ Atur jam pengingat'], ['daftarkan', '🔗 Daftarkan ID Telegram'], ['akun', '👤 Akun yang terhubung'], ['bantuan', '🆘 Bantuan'], ['putus', '❌ Putuskan akun']]) })
  const grup = await panggilTelegram('setMyCommands', { scope: { type: 'all_group_chats' }, commands: daftar([...rekap,
    ['alarm', '⏰ Atur jam pengingat (RMDM/MDM)'], ['daftargrup', '🔗 Daftarkan grup (RMDM/MDM)'], ['lepasgrup', '❌ Lepas grup'], ['bantuan', '🆘 Bantuan']]) })
  // Tombol Menu menampilkan daftar perintah; Mini App dibuka lewat /aplikasi
  const tombol = await panggilTelegram('setChatMenuButton', { menu_button: { type: 'commands' } })
  return NextResponse.json({ webhook: { url, ok: hook.ok, keterangan: hook.deskripsi }, perintah: { ok: menu.ok, keterangan: menu.deskripsi }, perintahGrup: { ok: grup.ok, keterangan: grup.deskripsi }, tombolMenu: { ok: tombol.ok, keterangan: tombol.deskripsi } })
})
