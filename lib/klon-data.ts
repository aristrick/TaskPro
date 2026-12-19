// Fungsi murni DMP cloning (tanpa akses database) agar mudah diuji. Dipakai halaman Outlet untuk Excel.
export type Bentrok = { outlet_id: number; nama: string; kode_md: string; produk: string[] }
export type InfoClone = { outlet_id: number; jumlah: number; kode_mds: string; frontliners: string; projects: string; produk_bentrok: string | null }
export type BarisClone = { outlet_id: number; kode_md: string; rayon: number | null }
type OutletDasar = { id: number; kode_md: string | null; rayon: number | null }
export type Klon = Record<string, string | number>
export type DenganKlon<T> = T & { _klon: Klon }

export const teksBentrok = (b: Bentrok[]) => b.map(x => `${x.nama} (${x.kode_md}): ${x.produk.join(', ')}`)

// Satu baris per outlet (single counting): outlet cloning tidak terhitung dua kali, dengan keterangan semua frontliner yang mengcover.
export function barisSingle<T extends OutletDasar>(outlets: T[], info: Record<number, InfoClone>): DenganKlon<T>[] {
  return outlets.map(o => {
    const i = info[o.id]
    return { ...o, _klon: {
      'Status Cloning': i ? 'Cloning' : 'Single', 'Jumlah Frontliner': i ? i.jumlah : 1,
      'Kode MD': i ? i.kode_mds : o.kode_md || '', 'Nama Frontliner': i?.frontliners || '', Project: i?.projects || '', 'Produk Bentrok': i?.produk_bentrok || '' } }
  })
}

// Per frontliner: outlet cloning muncul untuk tiap frontliner yang mengcover. kmd diisi = hanya outlet milik frontliner itu (asli atau clone).
export function barisPerFrontliner<T extends OutletDasar>(outlets: T[], klon: BarisClone[], info: Record<number, InfoClone>, nama: Record<string, string>, kmd = ''): DenganKlon<T>[] {
  const per: Record<number, BarisClone[]> = {}
  for (const c of klon) (per[c.outlet_id] ||= []).push(c)
  const out: DenganKlon<T>[] = []
  for (const o of outlets) {
    const klonO = per[o.id] || [], semua = [{ outlet_id: o.id, kode_md: o.kode_md ?? '', rayon: o.rayon }, ...klonO]
    for (const h of semua) {
      if (kmd && h.kode_md !== kmd) continue
      const lain = semua.filter(x => x.kode_md !== h.kode_md).map(x => `${nama[x.kode_md] ? nama[x.kode_md] + ' ' : ''}(${x.kode_md})`)
      out.push({ ...o, kode_md: h.kode_md, rayon: h.rayon ?? o.rayon, _klon: {
        'Status Cloning': klonO.length ? 'Cloning' : 'Single', 'Di-cover juga oleh': lain.join(', '), 'Produk Bentrok': info[o.id]?.produk_bentrok || '' } })
    }
  }
  return out
}
