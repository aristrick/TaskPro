'use client'
import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { fetchAll } from '../../lib/rekap'
import { friendly } from '../../lib/friendly'
import { hariIniDi, rapiKecamatan } from '../../lib/jadwal'
import { SkelRows } from '../Loaders'

type O = { id: number; name: string; district: string | null }
type Hari = { baru: (O & { jam: string })[]; kunjungan: (O & { jam: string })[] }

// Kalender sisir: per tanggal (zona waktu cabang), outlet yang di-tagging frontliner dan outlet yang dikunjunginya.
export default function SisirPanel({ frontlinerId, tz }: { frontlinerId: string; tz: string }) {
  const [bulan, setBulan] = useState(() => hariIniDi(tz).slice(0, 7))
  const [data, setData] = useState<[string, Hari][] | null>(null), [galat, setGalat] = useState('')
  useEffect(() => {
    if (!/^\d{4}-\d{2}$/.test(bulan)) return
    let batal = false; setData(null); setGalat('')
    const [y, m] = bulan.split('-').map(Number)
    // diberi kelonggaran sehari di kedua ujung karena zona waktu; disaring lagi per tanggal lokal di bawah
    const dari = new Date(Date.UTC(y, m - 1, 0)).toISOString(), sampai = new Date(Date.UTC(y, m, 2)).toISOString()
    Promise.all([
      fetchAll((a, b) => supabase.from('outlets').select('id,name,district,created_at').eq('created_by', frontlinerId).gte('created_at', dari).lt('created_at', sampai).order('created_at').range(a, b)),
      fetchAll((a, b) => supabase.from('visits').select('checkin_at,outlets(id,name,district)').eq('frontliner_id', frontlinerId).gte('checkin_at', dari).lt('checkin_at', sampai).order('checkin_at').range(a, b)),
    ]).then(([o, v]) => {
      if (batal) return
      const peta = new Map<string, Hari>()
      const taruh = (ts: string, jenis: keyof Hari, x: O) => {
        const tgl = hariIniDi(tz, new Date(ts)); if (!tgl.startsWith(bulan)) return
        const h = peta.get(tgl) || { baru: [], kunjungan: [] }; peta.set(tgl, h)
        h[jenis].push({ ...x, jam: new Date(ts).toLocaleTimeString('id-ID', { timeZone: tz, hour: '2-digit', minute: '2-digit' }) })
      }
      for (const x of o as unknown as (O & { created_at: string })[]) taruh(x.created_at, 'baru', x)
      for (const x of v as unknown as { checkin_at: string; outlets: O | null }[]) if (x.outlets) taruh(x.checkin_at, 'kunjungan', x.outlets)
      setData([...peta].sort((a, b) => b[0].localeCompare(a[0])))
    }).catch(e => { if (!batal) setGalat(friendly(e)) })
    return () => { batal = true }
  }, [frontlinerId, tz, bulan])

  const nama = (t: string) => new Date(`${t}T00:00:00Z`).toLocaleDateString('id-ID', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  return <>
    <label className="fld"><span className="label">Bulan</span><input type="month" value={bulan} onChange={e => setBulan(e.target.value)} /></label>
    {galat ? <p className="err" role="alert">{galat}</p> : !data ? <SkelRows n={3} /> : !data.length ? <p className="card">Belum ada tagging atau kunjungan pada bulan ini.</p>
      : data.map(([tgl, h]) => <details key={tgl} className="card">
        <summary><b>{nama(tgl)}</b> · {h.baru.length} outlet baru · {h.kunjungan.length} kunjungan</summary>
        {([['Tagging outlet baru', h.baru], ['Dikunjungi', h.kunjungan]] as const).map(([judul, isi]) => isi.length > 0 && <div key={judul}>
          <p className="muted">{judul}</p>
          <ul>{isi.map((o, i) => <li key={i}>{o.jam} · {o.name}{o.district ? ` (${rapiKecamatan(o.district)})` : ''}</li>)}</ul></div>)}
      </details>)}
  </>
}
