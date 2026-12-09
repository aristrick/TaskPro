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
  const { data, error } = await supabase.from('project_products').select('products(*)').eq('project_id', projectId)
  if (error) return semua()
  return produkAktifDariGabungan(data as { products?: Produk | Produk[] | null }[])
}
