// Perintah bot di grup. Data mengikuti cakupan grup, bukan wewenang pengirim.
import { perintahAlarm } from './telegramAlarm'
import { admin } from './server'
import { esc, gabungan, formatBelum, formatRekap, kirimPanjang, parsePerintah, parseTanggal, rupiah, tglIndoPendek } from './telegram'

type RekapCabang = { kode: string; nama: string; kunjungan: number; efektif: number; frontliner: number; nilai: number }

export async function tanganiGrup(pesan: { chat: { id: number; title?: string }; from?: { id?: number }; text: string }) {
  const p = gabungan(parsePerintah(pesan.text))
  if (p?.cmd === 'rekap_tanggal') { if (!p.arg) return void (await kirimPanjang(pesan.chat.id, 'Ketik: <code>/rekap 18/12/2026</code> (Tanggal/Bulan/Tahun)')); p.cmd = 'rekap' }
  if (!p || !['alarm', 'daftargrup', 'lepasgrup', 'rekap', 'belum', 'bantuan'].includes(p.cmd)) return
  const db = admin(), chat = pesan.chat.id
  const balas = (t: string) => kirimPanjang(chat, t)
  if (p.cmd === 'bantuan') return void (await balas('<b>Perintah grup</b>\n/daftargrup 0300 (kode cabang) atau /daftargrup region\n/rekap, /rekap kemarin, /rekap 18/12/2026\n/belum checkin\n/alarm 19:30 21:00 (jam pengingat)\n/lepasgrup\n\nDaftar dan lepas grup hanya oleh RMDM atau MDM.'))

  if (p.cmd === 'alarm') return void (await balas(await perintahAlarm(chat, true, pesan.from?.id ?? 0, p.arg)))
  if (p.cmd === 'daftargrup' || p.cmd === 'lepasgrup') {
    const { data: akun, error: e1 } = await db.from('telegram_akun').select('profile_id').eq('chat_id', pesan.from?.id ?? 0).maybeSingle()
    if (e1) throw e1
    if (!akun) return void (await balas('Hubungkan dulu akun Anda lewat chat pribadi dengan bot.'))
    const { data, error } = p.cmd === 'daftargrup'
      ? await db.rpc('telegram_grup_daftar', { p_profile: akun.profile_id, p_chat: chat, p_judul: pesan.chat.title || null, p_arg: p.arg })
      : await db.rpc('telegram_grup_lepas', { p_profile: akun.profile_id, p_chat: chat })
    if (error) { if (error.code !== 'P0001') throw error; return void (await balas('❌ ' + esc(error.message))) }
    return void (await balas(p.cmd === 'daftargrup' ? `✅ Grup terdaftar untuk ${esc(String(data))}.` : 'Grup dilepas.'))
  }

  const { data: grup, error: e2 } = await db.from('telegram_grup').select('id,cabang_id,cabang(kode,nama),profiles(user_id)').eq('chat_id', chat).maybeSingle()
  if (e2) throw e2
  if (!grup) return void (await balas('Grup ini belum terdaftar. RMDM atau MDM dapat mengetik /daftargrup.'))
  if (p.cmd === 'belum') {
    const { data, error } = await db.rpc('telegram_belum', { p_profile: grup.id })
    if (error) throw error
    const satu = <T,>(x: unknown) => (Array.isArray(x) ? x[0] : x) as T | undefined
    const c = satu<{ kode: string; nama: string }>(grup.cabang)
    return void (await balas(formatBelum(data, c ? `${c.kode}-${c.nama}` : satu<{ user_id: string }>(grup.profiles)?.user_id)))
  }
  const t = parseTanggal(p.arg, new Date(Date.now() + 7 * 36e5).toISOString().slice(0, 10))
  if ('galat' in t) return void (await balas('❌ ' + esc(t.galat)))
  // Grup cabang: rincian per frontliner. Grup region: ringkasan per cabang.
  const { data, error } = await db.rpc(grup.cabang_id ? 'telegram_rekap_frontliner' : 'telegram_rekap', { p_profile: grup.id, p_tgl: t.tgl })
  if (error) throw error
  if (grup.cabang_id) return void (await balas(formatRekap(data)))
  const cab = data.cabang as RekapCabang[]
  await balas([`📊 <b>Rekap Region ${tglIndoPendek(data.tanggal)}</b>`,
    ...cab.map(c => `<b>${esc(c.kode)} ${esc(c.nama)}</b>\nCall ${c.kunjungan}, efektif ${c.efektif}, frontliner ${c.frontliner}\nValue ${rupiah(c.nilai)}`),
    `<b>Total Value: ${rupiah(cab.reduce((a, c) => a + Number(c.nilai), 0))}</b>`].join('\n\n'))
}
