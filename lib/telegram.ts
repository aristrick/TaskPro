// Bot Telegram TaskPro: pengurai perintah, pemformat pesan, dan pengirim. Fungsi murni dipisah supaya bisa diuji tanpa jaringan.

export const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

// "/rekap@TaskProBot kemarin" -> { cmd: 'rekap', arg: 'kemarin' }. Bukan perintah -> null.
export function parsePerintah(teks: string): { cmd: string; arg: string } | null {
  const m = /^\/([a-zA-Z_]+)(?:@\w+)?(?:\s+([\s\S]*))?$/.exec(teks.trim())
  return m ? { cmd: m[1].toLowerCase(), arg: (m[2] || '').trim() } : null
}

export const rupiah = (n: number) => 'Rp ' + String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.')
const BLN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']
export const tglIndoPendek = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return `${d} ${BLN[m - 1]} ${y}` }

const nyata = (y: number, m: number, d: number) => { const t = new Date(Date.UTC(y, m - 1, d)); return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d }
const iso = (y: number, m: number, d: number) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`

// Argumen tanggal /rekap: kosong/"hari ini" -> null (hari ini menurut zona waktu tiap cabang), "kemarin", YYYY-MM-DD, DD-MM-YYYY, DD/MM/YYYY.
// Mengembalikan { tgl } atau { galat }. hariIni = tanggal WIB (YYYY-MM-DD), dipakai untuk "kemarin".
export function parseTanggal(arg: string, hariIni: string): { tgl: string | null } | { galat: string } {
  const a = arg.trim().toLowerCase()
  if (!a || a === 'hari ini' || a === 'hariini') return { tgl: null }
  if (a === 'kemarin') { const [y, m, d] = hariIni.split('-').map(Number); const t = new Date(Date.UTC(y, m - 1, d - 1)); return { tgl: iso(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate()) } }
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(a), y: number, mo: number, d: number
  if (m) { y = +m[1]; mo = +m[2]; d = +m[3] } else if ((m = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/.exec(a))) { d = +m[1]; mo = +m[2]; y = +m[3] } else return { galat: 'Format tanggal tidak dikenal. Contoh: /rekap kemarin, /rekap 2026-12-14, atau /rekap 14-12-2026.' }
  if (!nyata(y, mo, d)) return { galat: 'Tanggal itu tidak ada di kalender.' }
  if (iso(y, mo, d) > hariIni) return { galat: 'Tanggal belum terjadi.' }
  return { tgl: iso(y, mo, d) }
}

export const BANTUAN = `<b>Bot TaskPro</b>
Notifikasi dan informasi TaskPro langsung di Telegram.

<b>Mulai</b>
/daftar <i>ID</i>: hubungkan akun (contoh: <code>/daftar 0300-TMTB01</code>)
/putus: putuskan akun dari Telegram ini

<b>Informasi</b>
/rekap: rekap hari ini per cabang (kunjungan, effective call, omzet)
/rekap kemarin atau /rekap 14-12-2026: rekap tanggal tertentu
/belum: frontliner yang belum check-in hari ini
/akun: akun yang terhubung

<b>Notifikasi</b>
/notif: lihat pengaturan
/notif backtrack off: matikan notifikasi temuan Back Tracking (on untuk menyalakan)
/notif audit off: matikan notifikasi perubahan data (khusus MDM)`

export const SAMBUTAN = `Halo! Saya bot TaskPro.

Untuk menghubungkan akun Anda:
1. Ketik <code>/daftar ID_TASKPRO</code> (contoh: <code>/daftar 0300-TMTB01</code>).
2. Saya beri kode 6 angka. Masukkan kode itu di TaskPro: <b>Aturan &amp; Sistem &gt; Telegram</b>.

Atau buka TaskPro, menu <b>Aturan &amp; Sistem &gt; Telegram</b>, lalu tekan <b>Hubungkan Telegram</b>.

Ketik /bantuan untuk daftar perintah.`

export type RekapCabang = { kode: string; nama: string; kunjungan: number; efektif: number; frontliner: number; nilai: number }
export function formatRekap(d: { tanggal: string; cabang: RekapCabang[] }): string {
  const cab = [...(d.cabang || [])]
  if (!cab.length) return `📊 <b>Rekap ${tglIndoPendek(d.tanggal)}</b>\nTidak ada cabang di wewenang akun ini.`
  const tot = cab.reduce((a, c) => ({ k: a.k + Number(c.kunjungan), e: a.e + Number(c.efektif), n: a.n + Number(c.nilai) }), { k: 0, e: 0, n: 0 })
  const urut = cab.sort((a, b) => Number(b.nilai) - Number(a.nilai) || a.kode.localeCompare(b.kode))
  const tampil = urut.slice(0, 20)
  const baris = tampil.map(c => `<b>${esc(c.kode)} · ${esc(c.nama)}</b>\nKunjungan ${c.kunjungan} · Efektif ${c.efektif} · Frontliner ${c.frontliner}\nOmzet ${rupiah(c.nilai)}`)
  return [`📊 <b>Rekap ${tglIndoPendek(d.tanggal)}</b>`, ...baris,
    ...(urut.length > tampil.length ? [`<i>+${urut.length - tampil.length} cabang lain dengan omzet lebih kecil</i>`] : []),
    cab.length > 1 ? `<b>Total</b>: kunjungan ${tot.k} · efektif ${tot.e} · omzet ${rupiah(tot.n)}` : ''].filter(Boolean).join('\n\n')
}

export function formatBelum(d: { total: number; belum: { user_id: string; nama: string; cabang: string }[] }): string {
  const b = d.belum || []
  if (!d.total) return '🕘 <b>Belum check-in</b>\nTidak ada frontliner di wewenang akun ini.'
  if (!b.length) return `✅ Semua ${d.total} frontliner sudah check-in hari ini.`
  const tampil = b.slice(0, 40).map(x => `${esc(x.user_id)} · ${esc(x.nama)}`)
  return [`🕘 <b>Belum check-in hari ini</b>: ${b.length} dari ${d.total} frontliner`, tampil.join('\n'), b.length > 40 ? `<i>+${b.length - 40} lainnya</i>` : ''].filter(Boolean).join('\n\n')
}

const ST = (v: unknown) => (v === false ? 'nonaktif' : 'aktif')
export function formatNotif(role: string, notif: Record<string, unknown>): string {
  return [`🔔 <b>Pengaturan notifikasi</b>`, `Temuan Back Tracking: <b>${ST(notif?.backtrack)}</b>`,
    ...(role === 'mdm' ? [`Perubahan data penting: <b>${ST(notif?.audit)}</b>`] : []),
    '', 'Ubah: <code>/notif backtrack off</code>' + (role === 'mdm' ? ' atau <code>/notif audit on</code>' : '')].join('\n')
}

// Teks antrean: baris pertama dicetak tebal, sisanya apa adanya. Semua di-escape agar nama outlet berisi < > & tidak merusak pesan.
export function formatNotifikasi(teks: string): string {
  const [judul, ...sisa] = teks.split('\n')
  return [`<b>${esc(judul)}</b>`, ...sisa.map(esc)].join('\n')
}

export type HasilKirim = { ok: true } | { ok: false; blokir: boolean; tunda: boolean; pesan: string }
function token() {
  const t = process.env.TELEGRAM_BOT_TOKEN
  if (!t) throw new Error('TELEGRAM_BOT_TOKEN belum diisi di Environment Variables.')
  return t
}
export async function panggilTelegram(metode: string, body: Record<string, unknown>) {
  const r = await fetch(`https://api.telegram.org/bot${token()}/${metode}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const j = (await r.json().catch(() => ({}))) as { ok?: boolean; description?: string }
  return { status: r.status, ok: r.ok && j.ok !== false, deskripsi: String(j.description || '') }
}
export async function kirimTelegram(chatId: number, html: string): Promise<HasilKirim> {
  const r = await panggilTelegram('sendMessage', { chat_id: chatId, text: html.slice(0, 4000), parse_mode: 'HTML', disable_web_page_preview: true })
  if (r.ok) return { ok: true }
  return { ok: false, blokir: r.status === 403, tunda: r.status === 429 || r.status >= 500, pesan: r.deskripsi || `HTTP ${r.status}` }
}

// Kirim ke penerima yang belum menerima. "tunda" = masih ada yang gagal sementara.
export async function kirimKePenerima(chats: number[], sudah: number[], kirim: (chat: number) => Promise<HasilKirim>) {
  const terima = new Set(sudah), blokir: number[] = []
  let baru = 0, tunda = 0
  for (const c of chats) {
    if (terima.has(c)) continue
    const h = await kirim(c)
    if (h.ok) { terima.add(c); baru++ } else if (h.blokir) blokir.push(c); else if (h.tunda) tunda++
  }
  return { terima: [...terima], blokir, baru, tunda }
}
