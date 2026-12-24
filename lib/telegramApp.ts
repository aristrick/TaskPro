// Memeriksa initData Mini App: tanda tangan HMAC dari Telegram membuktikan siapa pemakainya.
import { createHmac, timingSafeEqual } from 'node:crypto'

export function chatDariInitData(initData: string, token: string, kini = Date.now()): number | null {
  const q = new URLSearchParams(initData), hash = q.get('hash') || ''
  q.delete('hash')
  const data = [...q].map(([k, v]) => `${k}=${v}`).sort().join('\n')
  const sah = createHmac('sha256', createHmac('sha256', 'WebAppData').update(token).digest()).update(data).digest()
  const kirim = Buffer.from(hash, 'hex')
  if (kirim.length !== sah.length || !timingSafeEqual(kirim, sah)) return null
  if (kini / 1000 - Number(q.get('auth_date')) > 86400) return null   // lebih dari 1 hari: buka ulang
  try { return Number(JSON.parse(q.get('user') || '').id) || null } catch { return null }
}
