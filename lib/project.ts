// Logika murni untuk form Project (tanpa React/Supabase) supaya bisa diuji sendiri.
// Biaya dihitung PER PROJECT (migrasi 27), bukan per SDM:
//   gaji, sewa motor          : per SDM per bulan          -> x jumlah SDM
//   uang bensin, uang makan   : per SDM per hari kerja     -> x jumlah SDM x hari kerja
//   insentif                  : total untuk seluruh project
// Cost ratio per SDM = (total biaya project / jumlah SDM) / omzet SDM itu. Biaya HANYA tampil untuk MDS, RMDM, dan MDM.

import type { Produk } from './types'

export const KOLOM_BIAYA = [
  ['gaji', 'Gaji', 'per SDM / bulan'],
  ['uang_bensin', 'Uang bensin', 'per SDM / hari'],
  ['uang_makan', 'Uang makan', 'per SDM / hari'],
  ['sewa_motor', 'Sewa motor', 'per SDM / bulan'],
  ['insentif', 'Insentif', 'total project'],
] as const
export type KunciBiaya = typeof KOLOM_BIAYA[number][0]
export type Biaya = Record<KunciBiaya, string>          // string angka polos ('1500000'); string kosong = 0
export type BiayaDb = Partial<Record<KunciBiaya, number | string | null>> & { periode?: string | null; hari_kerja?: number | string | null }

export const BATAS_DIGIT = 11                           // di bawah 1e12, sama dengan batas kolom di database
export const biayaKosong = (): Biaya => ({ gaji: '', uang_bensin: '', uang_makan: '', sewa_motor: '', insentif: '' })

// Ambil angkanya saja ("Rp 1.500.000" -> "1500000"). Nol di depan dibuang.
export const bersihkanAngka = (s: string): string => s.replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, BATAS_DIGIT)
// Tampilan dengan pemisah ribuan gaya Indonesia ("1500000" -> "1.500.000").
export const tampilAngka = (s: string): string => { const d = bersihkanAngka(s); return d ? Number(d).toLocaleString('id-ID') : '' }
export const angka = (s: string | number | null | undefined): number => (typeof s === 'number' ? s : Number(bersihkanAngka(String(s ?? ''))) || 0)
export const rupiah = (v: number): string => 'Rp ' + Math.round(v).toLocaleString('id-ID')

// ===== Periode dan hari kerja =====
export type HariPerMinggu = 5 | 6
const pad = (n: number) => String(n).padStart(2, '0')
export const periodeIni = (now: Date = new Date()): string => `${now.getFullYear()}-${pad(now.getMonth() + 1)}`
export const periodeValid = (p: string): boolean => /^\d{4}-(0[1-9]|1[0-2])$/.test(p)
// "2026-12" -> "Desember 2026"
export const namaPeriode = (p: string): string => periodeValid(p) ? new Date(+p.slice(0, 4), +p.slice(5, 7) - 1, 1).toLocaleDateString('id-ID', { month: 'long', year: 'numeric' }) : ''
// Jumlah hari kerja dalam bulan menurut kalender: Senin-Sabtu (6 hari) atau Senin-Jumat (5 hari). Libur nasional tidak dikurangi; ubah manual.
export function hariKerjaOtomatis(periode: string, perMinggu: HariPerMinggu = 6): number {
  if (!periodeValid(periode)) return 0
  const th = +periode.slice(0, 4), bl = +periode.slice(5, 7), jml = new Date(th, bl, 0).getDate()
  let n = 0
  for (let d = 1; d <= jml; d++) { const h = new Date(th, bl - 1, d).getDay(); if (h !== 0 && (perMinggu === 6 || h !== 6)) n++ }
  return n
}

export const biayaDariDb = (r: BiayaDb | null | undefined): Biaya => {
  const b = biayaKosong()
  for (const [k] of KOLOM_BIAYA) { const v = Number(r?.[k]) || 0; b[k] = v > 0 ? String(Math.round(v)) : '' }
  return b
}

// ===== Perhitungan biaya project =====
export type Rincian = { kunci: KunciBiaya; label: string; rumus: string; jumlah: number }
export function hitungBiaya(b: Biaya, sdm: number, hari: number): { baris: Rincian[]; total: number; perSdm: number } {
  const g = angka(b.gaji), bs = angka(b.uang_bensin), mk = angka(b.uang_makan), sw = angka(b.sewa_motor), ins = angka(b.insentif)
  const baris: Rincian[] = [
    { kunci: 'gaji', label: 'Gaji', rumus: `${sdm} SDM × ${rupiah(g)}`, jumlah: sdm * g },
    { kunci: 'uang_bensin', label: 'Uang bensin', rumus: `${sdm} SDM × ${hari} hari × ${rupiah(bs)}`, jumlah: sdm * hari * bs },
    { kunci: 'uang_makan', label: 'Uang makan', rumus: `${sdm} SDM × ${hari} hari × ${rupiah(mk)}`, jumlah: sdm * hari * mk },
    { kunci: 'sewa_motor', label: 'Sewa motor', rumus: `${sdm} SDM × ${rupiah(sw)}`, jumlah: sdm * sw },
    { kunci: 'insentif', label: 'Insentif', rumus: 'total project', jumlah: ins },
  ]
  const total = baris.reduce((a, x) => a + x.jumlah, 0)
  return { baris, total, perSdm: sdm > 0 ? total / sdm : 0 }
}
// Total biaya project dari baris project_biaya_bulanan dan jumlah SDM (untuk daftar project).
export const totalBiayaProject = (r: BiayaDb | null | undefined, sdm: number): number => r ? hitungBiaya(biayaDariDb(r), sdm, Number(r.hari_kerja) || 0).total : 0

// Cost ratio sebagai pecahan (0,25 = 25%). Tanpa omzet tidak ada rasio yang berarti, jadi null (ditampilkan "-").
export const costRatio = (biaya: number, omzet: number): number | null => (omzet > 0 ? biaya / omzet : null)
export const persen = (r: number | null): string => (r == null ? '-' : (r * 100).toLocaleString('id-ID', { maximumFractionDigits: 1 }) + '%')
// Penilaian sederhana untuk warna lencana: sampai 20% sehat, sampai 35% perlu dipantau, di atasnya tinggi.
export const nilaiRatio = (r: number | null): 'kosong' | 'sehat' | 'pantau' | 'tinggi' => (r == null ? 'kosong' : r <= 0.2 ? 'sehat' : r <= 0.35 ? 'pantau' : 'tinggi')

// ===== Form =====
export type FormProject = {
  nama: string
  sdm: string[]               // id frontliner yang menjadi anggota
  produk: string[]; fokus: string[]
  periode: string             // 'YYYY-MM'
  hari: string                // hari kerja manual; '' = otomatis dari kalender
  biaya: Biaya
}
export const hariEfektif = (f: Pick<FormProject, 'periode' | 'hari'>, perMinggu: HariPerMinggu): number =>
  f.hari.trim() !== '' ? Math.min(31, Math.max(0, Math.round(Number(f.hari) || 0))) : hariKerjaOtomatis(f.periode, perMinggu)

// Rangkuman untuk popup: total project, omzet semua SDM, dan cost ratio project.
export const ringkasBiaya = (f: FormProject, perMinggu: HariPerMinggu, omzet: Record<string, number> | null) => {
  const h = hitungBiaya(f.biaya, f.sdm.length, hariEfektif(f, perMinggu))
  const om = omzet ? f.sdm.reduce((a, id) => a + (omzet[id] || 0), 0) : null
  return { ...h, omzet: om, ratio: om == null || h.total <= 0 ? null : costRatio(h.total, om) }   // biaya belum diisi: rasio tidak bermakna
}

// Bentuk kiriman ke project_simpan() (migrasi 27).
export const susunBiaya = (f: FormProject, perMinggu: HariPerMinggu) => ({
  periode: f.periode, hari_kerja: hariEfektif(f, perMinggu),
  ...Object.fromEntries(KOLOM_BIAYA.map(([k]) => [k, angka(f.biaya[k])])),
}) as { periode: string; hari_kerja: number } & Record<KunciBiaya, number>

// Pesan galat untuk form; null = boleh disimpan. Project baru wajib punya SDM dan produk (data diisi dulu, baru dibuat).
export function periksaProject(f: FormProject, baru: boolean, perMinggu: HariPerMinggu = 6): string | null {
  if (!f.nama.trim()) return 'Nama project wajib diisi.'
  if (baru && f.sdm.length === 0) return 'Tambahkan minimal satu SDM ke project ini.'
  if (baru && f.produk.length === 0) return 'Pilih minimal satu produk untuk project ini.'
  if (!periodeValid(f.periode)) return 'Pilih bulan periode biaya.'
  if (f.hari.trim() !== '' && (!/^\d{1,2}$/.test(f.hari.trim()) || Number(f.hari) > 31)) return 'Hari kerja harus angka antara 0 dan 31.'
  if (hariEfektif(f, perMinggu) > 31) return 'Hari kerja harus angka antara 0 dan 31.'
  const asing = f.fokus.filter(x => !f.produk.includes(x))
  if (asing.length) return 'Produk fokus harus termasuk produk project.'
  return null
}

// SDM yang boleh ditambahkan: satu cabang, belum punya project (atau sudah anggota project ini), dan belum dipilih. SDM di project lain tidak muncul sama sekali.
export const sdmTersedia = <T extends { id: string; cabang_id: string; project_id: string | null }>(fls: T[], cabang: string, projectId: string | null, dipilih: string[]): T[] =>
  fls.filter(f => f.cabang_id === cabang && (!f.project_id || f.project_id === projectId) && !dipilih.includes(f.id))

// Pencarian SDM: nama atau ID, tanpa peduli huruf besar/kecil.
export const cariSdm = <T extends { nama: string; user_id: string }>(daftar: T[], kata: string): T[] => {
  const k = kata.trim().toLowerCase()
  return k ? daftar.filter(f => `${f.nama} ${f.user_id}`.toLowerCase().includes(k)) : daftar
}

// Bandingkan dua bentuk form (untuk tahu ada yang berubah sebelum ditutup).
export const kunciForm = (f: FormProject, perMinggu: HariPerMinggu = 6): string => JSON.stringify({ n: f.nama.trim(), s: [...f.sdm].sort(), p: f.produk, f: [...f.fokus].sort(), t: f.periode, h: hariEfektif(f, perMinggu), b: KOLOM_BIAYA.map(([k]) => angka(f.biaya[k])) })

// Pilih dan urutkan produk aktif dari hasil gabungan project_products -> products.
// Urutan mengikuti urutan produk didaftarkan di project (kolom urutan, migrasi 28). Tanpa urutan (migrasi belum jalan) memakai abjad.
export function produkAktifDariGabungan(rows: { urutan?: number | null; products?: Produk | Produk[] | null }[] | null | undefined): Produk[] {
  const out: { p: Produk; u: number }[] = []
  for (const r of rows || []) { const p = Array.isArray(r.products) ? r.products[0] : r.products; if (p && p.active !== false) out.push({ p, u: r.urutan ?? Number.MAX_SAFE_INTEGER }) }
  return out.sort((a, b) => (a.u === b.u ? 0 : a.u < b.u ? -1 : 1) || a.p.product.localeCompare(b.p.product)).map(x => x.p)
}
