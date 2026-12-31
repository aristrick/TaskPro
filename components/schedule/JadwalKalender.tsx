'use client'
import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { fetchAll } from '../../lib/rekap'
import { friendly } from '../../lib/friendly'
import { gabungRayon, hariIniDi, kodeRayon, RAYON, tambahHari } from '../../lib/jadwal'
import { kecamatanOutlet, posisiTanggal, selBulan } from '../../lib/kalender'
import { SkelRows } from '../Loaders'

type O = { id: number; name: string; district: string | null; rayon: number | null; created_at: string; created_by: string | null; rayons: number[] }
type Ubah = { tanggal: string; rayon: number[] | null; kecamatan_keluar: string[] }
type Data = { pola: { minggu: number; hari: number; rayon: number }[]; ubah: Record<string, Ubah>; outlet: O[]; kunjungan: Map<string, O[]> }
type Popup = { tgl: string; langkah: 'pilih' | 'lihat' | 'ubah'; rayon: number[]; keluar: string[]; ikutPola: boolean }

const unik = (l: O[]) => [...new Set(l.map(o => kecamatanOutlet(o.district)))].sort()
const panjang = (t: string) => new Date(`${t}T00:00:00Z`).toLocaleDateString('id-ID', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })

// Kalender kunjungan per bulan. Lampau: kecamatan yang benar-benar dikunjungi. Hari ini dan depan: saran dari outlet di rayon tanggal itu.
export default function JadwalKalender({ frontliner, tz, awalSiklus, onUbah }: {
  frontliner: { id: string; user_id: string }; tz: string; awalSiklus: string | null; onUbah?: () => void }) {
  const hariIni = hariIniDi(tz)
  const [bulan, setBulan] = useState(() => hariIni.slice(0, 7))
  const [data, setData] = useState<Data | null>(null), [galat, setGalat] = useState('')
  const [pop, setPop] = useState<Popup | null>(null), [simpan, setSimpan] = useState(false), [pesan, setPesan] = useState('')

  const muat = useCallback(async () => {
    const dari = tambahHari(`${bulan}-01`, -62), sampai = tambahHari(`${bulan}-01`, 33)   // 2 bulan ke belakang untuk saran "kunjungan sebelumnya"
    const [p, u, o, v] = await Promise.all([
      supabase.from('schedule_taskforce').select('minggu,hari,rayon').eq('frontliner_id', frontliner.id),
      supabase.from('jadwal_tanggal').select('tanggal,rayon,kecamatan_keluar').eq('frontliner_id', frontliner.id).gte('tanggal', `${bulan}-01`).lte('tanggal', sampai),
      fetchAll((a, b) => supabase.from('outlets').select('id,name,district,rayon,created_at,created_by,outlet_rayon_tambahan(rayon)').eq('kode_md', frontliner.user_id).eq('status', 'AKTIF').order('id').range(a, b)),
      fetchAll((a, b) => supabase.from('visits').select('checkin_at,outlets(id,name,district,rayon)').eq('frontliner_id', frontliner.id).gte('checkin_at', `${dari}T00:00:00Z`).lt('checkin_at', `${sampai}T00:00:00Z`).order('checkin_at').range(a, b)),
    ])
    if (p.error) throw p.error
    if (u.error) setPesan(/jadwal_tanggal|PGRST205|42P01/.test(`${u.error.code} ${u.error.message}`) ? 'Ubah per tanggal belum aktif. Jalankan 49_migration.sql di Supabase.' : friendly(u.error))
    const kunjungan = new Map<string, O[]>()
    for (const x of v as unknown as { checkin_at: string; outlets: O | null }[]) {
      if (!x.outlets) continue
      const t = hariIniDi(tz, new Date(x.checkin_at)), l = kunjungan.get(t) || []
      if (!l.some(y => y.id === x.outlets!.id)) l.push(x.outlets)
      kunjungan.set(t, l)
    }
    return { pola: (p.data || []) as Data['pola'], ubah: Object.fromEntries(((u.data || []) as Ubah[]).map(x => [x.tanggal, x])), kunjungan,
      outlet: (o as unknown as (O & { outlet_rayon_tambahan?: { rayon: number }[] })[]).map(x => ({ ...x, rayons: gabungRayon(x.rayon, x.outlet_rayon_tambahan) })) } as Data
  }, [bulan, frontliner.id, frontliner.user_id, tz])

  useEffect(() => {
    let batal = false; setData(null); setGalat(''); setPesan('')
    muat().then(d => { if (!batal) setData(d) }).catch(e => { if (!batal) setGalat(friendly(e)) })
    return () => { batal = true }
  }, [muat])

  function hari(d: Data, tgl: string) {
    const pos = posisiTanggal(tgl, awalSiklus), ubah = d.ubah[tgl]
    const pola = d.pola.filter(x => x.minggu === pos.minggu && x.hari === pos.hari).map(x => x.rayon).sort((a, b) => a - b)
    const rayon = ubah?.rayon ?? pola, keluar = ubah?.kecamatan_keluar || []
    const diRayon = d.outlet.filter(o => o.rayons.some(r => rayon.includes(r)))
    const dikunjungi = d.kunjungan.get(tgl) || []
    const baru = d.outlet.filter(o => o.created_by === frontliner.id && hariIniDi(tz, new Date(o.created_at)) === tgl)
    // kunjungan sebelumnya: tanggal terakhir sebelum hari ini yang mengunjungi outlet rayon tersebut
    const lalu = [...d.kunjungan.keys()].filter(t => t < tgl).sort().reverse().find(t => d.kunjungan.get(t)!.some(o => o.rayon != null && rayon.includes(o.rayon)))
    const kecLalu = lalu ? unik(d.kunjungan.get(lalu)!) : []
    const saran = unik(diRayon)
    const kec = tgl < hariIni ? unik([...dikunjungi, ...baru])
      : [...new Set([...(saran.length ? saran : kecLalu).filter(k => !keluar.includes(k)), ...unik([...dikunjungi, ...baru])])].sort()
    return { rayon, pola, keluar, diRayon, dikunjungi, baru, lalu, kecLalu, saran, kec, diubah: !!ubah }
  }

  const buka = (tgl: string) => { if (!data) return; const h = hari(data, tgl); setPesan(''); setPop({ tgl, langkah: 'pilih', rayon: h.rayon, keluar: h.keluar, ikutPola: !data.ubah[tgl]?.rayon }) }
  const geser = (n: number) => { const [y, m] = bulan.split('-').map(Number); setBulan(new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7)) }

  async function kirim(p: Popup) {
    setSimpan(true); setPesan('')
    const { error } = await supabase.rpc('jadwal_tanggal_simpan', { p_frontliner: frontliner.id, p_tanggal: p.tgl, p_rayon: p.ikutPola ? null : p.rayon, p_keluar: p.keluar })
    setSimpan(false)
    if (error) return setPesan(/PGRST202/.test(error.code || '') ? 'Jalankan 49_migration.sql di Supabase dulu.' : friendly(error))
    setPop(null); onUbah?.()
    muat().then(setData).catch(e => setGalat(friendly(e)))
  }

  const h = data && pop ? hari(data, pop.tgl) : null
  return <section className="card kal" aria-label="Kalender kunjungan">
    <div className="kal-hd">
      <button type="button" className="ghost" aria-label="Bulan sebelumnya" onClick={() => geser(-1)}>‹</button>
      <h3>{new Date(`${bulan}-01T00:00:00Z`).toLocaleDateString('id-ID', { timeZone: 'UTC', month: 'long', year: 'numeric' })}</h3>
      <button type="button" className="ghost" aria-label="Bulan berikutnya" onClick={() => geser(1)}>›</button>
    </div>
    {galat ? <p className="err" role="alert">{galat}</p> : !data ? <SkelRows n={5} /> : <div className="kal-gulir"><div className="kal-grid">
      {['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'].map(x => <span key={x} className="kal-nama">{x}</span>)}
      {selBulan(bulan).map((tgl, i) => {
        if (!tgl) return <span key={i} />
        const c = hari(data, tgl)
        return <button key={tgl} type="button" className={`kal-sel ${tgl === hariIni ? 'kini' : ''} ${tgl < hariIni ? 'lalu' : ''}`} aria-label={panjang(tgl)} onClick={() => buka(tgl)}>
          <span className="kal-tgl">{+tgl.slice(8)}{c.diubah && <em>diubah</em>}</span>
          {c.rayon.length > 0 && <span className="kal-ry">{c.rayon.map(r => <i key={r}>{kodeRayon(r)}</i>)}</span>}
          {c.kec.slice(0, 3).map(k => <span key={k} className="kal-kec">{k}</span>)}
          {c.kec.length > 3 && <span className="kal-lagi">+{c.kec.length - 3} kecamatan</span>}
          {c.baru.length > 0 && <span className="kal-baru">{c.baru.length} outlet baru</span>}
        </button>
      })}
    </div></div>}
    {!pop && pesan && <p className="err" role="alert">{pesan}</p>}

    {pop && h && <div className="kal-tirai" onClick={() => !simpan && setPop(null)}>
      <div className="kal-pop" role="dialog" aria-modal="true" aria-label={panjang(pop.tgl)} onClick={e => e.stopPropagation()}>
        <h3>{panjang(pop.tgl)}</h3>
        <p className="muted">{h.rayon.length ? `Rayon ${h.rayon.map(kodeRayon).join(', ')}` : 'Tanpa rayon'} · {h.kec.join(', ') || 'belum ada kecamatan'}</p>
        {pesan && <p className="err" role="alert">{pesan}</p>}

        {pop.langkah === 'pilih' && <>
          <button type="button" onClick={() => setPop({ ...pop, langkah: 'lihat' })}>Lihat outlet</button>
          <button type="button" className="ghost" disabled={pop.tgl < hariIni} onClick={() => setPop({ ...pop, langkah: 'ubah' })}>Ubah rayon / kecamatan</button>
          {pop.tgl < hariIni && <p className="muted">Tanggal yang sudah lewat hanya bisa dilihat.</p>}
        </>}

        {pop.langkah === 'lihat' && <div className="kal-isi">
          {([['Dikunjungi', h.dikunjungi], ['Outlet baru', h.baru], ['Saran dari rayon', pop.tgl < hariIni ? [] : h.diRayon.filter(o => !h.keluar.includes(kecamatanOutlet(o.district)))]] as const).map(([judul, l]) => l.length > 0 && <div key={judul}>
            <b>{judul} ({l.length})</b>
            <ul>{l.map(o => <li key={o.id}>{o.name}<small>{kecamatanOutlet(o.district)}</small></li>)}</ul></div>)}
          {h.lalu && pop.tgl >= hariIni && <p className="muted">Kunjungan sebelumnya di rayon ini, {panjang(h.lalu)}: {h.kecLalu.join(', ')}.</p>}
          {!h.dikunjungi.length && !h.baru.length && (pop.tgl < hariIni || !h.diRayon.length) && <p className="muted">Belum ada outlet pada tanggal ini.</p>}
        </div>}

        {pop.langkah === 'ubah' && <div className="kal-isi">
          <b>Rayon</b>
          <div className="kal-pilih">{RAYON.map(r => <button key={r} type="button" aria-pressed={pop.rayon.includes(r)} className={pop.rayon.includes(r) ? 'on' : ''}
            onClick={() => setPop({ ...pop, ikutPola: false, rayon: pop.rayon.includes(r) ? pop.rayon.filter(x => x !== r) : [...pop.rayon, r].sort((a, b) => a - b) })}>{kodeRayon(r)}</button>)}</div>
          {!pop.ikutPola && <button type="button" className="ghost" onClick={() => setPop({ ...pop, ikutPola: true, rayon: h.pola })}>Kembalikan ke pola 4 minggu</button>}
          <b>Kecamatan pada tanggal ini</b>
          {(() => {
            const semua = [...new Set([...unik(data!.outlet.filter(o => o.rayons.some(r => pop.rayon.includes(r)))), ...pop.keluar])].sort()
            return semua.length ? semua.map(k => <label key={k} className="kal-cek"><input type="checkbox" checked={!pop.keluar.includes(k)}
              onChange={() => setPop({ ...pop, keluar: pop.keluar.includes(k) ? pop.keluar.filter(x => x !== k) : [...pop.keluar, k] })} />{k}</label>)
              : <p className="muted">Belum ada outlet di rayon yang dipilih.</p>
          })()}
          <p className="muted">Hilangkan centang untuk mengeluarkan kecamatan dari tanggal ini. Data outlet tidak dihapus.</p>
          <button type="button" disabled={simpan} aria-busy={simpan} onClick={() => kirim(pop)}>{simpan ? 'Menyimpan…' : 'Simpan'}</button>
        </div>}

        <button type="button" className="ghost" disabled={simpan} onClick={() => pop.langkah === 'pilih' ? setPop(null) : setPop({ ...pop, langkah: 'pilih' })}>{pop.langkah === 'pilih' ? 'Tutup' : 'Kembali'}</button>
      </div>
    </div>}
  </section>
}
