'use client'
import { Fragment, useEffect, useState, type ReactNode } from 'react'
import { SkelRows } from './Loaders'
import { supabase } from '../lib/supabase'
import type { Periksa } from '../lib/wilayah-cari'

type O = { id: number; province_name: string | null; city_name: string | null; district: string | null; village: string | null }
type Grup = { kunci: string; hasil: NonNullable<Periksa>; outlet: O[] }
const JENIS = { kec: 'Kecamatan', kel: 'Kelurahan', induk: 'Kota/Provinsi' } as const
const wil = (o: O) => [o.province_name || '', o.city_name || '', o.district || '', o.village || '']

async function periksa(list: O[]): Promise<Grup[]> {
  const unik = new Map<string, O[]>()
  for (const o of list) { const k = JSON.stringify(wil(o)); unik.set(k, [...(unik.get(k) || []), o]) }
  const kunci = [...unik.keys()], grup: Grup[] = []
  const { data } = await supabase.auth.getSession()
  for (let i = 0; i < kunci.length; i += 2000) {
    const bagian = kunci.slice(i, i + 2000)
    const r = await fetch('/api/wilayah', { method: 'POST', headers: { Authorization: 'Bearer ' + data.session?.access_token, 'Content-Type': 'application/json' }, body: JSON.stringify({ data: bagian.map(k => JSON.parse(k)) }) })
    if (!r.ok) throw new Error()
    const hasil = (await r.json()) as Periksa[]
    bagian.forEach((k, j) => { const h = hasil[j]; if (h) grup.push({ kunci: k, hasil: h, outlet: unik.get(k)! }) })
  }
  return grup.sort((a, b) => b.outlet.length - a.outlet.length)
}

// Outlet yang nama Kecamatan/Kelurahannya tidak ada di daftar resmi (typo, salah induk). Klik outlet untuk memperbaiki.
export default function OutletWilayahSalah({ ambil, kunci, kepala, baris }: { ambil: () => Promise<O[]>; kunci: string; kepala: ReactNode; baris: (o: O) => ReactNode }) {
  const [jenis, setJenis] = useState<'' | keyof typeof JENIS>(''), [tampil, setTampil] = useState(30)
  const [list, setList] = useState<Grup[] | null>(null), [galat, setGalat] = useState('')
  useEffect(() => {
    let batal = false
    setGalat('')
    ambil().then(periksa).then(d => { if (!batal) setList(d) }).catch(() => { if (!batal) setGalat('Wilayah outlet gagal diperiksa. Coba lagi.') })
    return () => { batal = true }
  }, [kunci])
  if (galat) return <p className="err" role="alert">{galat}</p>
  if (!list) return <SkelRows n={4} />
  const grup = list.filter(g => !jenis || g.hasil.jenis === jenis)
  const jumlah = (j: string) => list.filter(g => !j || g.hasil.jenis === j).reduce((a, g) => a + g.outlet.length, 0)
  return <>
    <div className="row"><div className="seg" role="group" aria-label="Jenis ketidaksesuaian">{(['', 'kec', 'kel', 'induk'] as const).map(j => <button key={j} type="button" className={jenis === j ? 'on' : ''} aria-pressed={jenis === j} onClick={() => { setJenis(j); setTampil(30) }}>{j ? JENIS[j] : 'Semua'} ({jumlah(j)})</button>)}</div></div>
    {!grup.length ? <p className="card">Tidak ada wilayah yang tidak sesuai untuk filter ini.</p> : <div className="scroll"><table className="ot-tbl rc rc-2">
      {kepala}
      <tbody>{grup.slice(0, tampil).map(g => {
        const [, kota, kec, kel] = JSON.parse(g.kunci) as string[], s = g.hasil.saran
        return <Fragment key={g.kunci}>
          <tr className="ot-grup"><td colSpan={8}><b>{JENIS[g.hasil.jenis]} tidak sesuai</b> · Kec. {kec || '(kosong)'}, Kel. {kel || '(kosong)'}, {kota || '(kota kosong)'} <span className="muted">({g.outlet.length} outlet)</span>
            {s && <span className="chip warnchip">Mungkin: Kec. {s.district}{s.village ? `, Kel. ${s.village}` : ''}</span>}</td></tr>
          {g.outlet.map(baris)}
        </Fragment>
      })}</tbody>
    </table></div>}
    {grup.length > tampil && <button type="button" className="ghost" onClick={() => setTampil(tampil + 30)}>Tampilkan wilayah lainnya</button>}
  </>
}
