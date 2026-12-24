'use client'
import Script from 'next/script'
import { useRef, useState } from 'react'
import { ZONA, rupiah, type RekapFl } from '../../lib/telegram'

// Mini App Telegram: 3 tab (Rekap, Belum check-in, Pengaturan). Rekap hari ini langsung tampil.
type Akun = { nama: string; id: string; role: string; notif: Record<string, boolean>; jam: string[] }
type Data = { rekap?: { frontliner: RekapFl[] }; excel?: string; belum?: { total: number; belum: { user_id: string; nama: string; cabang: string }[] } }
type TG = { initData: string; ready: () => void; expand: () => void; openLink: (u: string) => void }
const TAB = [['rekap', 'Rekap'], ['belum', 'Belum check-in'], ['atur', 'Pengaturan']]
const HARI = [['rekap', 'Hari ini'], ['kemarin', 'Kemarin'], ['tanggal', 'Pilih tanggal']]
const tg = () => (window as unknown as { Telegram?: { WebApp: TG } }).Telegram?.WebApp
const nilai = (f: RekapFl) => f.produk.reduce((a, p) => a + Number(p.value), 0)

export default function MiniApp() {
  const [akun, setAkun] = useState<Akun | null>(null), [asing, setAsing] = useState(false)
  const [tab, setTab] = useState('rekap'), [hari, setHari] = useState('rekap')
  const [data, setData] = useState<Data>({}), [muat, setMuat] = useState(true), [galat, setGalat] = useState('')
  const [jamBaru, setJamBaru] = useState(''), [id, setId] = useState(''), [kode, setKode] = useState('')
  const urut = useRef(0)

  async function minta(body: Record<string, unknown>) {
    const n = ++urut.current
    setMuat(true); setGalat('')
    try {
      const r = await fetch('/api/telegram/app', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...body, initData: tg()?.initData }) })
      const j = await r.json()
      if (n !== urut.current) return null   // jawaban lama: pengguna sudah pindah
      if (!r.ok) throw new Error(j.error || 'Gagal memuat.')
      setMuat(false); return j
    } catch (e) { if (n === urut.current) { setGalat(e instanceof Error ? e.message : 'Gagal memuat.'); setMuat(false) } return null }
  }
  async function ambil(body: Record<string, unknown>) { setData({}); const j = await minta(body); if (j) setData(j) }
  async function mulai() {
    tg()?.ready(); tg()?.expand()
    const j = await minta({})
    if (!j) return
    if (j.belum === true) return setAsing(true)
    setAkun(j); void ambil({ menu: 'rekap' })
  }
  function pindah(t: string) {
    setTab(t); setGalat('')
    if (t === 'rekap') { setHari('rekap'); void ambil({ menu: 'rekap' }) }
    if (t === 'belum') void ambil({ menu: 'belum' })
    if (t === 'atur') { urut.current++; setMuat(false) }
  }
  async function saklar(jenis: string, aktif: boolean) { const j = await minta({ menu: 'notif', jenis, aktif }); if (j) setAkun(j) }

  async function alarm(jam: string[]) { const j = await minta({ menu: 'alarm', jam }); if (j) { setAkun(j); setJamBaru('') } }
  const fl = data.rekap?.frontliner
  return <main className="tma">
    <Script src="https://telegram.org/js/telegram-web-app.js" onReady={() => void mulai()} onError={() => { setGalat('Tidak bisa memuat Telegram. Coba buka ulang.'); setMuat(false) }} />
    <header><h1>TaskPro</h1>{akun && <p>{akun.nama}</p>}</header>
    {asing && <section className="card"><h2>Hubungkan akun</h2><p className="muted">Masukkan ID TaskPro Anda untuk mendapat kode.</p>
      <input aria-label="ID TaskPro" placeholder="cabang.mdgt" value={id} onChange={e => setId(e.target.value)} />
      <button type="button" disabled={!id.trim() || muat} onClick={async () => { const j = await minta({ menu: 'daftar', id: id.trim() }); if (j) setKode(j.kode) }}>Minta kode</button>
      {kode && <p>Masukkan kode <b className="tma-kode">{kode}</b> di TaskPro: Aturan & Sistem, Telegram. Berlaku 10 menit.</p>}</section>}
    {akun && <nav className="tma-tab">{TAB.map(([k, l]) => <button key={k} type="button" aria-pressed={tab === k} onClick={() => pindah(k)}>{l}</button>)}</nav>}

    {akun && tab === 'rekap' && <>
      <div className="tma-hari">{HARI.map(([k, l]) => <button key={k} type="button" aria-pressed={hari === k} onClick={() => { setHari(k); if (k === 'tanggal') { urut.current++; setData({}); setMuat(false) } else void ambil({ menu: k }) }}>{l}</button>)}</div>
      {hari === 'tanggal' && <input type="date" aria-label="Pilih tanggal" onChange={e => { if (e.target.value) void ambil({ menu: 'tanggal', tanggal: e.target.value }) }} />}
      {fl && !fl.length && <p className="card">Belum ada kunjungan pada tanggal ini.</p>}
      {fl && fl.length > 0 && <>
        <section className="card tma-total"><span>Total penjualan</span><b>{rupiah(fl.reduce((a, f) => a + nilai(f), 0))}</b>
          <small>{fl.length} frontliner, {fl.reduce((a, f) => a + f.call, 0)} call, {fl.reduce((a, f) => a + f.oc, 0)} OC</small></section>
        {fl.map(f => <details key={f.user_id + f.cabang} className="card">
          <summary><span><b>{f.nama}</b><small>{f.user_id}</small></span><b>{rupiah(nilai(f))}</b></summary>
          <p className="muted">Call {f.call}, OC {f.oc}. {f.selesai ? `Selesai input ${f.selesai} ${ZONA[f.tz] || ''}` : 'Belum input penjualan'}</p>
          {f.produk.map(p => <div key={p.nama} className="tma-baris"><span>{p.nama}<small>EC {p.ec}, qty {p.qty}</small></span><b>{rupiah(p.value)}</b></div>)}
        </details>)}
        {data.excel && <button type="button" onClick={() => tg()?.openLink(data.excel!)}>Download file Excel</button>}
      </>}
    </>}

    {akun && tab === 'belum' && data.belum && <section className="card">
      <h2>{data.belum.belum.length ? `${data.belum.belum.length} dari ${data.belum.total} belum check-in` : 'Semua sudah check-in'}</h2>
      {data.belum.belum.map(x => <div key={x.user_id} className="tma-baris"><span>{x.nama}<small>{x.user_id}, {x.cabang}</small></span></div>)}
    </section>}

    {akun && tab === 'atur' && <section className="card"><h2>Notifikasi</h2>
      {[['report', 'Belum input penjualan', 'Sesuai jam alarm'], ['backtrack', 'Temuan Back Tracking', 'Saat ada temuan'], ...(akun.role === 'mdm' ? [['audit', 'Perubahan data penting', 'Khusus MDM']] : [])].map(([k, l, ket]) =>
        <label key={k} className="tma-baris"><span>{l}<small>{ket}</small></span><input type="checkbox" disabled={muat} checked={k === 'report' ? akun.notif[k] === true : akun.notif[k] !== false} onChange={e => void saklar(k, e.target.checked)} /></label>)}
    </section>}
    {akun && tab === 'atur' && <section className="card"><h2>Alarm pengingat</h2>
      {akun.jam.map(j => <div key={j} className="tma-baris"><b>⏰ {j}</b><button type="button" className="ghost" disabled={muat || akun.jam.length < 2} onClick={() => void alarm(akun.jam.filter(x => x !== j))}>Hapus</button></div>)}
      <input type="time" aria-label="Jam baru" value={jamBaru} onChange={e => setJamBaru(e.target.value)} />
      <button type="button" disabled={!jamBaru || muat || akun.jam.length > 5} onClick={() => void alarm([...akun.jam, jamBaru])}>Tambah alarm</button>
    </section>}
    {muat && <p className="muted" role="status">Memuat…</p>}
    {galat && <p className="err" role="alert">{galat}</p>}
  </main>
}
