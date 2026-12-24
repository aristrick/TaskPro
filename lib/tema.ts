// Tema tampilan TaskPro. Hanya MDM yang bisa mengganti (halaman Aturan & Sistem); berlaku untuk semua pengguna dan halaman login.
// Warna tiap tema ada di app/globals.css (html[data-tema="..."]); di sini hanya data pilihan, teks sapaan, dan warna contoh untuk pratinjau.
export type TemaId = 'default' | 'batik' | 'natal' | 'pahlawan' | 'islami' | 'imlek' | 'nyepi'
export type Tema = { id: TemaId; label: string; ikon: string; deskripsi: string; lencana: string; sapaan: string; warna: [string, string, string]; themeColor: string }

export const KUNCI_TEMA = 'taskpro-tema'
export const EVENT_TEMA = 'taskpro-tema'

export const TEMA: Tema[] = [
  { id: 'default', label: 'Default', ikon: 'briefcase', deskripsi: 'Tampilan standar TaskPro: biru.', lencana: '', sapaan: '', warna: ['#143F8F', '#3478E5', '#F2F4F9'], themeColor: '#0E2F6E' },
  { id: 'batik', label: 'Batik', ikon: 'kawung', deskripsi: 'Coklat sogan dengan motif kawung.', lencana: 'Batik Sogan', sapaan: 'Salam Budaya Nusantara', warna: ['#4A2511', '#C68B2C', '#FBF4E9'], themeColor: '#2D160C' },
  { id: 'natal', label: 'Natal', ikon: 'pine', deskripsi: 'Hijau pinus dan merah dengan salju turun.', lencana: 'Selamat Natal', sapaan: 'Merry Christmas & Peace', warna: ['#14452F', '#C92A2A', '#F4F9F5'], themeColor: '#0B3322' },
  { id: 'pahlawan', label: 'Hari Pahlawan', ikon: 'flag', deskripsi: 'Merah putih dengan sinar semangat (10 November).', lencana: '10 November', sapaan: 'Merdeka! Semangat Pahlawan', warna: ['#7F1D1D', '#DC2626', '#FAF5F5'], themeColor: '#881313' },
  { id: 'islami', label: 'Islami', ikon: 'crescent', deskripsi: 'Hijau zamrud dan emas, motif geometris. Idul Fitri dan Maulid Nabi.', lencana: 'Idul Fitri & Maulid', sapaan: 'Assalamu’alaikum Warahmatullah', warna: ['#0B4635', '#C59B27', '#F6F8F2'], themeColor: '#063829' },
  { id: 'imlek', label: 'Imlek', ikon: 'lantern', deskripsi: 'Merah dan emas dengan lampion (Gong Xi Fa Cai).', lencana: 'Tahun Baru Imlek', sapaan: 'Gong Xi Fa Cai • 新年快乐', warna: ['#880D0D', '#D97706', '#FFF8F0'], themeColor: '#7D0909' },
  { id: 'nyepi', label: 'Nyepi', ikon: 'lotus', deskripsi: 'Ungu malam dan emas, langit berbintang (Tahun Baru Saka).', lencana: 'Hari Suci Nyepi', sapaan: 'Rahajeng Rahina Nyepi', warna: ['#1E1B38', '#D97706', '#F5F4FA'], themeColor: '#110F26' },
]

export const temaValid = (x: unknown): TemaId => (TEMA.find(t => t.id === x)?.id ?? 'default')
export const infoTema = (id: unknown): Tema => TEMA.find(t => t.id === id) ?? TEMA[0]

export function bacaLokal(): TemaId | null {
  try { const v = localStorage.getItem(KUNCI_TEMA); return v ? temaValid(v) : null } catch { return null }
}
export function simpanLokal(id: TemaId) { try { localStorage.setItem(KUNCI_TEMA, id) } catch { /* abaikan */ } }

// Tema memengaruhi seluruh halaman lewat atribut data-tema di <html> (warna ada di CSS), plus warna bilah status HP.
export function terapkanDom(id: TemaId) {
  const h = document.documentElement
  if (id === 'default') delete h.dataset.tema; else h.dataset.tema = id
  const meta = document.querySelector('meta[name="theme-color"]'); if (meta) meta.setAttribute('content', infoTema(id).themeColor)
}

// Tema aktif dari server. Boleh dibaca tanpa login (halaman login ikut bertema). null = gagal/belum ada (pakai salinan lokal).
export async function muatTemaServer(): Promise<TemaId | null> {
  const { supabase } = await import('./supabase')   // dimuat saat dipakai: modul ini (dan hiasannya) bisa diuji tanpa koneksi Supabase
  const { data, error } = await supabase.from('settings').select('value').eq('key', 'tema').maybeSingle()
  if (error || !data) return null
  return temaValid(data.value)
}

// Dipanggil setelah MDM menyimpan tema, agar halaman ini langsung berganti tanpa menunggu muat ulang.
export function umumkanTema(id: TemaId) { simpanLokal(id); window.dispatchEvent(new CustomEvent(EVENT_TEMA, { detail: id })) }
