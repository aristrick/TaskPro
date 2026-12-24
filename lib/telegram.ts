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

// Perintah gabungan dari tombol Menu (/rekap_kemarin) diterjemahkan ke bentuk "perintah argumen".
const ALIAS: Record<string, [string, string]> = {
  rekap_hari_ini: ['rekap', ''], rekap_kemarin: ['rekap', 'kemarin'], belum_checkin: ['belum', ''],
  report_on: ['notif', 'report on'], report_off: ['notif', 'report off'], backtrack_on: ['notif', 'backtrack on'], backtrack_off: ['notif', 'backtrack off'],
  audit_on: ['notif', 'audit on'], audit_off: ['notif', 'audit off'], daftarkan: ['daftar', ''] }
export function gabungan(p: { cmd: string; arg: string } | null) {
  const a = p && ALIAS[p.cmd]
  return p && a ? { cmd: a[0], arg: a[1] || p.arg } : p
}
export const TANYA_TANGGAL = 'Ketik tanggalnya dengan format Tanggal/Bulan/Tahun, contoh: <code>18/12/2026</code>'

export const BANTUAN = `<b>Daftar perintah</b>
Tekan tombol Menu, atau ketuk salah satu perintah:

/rekap_hari_ini
/rekap_kemarin
/rekap_tanggal (atau /rekap 18/12/2026)
/belum_checkin

<b>Notifikasi</b>
/report_on, /report_off: pengingat belum input penjualan
/alarm: atur jam pengingat, contoh /alarm 19:30 21:00
/backtrack_on, /backtrack_off: temuan Back Tracking
/audit_on, /audit_off: khusus MDM

<b>Akun</b>
/daftarkan, /akun, /putus
/aplikasi: buka Mini App`

export const SAMBUTAN = `Halo! Saya Bot TaskPro.

Untuk menghubungkan akun Anda:

1. Ketik /daftarkan (atau klik Menu &gt; Daftarkan ID Telegram), lalu ketik ID TaskPro Anda.
2. Jika ID Anda terdaftar, saya akan memberikan kode 6 angka (jika tidak, akan ada keterangan ID tidak ditemukan).
3. Masukkan kode itu di TaskPro: <b>Aturan &amp; Sistem &gt; Telegram</b>.

Ketik /bantuan atau klik Menu &gt; Bantuan untuk daftar perintah.`

export const pesanKode = (kode: string, id: string) => `Kode Anda: <code>${esc(kode)}</code>\n\nBuka TaskPro, menu <b>Aturan &amp; Sistem &gt; Telegram</b>, lalu masukkan kode ini. Berlaku 10 menit, hanya untuk akun ${esc(id.toUpperCase())}. Jika bukan Anda yang meminta, abaikan pesan ini.`

export type Produk = { nama: string; ec: number; qty: number; value: number }
export type RekapFl = { user_id: string; nama: string; cabang: string; tz: string; call: number; oc: number; selesai: string | null; produk: Produk[] }
export const ZONA: Record<string, string> = { 'Asia/Jakarta': 'WIB', 'Asia/Makassar': 'WITA', 'Asia/Jayapura': 'WIT' }
const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu']
const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']
const tglPanjang = (s: string) => { const [y, m, d] = s.split('-').map(Number); return `${HARI[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]}, ${d} ${BULAN[m - 1]} ${y}` }

export function formatRekap(d: { tanggal: string; frontliner: RekapFl[] }, tautan = ''): string {
  const kepala = `📊 <b>Rekap TaskPro</b>\n${tglPanjang(d.tanggal)}`
  if (!d.frontliner.length) return `${kepala}\n\nBelum ada kunjungan.`
  const blok = d.frontliner.map(f => {
    const per = (judul: string, nilai: (p: Produk) => string) => f.produk.map(p => `${judul} ${esc(p.nama)}: ${nilai(p)}`).join('\n')
    return [`Cabang: ${esc(f.cabang)}\nKode Frontliner: ${esc(f.user_id)}\nNama Frontliner: ${esc(f.nama)}`, `Call: ${f.call}\nOC: ${f.oc}`,
      per('EC', p => String(p.ec)), per('QTY', p => String(p.qty)), per('Value', p => rupiah(p.value)),
      `<b>Total Value: ${rupiah(f.produk.reduce((a, p) => a + Number(p.value), 0))}</b>`,
      f.selesai ? `Selesai Input ${f.selesai} ${ZONA[f.tz] || ''}` : 'Belum input penjualan'].filter(Boolean).join('\n\n')
  })
  return [...blok.map(b => `${kepala}\n\n${b}`), ...(tautan ? [`<a href="${esc(tautan)}">Download file Excel</a>`] : [])].join('\f')
}

// Dikelompokkan per cabang. Kode cabang = awalan ID frontliner; label = akun atau cakupan grup yang meminta.
export function formatBelum(d: { total: number; belum: { user_id: string; nama: string; cabang: string }[] }, label = '', judul = 'BELUM CHECKIN'): string {
  if (!d.total) return 'Tidak ada frontliner di wewenang akun ini.'
  if (!d.belum.length) return `✅ Semua ${d.total} frontliner sudah check-in hari ini.`
  const per = new Map<string, string[]>()
  for (const x of d.belum) {
    const cabang = `${x.user_id.split('-')[0]}-${x.cabang}`.toUpperCase()
    per.set(cabang, [...(per.get(cabang) || []), `• ${esc(`${x.user_id}-${x.nama}`.toUpperCase())}`])
  }
  return [`<b>-${judul}${label ? ' ' + esc(label.toUpperCase()) : ''}-</b>`, ...[...per].map(([c, baris]) => `<b>${esc(c)}</b>\n\n${baris.join('\n')}`), `Total: ${d.belum.length} dari ${d.total} frontliner`].join('\n\n')
}

const ST = (v: boolean) => (v ? 'aktif' : 'nonaktif')
export function formatNotif(role: string, notif: Record<string, unknown>): string {
  return [`🔔 <b>Pengaturan notifikasi</b>`, `Belum input penjualan: <b>${ST(notif?.report === true)}</b>`, `Temuan Back Tracking: <b>${ST(notif?.backtrack !== false)}</b>`,
    ...(role === 'mdm' ? [`Perubahan data penting: <b>${ST(notif?.audit !== false)}</b>`] : [])].join('\n')
}

// Telegram membatasi 4096 karakter per pesan: potong di batas baris supaya tag HTML tidak terbelah.
export function potong(teks: string, maks = 3800): string[] {
  const hasil: string[] = []
  let isi = ''
  for (const baris of teks.split('\n')) {
    if (isi && isi.length + baris.length + 1 > maks) { hasil.push(isi); isi = baris } else isi = isi ? `${isi}\n${baris}` : baris
  }
  return isi ? [...hasil, isi] : hasil
}
export async function kirimPanjang(chatId: number, html: string): Promise<HasilKirim> {
  let h: HasilKirim = { ok: true }
  // \f memisahkan pesan (mis. satu frontliner satu pesan); bila Telegram minta pelan, tunggu lalu ulangi
  for (const bagian of html.split('\f').flatMap(x => potong(x))) {
    h = await kirimTelegram(chatId, bagian)
    for (let i = 1; !h.ok && h.tunda && i <= 3; i++) { await new Promise(r => setTimeout(r, i * 2000)); h = await kirimTelegram(chatId, bagian) }
    if (!h.ok) break
  }
  return h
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
