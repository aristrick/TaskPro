import { supabase } from './supabase'
import type { Produk } from './types'
import { produkAktifDariGabungan } from './project'

// Produk yang boleh dijual/dibawa frontliner: hanya produk project-nya (daftar dipilih MDS dari katalog MDM/RMDM).
// Frontliner tanpa project memakai semua produk aktif (masa peralihan, sama seperti sebelum ada daftar per project).
// Jika migrasi 26 belum dijalankan, pembacaan project_products gagal dan yang dipakai juga semua produk aktif, sehingga aplikasi tidak berhenti.
export async function produkProject(projectId: string | null | undefined): Promise<Produk[]> {
  const semua = async (): Promise<Produk[]> => {
    const { data, error } = await supabase.from('products').select('*').eq('active', true).order('product')
    return error ? [] : (data || []) as Produk[]
  }
  if (!projectId) return semua()
  // Urutan produk = urutan didaftarkan di project (migrasi 28). Bila kolom urutan belum ada, baca tanpa urutan (abjad).
  type Baris = { urutan?: number | null; products?: Produk | Produk[] | null }[]
  const a = await supabase.from('project_products').select('urutan, products(*)').eq('project_id', projectId).order('urutan', { ascending: true })
  if (!a.error) return produkAktifDariGabungan(a.data as unknown as Baris)
  const b = await supabase.from('project_products').select('products(*)').eq('project_id', projectId)
  if (b.error) return semua()
  return produkAktifDariGabungan(b.data as unknown as Baris)
}
