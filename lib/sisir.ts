import { supabase } from './supabase'
import type { Me } from './types'

// Id outlet milik (atau di-cloning ke) frontliner yang masuk rayon tertentu, termasuk rayon tambahan.
// Dipakai agar outlet jadwal rayon hari ini tidak muncul dobel di daftar Sisir.
export async function idOutletRayon(me: Me, rayon: number[]): Promise<Set<number>> {
  const ids = new Set<number>()
  if (!rayon.length) return ids
  for (let f = 0; ; f += 1000) {
    const { data } = await supabase.from('outlets').select('id').eq('kode_md', me.user_id).in('rayon', rayon).order('id').range(f, f + 999)
    ;(data || []).forEach((x: { id: number }) => ids.add(x.id))
    if (!data || data.length < 1000) break
  }
  const [{ data: ex }, { data: kl }] = await Promise.all([
    supabase.from('outlet_rayon_tambahan').select('outlet_id').in('rayon', rayon),
    supabase.from('outlet_clone').select('outlet_id,rayon,outlets(rayon)').eq('kode_md', me.user_id)])
  ;(ex || []).forEach((x: { outlet_id: number }) => ids.add(x.outlet_id))
  for (const x of (kl || []) as unknown as { outlet_id: number; rayon: number | null; outlets: { rayon: number | null } | null }[]) {
    const r = x.rayon ?? x.outlets?.rayon
    if (r != null && rayon.includes(r)) ids.add(x.outlet_id)
  }
  return ids
}

const inti = (n: string) => n.toLowerCase().replace(/^\s*(wr|warung|tk|toko)\b\.?/, '').replace(/[^a-z0-9]/g, '')
// Nama dianggap mirip bila, tanpa awalan Wr/Tk dan tanda baca, sama atau salah satunya memuat yang lain.
export function namaMirip(a: string, b: string): boolean {
  const x = inti(a), y = inti(b)
  return !!x && !!y && (x === y || (Math.min(x.length, y.length) >= 4 && (x.includes(y) || y.includes(x))))
}
