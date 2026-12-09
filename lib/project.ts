// Logika murni untuk form Project (tanpa React/Supabase) supaya bisa diuji sendiri.
// Biaya per SDM: gaji, uang bensin, uang makan, sewa motor, insentif. Semua nominal dalam rupiah utuh.
// Cost ratio = total biaya SDM / omzet penjualan SDM itu di project ini. Biaya HANYA tampil untuk MDS, RMDM, dan MDM.

import type { Produk } from './types'

export const KOLOM_BIAYA = [
  ['gaji', 'Gaji'], ['uang_bensin', 'Uang bensin'], ['uang_makan', 'Uang makan'], ['sewa_motor', 'Sewa motor'], ['insentif', 'Insentif'],
] as const
export type KunciBiaya = typeof KOLOM_BIAYA[number][0]
export type Biaya = Record<KunciBiaya, string>          // string angka polos ('1500000'); string kosong = 0
export type SdmDipilih = { id: string; biaya: Biaya }
export type BiayaDb = Partial<Record<KunciBiaya, number | string | null>>

export const BATAS_DIGIT = 11                           // di bawah 1e12, sama dengan batas kolom di database
export const biayaKosong = (): Biaya => ({ gaji: '', uang_bensin: '', uang_makan: '', sewa_motor: '', insentif: '' })

// Ambil angkanya saja ("Rp 1.500.000" -> "1500000"). Nol di depan dibuang.
export const bersihkanAngka = (s: string): string => s.replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, BATAS_DIGIT)
// Tampilan dengan pemisah ribuan gaya Indonesia ("1500000" -> "1.500.000").
export const tampilAngka = (s: string): string => { const d = bersihkanAngka(s); return d ? Number(d).toLocaleString('id-ID') : '' }
export const angka = (s: string | number | null | undefined): number => (typeof s === 'number' ? s : Number(bersihkanAngka(String(s ?? ''))) || 0)

export const biayaDariDb = (r: BiayaDb | null | undefined): Biaya => {
  const b = biayaKosong()
  for (const [k] of KOLOM_BIAYA) { const v = Number(r?.[k]) || 0; b[k] = v > 0 ? String(Math.round(v)) : '' }
  return b
}
export const totalBiaya = (b: Biaya): number => KOLOM_BIAYA.reduce((a, [k]) => a + angka(b[k]), 0)
export const rupiah = (v: number): string => 'Rp ' + Math.round(v).toLocaleString('id-ID')

// Cost ratio sebagai pecahan (0,25 = 25%). Tanpa omzet tidak ada rasio yang berarti, jadi null (ditampilkan "-").
export const costRatio = (biaya: number, omzet: number): number | null => (omzet > 0 ? biaya / omzet : null)
export const persen = (r: number | null): string => (r == null ? '-' : (r * 100).toLocaleString('id-ID', { maximumFractionDigits: 1 }) + '%')
// Penilaian sederhana untuk warna lencana: sampai 20% sehat, sampai 35% perlu dipantau, di atasnya tinggi.
export const nilaiRatio = (r: number | null): 'kosong' | 'sehat' | 'pantau' | 'tinggi' => (r == null ? 'kosong' : r <= 0.2 ? 'sehat' : r <= 0.35 ? 'pantau' : 'tinggi')

export const ringkasBiaya = (daftar: SdmDipilih[], omzet: Record<string, number> | null) => {
  const biaya = daftar.reduce((a, s) => a + totalBiaya(s.biaya), 0)
  const om = omzet ? daftar.reduce((a, s) => a + (omzet[s.id] || 0), 0) : null
  return { biaya, omzet: om, ratio: om == null ? null : costRatio(biaya, om) }
}

// Bentuk kiriman ke project_simpan().
export const susunSdm = (daftar: SdmDipilih[]) => daftar.map(s => ({ id: s.id, ...Object.fromEntries(KOLOM_BIAYA.map(([k]) => [k, angka(s.biaya[k])])) }))

export type FormProject = { nama: string; sdm: SdmDipilih[]; produk: string[]; fokus: string[] }
// Pesan galat untuk form; null = boleh disimpan. Project baru wajib punya SDM dan produk (data diisi dulu, baru dibuat).
export function periksaProject(f: FormProject, baru: boolean): string | null {
  if (!f.nama.trim()) return 'Nama project wajib diisi.'
  if (baru && f.sdm.length === 0) return 'Tambahkan minimal satu SDM ke project ini.'
  if (baru && f.produk.length === 0) return 'Pilih minimal satu produk untuk project ini.'
  const asing = f.fokus.filter(x => !f.produk.includes(x))
  if (asing.length) return 'Produk fokus harus termasuk produk project.'
  return null
}

// SDM yang boleh ditambahkan: satu cabang, belum punya project (atau sudah anggota project ini), dan belum dipilih. SDM di project lain tidak muncul sama sekali.
export const sdmTersedia = <T extends { id: string; cabang_id: string; project_id: string | null }>(fls: T[], cabang: string, projectId: string | null, dipilih: SdmDipilih[]): T[] =>
  fls.filter(f => f.cabang_id === cabang && (!f.project_id || f.project_id === projectId) && !dipilih.some(s => s.id === f.id))

// Bandingkan dua bentuk form (untuk tahu ada yang berubah sebelum ditutup).
export const kunciForm = (f: FormProject): string => JSON.stringify({ n: f.nama.trim(), s: [...f.sdm].sort((a, b) => a.id.localeCompare(b.id)).map(s => [s.id, KOLOM_BIAYA.map(([k]) => angka(s.biaya[k]))]), p: [...f.produk].sort(), f: [...f.fokus].sort() })

// Pilih dan urutkan produk aktif dari hasil gabungan project_products -> products.
export function produkAktifDariGabungan(rows: { products?: Produk | Produk[] | null }[] | null | undefined): Produk[] {
  const out: Produk[] = []
  for (const r of rows || []) { const p = Array.isArray(r.products) ? r.products[0] : r.products; if (p && p.active !== false) out.push(p) }
  return out.sort((a, b) => a.product.localeCompare(b.product))
}
