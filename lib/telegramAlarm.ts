// /alarm: jam pengingat belum input penjualan.
import { admin } from './server'
import { esc } from './telegram'

// "19:30 21.00" -> ['19:30','21:00']; null bila ada yang tidak sah.
export function bacaJam(teks: string): string[] | null {
  const bagian = teks.split(/[\s,]+/).filter(Boolean).map(x => /^([01]?\d|2[0-3])[:.]([0-5]\d)$/.exec(x))
  if (!bagian.length || bagian.length > 6 || bagian.some(x => !x)) return null
  return [...new Set(bagian.map(x => `${x![1].padStart(2, '0')}:${x![2]}`))].sort()
}
const tulis = (jam: string[]) => jam.map(j => j.slice(0, 5)).join(', ')

export async function perintahAlarm(chat: number, grup: boolean, pengirim: number, arg: string): Promise<string> {
  const db = admin()
  const { data: akun } = await db.from('telegram_akun').select('profile_id').eq('chat_id', pengirim).maybeSingle()
  if (!arg) {
    const { data, error } = await db.from(grup ? 'telegram_grup' : 'telegram_akun').select('*').eq('chat_id', chat).maybeSingle()
    if (error) throw error
    if (!data) return grup ? 'Grup ini belum terdaftar.' : 'Akun belum terhubung. Ketik /daftarkan.'
    const aktif = grup || (data.notif as Record<string, boolean>)?.report === true
    return `⏰ <b>Alarm belum input</b>: ${aktif ? 'aktif' : 'mati'}\nJam: ${tulis(data.jam_report)}\n\nUbah dengan: <code>/alarm 19:30 21:00</code> (maksimal 6 jam)`
  }
  if (!akun) return 'Hubungkan dulu akun Anda lewat chat pribadi dengan bot.'
  const jam = arg === 'reset' ? ['20:00', '22:00', '23:00'] : bacaJam(arg)
  if (!jam) return 'Format jam tidak dikenali. Contoh: <code>/alarm 19:30 21:00</code>'
  const { error } = await db.rpc('telegram_alarm_set', { p_profile: akun.profile_id, p_chat: chat, p_jam: jam })
  if (error) { if (error.code !== 'P0001') throw error; return '❌ ' + esc(error.message) }
  return `⏰ Alarm diatur: ${tulis(jam)} (waktu cabang).`
}
