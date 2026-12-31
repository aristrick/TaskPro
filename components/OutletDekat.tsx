'use client'
import { Fragment, useEffect, useState, type ReactNode } from 'react'
import { SkelRows } from './Loaders'
import { meters, fmt as fmtJarak } from '../lib/hp'

type O = { id: number; code: string; name: string; address: string | null; rayon: number | null; kode_md: string | null; lat: number | null; long: number | null; status: string }
type Pos = { lat: number; lng: number }

// Outlet di sekitar lokasi sekarang: dikelompokkan rayon 1..24, lalu per frontliner (Kode MD), lalu jarak.
export default function OutletDekat({ pos, ambil, nama, kunci, kepala, baris, radiusAwal = 500 }: { radiusAwal?: number; pos: Pos; ambil: (kotak: [number, number, number, number]) => Promise<O[]>; nama: Record<string, string>; kunci: string; kepala: ReactNode; baris: (o: O) => ReactNode }) {
  const [radius, setRadius] = useState(radiusAwal)
  const [data, setData] = useState<(O & { jarak: number })[] | null>(null), [galat, setGalat] = useState('')
  useEffect(() => {
    let batal = false
    setData(null); setGalat('')
    const dLat = radius / 111000, dLng = dLat / Math.cos(pos.lat * Math.PI / 180)
    ambil([pos.lat - dLat, pos.lat + dLat, pos.lng - dLng, pos.lng + dLng]).then(list => {
      if (!batal) setData(list.map(o => ({ ...o, jarak: meters(pos.lat, pos.lng, o.lat!, o.long!) })).filter(o => o.jarak <= radius).sort((a, b) => a.jarak - b.jarak))
    }).catch(() => { if (!batal) setGalat('Outlet terdekat gagal dimuat. Coba lagi.') })
    return () => { batal = true }
  }, [pos, radius, kunci])

  const rayon = [...new Set((data || []).map(o => o.rayon || 99))].sort((a, b) => a - b)
  return <>
    <div className="row"><div className="seg" role="group" aria-label="Radius">{[100, 500, 1000, 3000].map(r => <button key={r} type="button" className={radius === r ? 'on' : ''} aria-pressed={radius === r} onClick={() => setRadius(r)}>{fmtJarak(r)}</button>)}</div>
      {data && <span className="chip">{data.length} outlet terdekat</span>}</div>
    {galat ? <p className="err" role="alert">{galat}</p> : !data ? <SkelRows n={4} /> : !data.length ? <p className="card">Tidak ada outlet dalam radius ini. Coba radius yang lebih besar.</p> : <div className="scroll"><table className="ot-tbl rc rc-2">
      {kepala}
      <tbody>{rayon.map(r => {
        const isi = data.filter(o => (o.rayon || 99) === r)
        return [...new Set(isi.map(o => o.kode_md || '-'))].sort().map(k => {
          const milik = isi.filter(o => (o.kode_md || '-') === k)
          return <Fragment key={`${r}|${k}`}>
            <tr className="ot-grup"><td colSpan={8}><b>{r === 99 ? 'Tanpa rayon' : `Rayon ${r}`}</b> · {k} {nama[k] || ''} <span className="muted">({milik.length} outlet)</span></td></tr>
            {milik.map(baris)}
          </Fragment>
        })
      })}</tbody>
    </table></div>}
  </>
}
