'use client'
import { useEffect, useState } from 'react'
import { SkelRows } from './Loaders'
import { meters, fmt as fmtJarak } from '../lib/hp'

type O = { id: number; code: string; name: string; address: string | null; rayon: number | null; kode_md: string | null; lat: number | null; long: number | null; status: string }
type Pos = { lat: number; lng: number }

// Outlet di sekitar lokasi sekarang: dikelompokkan rayon 1..24, lalu per frontliner (Kode MD), lalu jarak.
export default function OutletDekat({ pos, ambil, nama, kunci, onPilih }: { pos: Pos; ambil: (kotak: [number, number, number, number]) => Promise<O[]>; nama: Record<string, string>; kunci: string; onPilih: (o: O) => void }) {
  const [radius, setRadius] = useState(500)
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
    {galat ? <p className="err" role="alert">{galat}</p> : !data ? <SkelRows n={4} /> : !data.length ? <p className="card">Tidak ada outlet dalam radius ini. Coba radius yang lebih besar.</p> : rayon.map(r => {
      const isi = data.filter(o => (o.rayon || 99) === r)
      return <section className="card" key={r}>
        <h3>{r === 99 ? 'Tanpa rayon' : `Rayon ${r}`} <span className="chip">{isi.length} outlet</span></h3>
        {[...new Set(isi.map(o => o.kode_md || '-'))].sort().map(k => <div key={k}>
          <p><b>{k}</b> <span className="muted">{nama[k] || ''}</span></p>
          <ul className="lipat-list">{isi.filter(o => (o.kode_md || '-') === k).map(o => <li key={o.id}>
            <button type="button" className="ghost dekat-item" onClick={() => onPilih(o)}><span><b>{o.name}</b><small>{o.address || o.code}{o.status === 'AKTIF' ? '' : ' (nonaktif)'}</small></span><b>{fmtJarak(o.jarak)}</b></button></li>)}</ul>
        </div>)}
      </section>
    })}
  </>
}
