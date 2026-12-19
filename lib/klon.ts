// DMP cloning (migrasi 31): satu outlet boleh dicover 2 frontliner atau lebih (migrasi 33 menghapus batas 2). Pemilik asli = outlets.kode_md, frontliner tambahan = outlet_clone.
import { supabase } from './supabase'

import type { Bentrok, InfoClone } from './klon-data'
export { barisSingle, barisPerFrontliner, teksBentrok } from './klon-data'
export type { Bentrok, InfoClone, BarisClone } from './klon-data'
export type HasilClone = { siap: number; tersimpan: number; bentrok: Bentrok[]; ditolak: { ref: string; alasan: string }[] }
export type ItemClone = { outlet_id?: number; src_id?: string; kode_md: string; rayon?: number | null }

// simpan=false: hanya memeriksa (menyebut produk bentrok); simpan=true: menyimpan semua yang sah. Bentrok tidak pernah memblokir.
export async function prosesClone(cabangId: string, items: ItemClone[], simpan: boolean): Promise<HasilClone> {
  const { data, error } = await supabase.rpc('outlet_clone_proses', { p_cabang: cabangId, p_items: items, p_simpan: simpan })
  if (error) throw new Error(error.message)
  return data as HasilClone
}

export async function infoCloning(): Promise<Record<number, InfoClone>> {
  const { data, error } = await supabase.rpc('outlet_cloning_info')
  if (error) return {}   // migrasi 31 belum dijalankan: tampilan lama tetap jalan tanpa info cloning
  return Object.fromEntries(((data || []) as InfoClone[]).map(x => [x.outlet_id, x]))
}


