// Tema tampilan TaskPro. Hanya MDM yang bisa mengganti (halaman Aturan & Sistem); berlaku untuk semua pengguna dan halaman login.
// Warna tiap tema ada di app/globals.css (html[data-tema="..."]); di sini hanya data pilihan, teks sapaan, dan warna contoh untuk pratinjau.
export type TemaId = 'default' | 'batik' | 'natal' | 'pahlawan' | 'islami' | 'imlek' | 'nyepi'
export type Tema = { id: TemaId; label: string; ikon: string; deskripsi: string; lencana: string; sapaan: string; caption: string; warna: [string, string, string]; themeColor: string }

export const KUNCI_TEMA = 'taskpro-tema'
export const EVENT_TEMA = 'taskpro-tema'

export const TEMA: Tema[] = [
  { id: 'default', label: 'Default', ikon: '💼', deskripsi: 'Tampilan standar TaskPro: biru tua dan teal.', lencana: '', sapaan: '', caption: 'Tema: Default TaskPro', warna: ['#12274D', '#34BCB5', '#F2F4F9'], themeColor: '#0B1F4B' },
  { id: 'batik', label: 'Batik', ikon: '🤎', deskripsi: 'Coklat sogan dengan motif kawung.', lencana: 'Batik Sogan', sapaan: 'Salam Budaya Nusantara', caption: 'Tema: Warisan Batik Nusantara', warna: ['#4A2511', '#C68B2C', '#FBF4E9'], themeColor: '#2D160C' },
  { id: 'natal', label: 'Natal', ikon: '🎄', deskripsi: 'Hijau pinus dan merah dengan salju turun.', lencana: 'Selamat Natal', sapaan: 'Merry Christmas & Peace', caption: 'Tema: Selamat Hari Raya Natal', warna: ['#14452F', '#C92A2A', '#F4F9F5'], themeColor: '#0B3322' },
  { id: 'pahlawan', label: 'Hari Pahlawan', ikon: '🇮🇩', deskripsi: 'Merah putih dengan sinar semangat (10 November).', lencana: '10 November', sapaan: 'Merdeka! Semangat Pahlawan', caption: 'Tema: Hari Pahlawan Nasional', warna: ['#7F1D1D', '#DC2626', '#FAF5F5'], themeColor: '#881313' },
  { id: 'islami', label: 'Islami', ikon: '🕌', deskripsi: 'Hijau zamrud dan emas, motif geometris. Idul Fitri dan Maulid Nabi.', lencana: 'Idul Fitri & Maulid', sapaan: 'Assalamu’alaikum Warahmatullah', caption: 'Tema: Nuansa Islami', warna: ['#0B4635', '#C59B27', '#F6F8F2'], themeColor: '#063829' },
  { id: 'imlek', label: 'Imlek', ikon: '🏮', deskripsi: 'Merah dan emas dengan lampion (Gong Xi Fa Cai).', lencana: 'Tahun Baru Imlek', sapaan: 'Gong Xi Fa Cai • 新年快乐', caption: 'Tema: Tahun Baru Imlek', warna: ['#880D0D', '#D97706', '#FFF8F0'], themeColor: '#7D0909' },
  { id: 'nyepi', label: 'Nyepi', ikon: '🪷', deskripsi: 'Ungu malam dan emas, langit berbintang (Tahun Baru Saka).', lencana: 'Hari Suci Nyepi', sapaan: 'Rahajeng Rahina Nyepi', caption: 'Tema: Hari Suci Nyepi', warna: ['#1E1B38', '#D97706', '#F5F4FA'], themeColor: '#110F26' },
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
