'use client'
import { Fragment, useEffect, useState, type ReactNode } from 'react'
import { SkelRows } from './Loaders'
import { satuLokasi } from '../lib/satuLokasi'

type O = { id: number; name: string; lat: number | null; long: number | null }
const polos = (s: string) => s.toLowerCase().replace(/^(wr|warung|toko|tk)\b\.?/, '').replace(/[^a-z0-9]/g, '')

// Outlet yang kemungkinan berada di satu tempat: perlu dicek apakah dobel atau salah tagging.
export default function OutletSatuLokasi({ ambil, kunci, kepala, baris }: { ambil: () => Promise<O[]>; kunci: string; kepala: ReactNode; baris: (o: O) => ReactNode }) {
  const [batas, setBatas] = useState(5), [tampil, setTampil] = useState(30)
  const [list, setList] = useState<O[] | null>(null), [galat, setGalat] = useState('')
  useEffect(() => {
    let batal = false
    setGalat('')
    ambil().then(d => { if (!batal) setList(d) }).catch(() => { if (!batal) setGalat('Data outlet gagal dimuat. Coba lagi.') })
    return () => { batal = true }
  }, [kunci])
  if (galat) return <p className="err" role="alert">{galat}</p>
  if (!list) return <SkelRows n={4} />
  const grup = satuLokasi(list, batas)
  return <>
    <div className="row"><div className="seg" role="group" aria-label="Jarak antar outlet">{[1, 5, 10, 20].map(m => <button key={m} type="button" className={batas === m ? 'on' : ''} aria-pressed={batas === m} onClick={() => { setBatas(m); setTampil(30) }}>{m} m</button>)}</div>
      <span className="chip">{grup.length} lokasi, {grup.reduce((a, g) => a + g.length, 0)} outlet</span></div>
    {!grup.length ? <p className="card">Tidak ada outlet yang berdekatan dalam jarak ini.</p> : <div className="scroll"><table className="ot-tbl rc rc-2">
      {kepala}
      <tbody>{grup.slice(0, tampil).map((g, i) => <Fragment key={g[0].id}>
        <tr className="ot-grup"><td colSpan={8}><b>Lokasi {i + 1}</b> · {g.length} outlet dalam {batas} m
          {new Set(g.map(o => polos(o.name))).size < g.length && <span className="chip warnchip">Ada nama sama</span>}</td></tr>
        {[...g].sort((a, b) => polos(a.name).localeCompare(polos(b.name))).map(baris)}
      </Fragment>)}</tbody>
    </table></div>}
    {grup.length > tampil && <button type="button" className="ghost" onClick={() => setTampil(tampil + 30)}>Tampilkan lokasi lainnya</button>}
  </>
}
