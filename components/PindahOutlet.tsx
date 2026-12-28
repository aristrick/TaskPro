'use client'
import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { loadMe } from '../lib/auth'
import { useDialog } from './Dialog'
import { friendly } from '../lib/friendly'
import { fetchAll } from '../lib/rekap'
import Icon from './Icon'
import Pilih from './ui/Pilih'

// Pindahkan outlet dari satu Kode MD ke Kode MD lain: sekaligus (opsional per rayon) atau dipilih satu per satu. Dipakai saat frontliner berhenti atau mutasi.
// Dibatasi di database: hanya satu cabang, hanya akun frontliner tujuan yang terdaftar, dan hanya cabang dalam wewenang pemanggil.
const R = (v: string | number) => 'R' + String(v).padStart(2, '0')

export default function PindahOutlet({ kmds, onDone }: { kmds: string[]; onDone: () => void }) {
  const dlg = useDialog()
  const [ok, setOk] = useState(false)
  const [fls, setFls] = useState<any[]>([])
  const [dari, setDari] = useState(''); const [ke, setKe] = useState(''); const [rayon, setRayon] = useState('')
  const [n, setN] = useState<number | null>(null); const [busy, setBusy] = useState(false); const [err, setErr] = useState('')
  const [perOutlet, setPerOutlet] = useState(true)
  const [keRayon, setKeRayon] = useState('')
  const [daftar, setDaftar] = useState<any[] | null>(null); const [pilih, setPilih] = useState<number[]>([]); const [cari, setCari] = useState('')
  useEffect(() => {
    loadMe().then(({ me }) => setOk(['mds', 'rmdm', 'mdm'].includes(me?.role)))
    supabase.from('profiles').select('id,user_id,nama,cabang_id').eq('role', 'frontliner').order('user_id').then(({ data }) => setFls(data || []))
  }, [])
  useEffect(() => {
    setN(null); setErr('')
    if (perOutlet || !dari || !ke || dari === ke) return
    supabase.rpc('outlet_pindah', { p_from: dari, p_to: ke, p_rayon: rayon ? +rayon : null, p_hitung: true }).then(({ data, error }) => error ? setErr(error.message) : setN(data as number))
  }, [dari, ke, rayon, perOutlet])
  // Mode per outlet: muat outlet milik Kode MD asal. Cabangnya mengikuti frontliner tujuan bila sudah dipilih.
  const cabangKe: string | undefined = fls.find(f => f.user_id === ke)?.cabang_id
  useEffect(() => {
    let batal = false
    setDaftar(null); setPilih([]); setErr('')
    if (!perOutlet || !dari) return
    fetchAll((a, b) => {
      let s: any = supabase.from('outlets').select('id,code,name,address,rayon').eq('kode_md', dari)
      if (cabangKe) s = s.eq('cabang_id', cabangKe)
      if (rayon) s = s.eq('rayon', +rayon)
      return s.order('code').range(a, b)
    }).then(d => { if (!batal) setDaftar(d) }).catch(e => { if (!batal) { setDaftar([]); setErr(friendly(e)) } })
    return () => { batal = true }
  }, [perOutlet, dari, cabangKe, rayon])
  const t = cari.trim().toLowerCase()
  const tampil = (daftar || []).filter(o => !t || `${o.name} ${o.code} ${o.address}`.toLowerCase().includes(t))
  const semuaTampil = tampil.length > 0 && tampil.every(o => pilih.includes(o.id))
  const centang = (id: number) => setPilih(p => p.includes(id) ? p.filter(x => x !== id) : [...p, id])
  const centangSemua = () => setPilih(p => semuaTampil ? p.filter(id => !tampil.some(o => o.id === id)) : Array.from(new Set([...p, ...tampil.map(o => o.id as number)])))
  const jumlah = perOutlet ? (ke && dari !== ke ? pilih.length : 0) : n
  async function pindah() {
    const rtxt = !perOutlet && rayon ? ` (dari rayon ${R(rayon)})` : ''
    const ktxt = keRayon ? `, masuk rayon ${R(keRayon)}` : ', rayon tidak berubah'
    if (!(await dlg.confirm({ title: 'Pindahkan outlet?', okText: 'Pindahkan', icon: 'store',
      message: <><b>{jumlah} outlet</b> dari <b>{dari}</b> akan dipindahkan ke <b>{ke}</b>{rtxt}{ktxt}. Kode outlet tidak berubah dan riwayat kunjungan tetap utuh.</> }))) return
    setBusy(true)
    const { data, error } = keRayon
      ? await supabase.rpc('outlet_pindah_rayon', { p_from: dari, p_to: ke, p_ke_rayon: +keRayon, p_rayon: rayon ? +rayon : null, p_ids: perOutlet ? pilih : null })
      : perOutlet
      ? await supabase.rpc('outlet_pindah_pilih', { p_from: dari, p_to: ke, p_ids: pilih })
      : await supabase.rpc('outlet_pindah', { p_from: dari, p_to: ke, p_rayon: rayon ? +rayon : null, p_hitung: false })
    setBusy(false)
    if (error) return setErr(friendly(error))
    await dlg.alert({ title: 'Outlet dipindahkan', tone: 'ok', message: `${data} outlet kini milik ${ke}.` })
    setDari(''); setKe(''); setRayon(''); setKeRayon(''); setN(null); setPilih([]); setCari(''); onDone()
  }
  if (!ok) return null
  const namaDari: string | undefined = fls.find(f => f.user_id === dari)?.nama
  const opsiRayon = Array.from({ length: 24 }, (_, i) => <option key={i} value={i + 1}>{R(i + 1)}</option>)
  const kotak = { border: '1px solid rgba(128,128,128,.35)', borderRadius: 14, padding: 14, display: 'flex', flexDirection: 'column' as const, gap: 8 }
  return (
    <div className="card">
      <span className="label" style={{ marginBottom: 8 }}>Pindahkan outlet antar frontliner</span>
      <p style={{ margin: '0 0 8px' }}><b>1. Pilih cara memindahkan</b></p>
      <div role="group" aria-label="Cara memindahkan" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 10, marginBottom: 16 }}>
        {([[true, 'Pilih outlet tertentu', 'Centang 1 atau beberapa outlet'], [false, 'Pindahkan sekaligus', 'Semua outlet, atau satu rayon penuh']] as [boolean, string, string][]).map(([v, judul, ket]) =>
          <button key={judul} type="button" className="ghost" aria-pressed={perOutlet === v} onClick={() => setPerOutlet(v)}
            style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 2, textAlign: 'left', height: 'auto', padding: '12px 16px', borderRadius: 14,
              border: perOutlet === v ? '2px solid #164aa0' : '2px solid rgba(128,128,128,.35)', background: perOutlet === v ? 'rgba(22,74,160,.1)' : 'transparent' }}>
            <b>{perOutlet === v ? '◉' : '○'} {judul}</b><small>{ket}</small></button>)}
      </div>
      <p style={{ margin: '0 0 8px' }}><b>2. Tentukan asal dan tujuan</b></p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 12, marginBottom: 12 }}>
        <div style={kotak} role="group" aria-label="Dari">
          <b>DARI</b>
          <label className="fld"><span className="label">Frontliner asal</span>
            <Pilih value={dari} onChange={e => setDari(e.target.value)}><option value="">Pilih…</option>{kmds.map(k => { const nm = fls.find(f => f.user_id === k)?.nama; return <option key={k} value={k}>{nm ? `${k} · ${nm}` : k}</option> })}</Pilih></label>
          <label className="fld"><span className="label">Dari rayon</span>
            <Pilih value={rayon} onChange={e => setRayon(e.target.value)}><option value="">Semua rayon</option>{opsiRayon}</Pilih></label>
        </div>
        <div style={kotak} role="group" aria-label="Ke">
          <b>KE</b>
          <label className="fld"><span className="label">Frontliner tujuan</span>
            <Pilih value={ke} onChange={e => setKe(e.target.value)}><option value="">Pilih…</option>{fls.filter(f => f.user_id !== dari).map(f => <option key={f.id} value={f.user_id}>{f.user_id} · {f.nama}</option>)}</Pilih></label>
          <label className="fld"><span className="label">Ke rayon</span>
            <Pilih value={keRayon} onChange={e => setKeRayon(e.target.value)}><option value="">Sama dengan rayon asal</option>{opsiRayon}</Pilih></label>
        </div>
      </div>
      {dari && ke && <p className="muted" style={{ margin: '0 0 12px' }}>{dari}{namaDari ? ` · ${namaDari}` : ''} ({rayon ? R(rayon) : 'semua rayon'}) → {ke} · {fls.find(f => f.user_id === ke)?.nama} ({keRayon ? R(keRayon) : 'rayon tetap'})</p>}
      {perOutlet && <p style={{ margin: '8px 0' }}><b>3. Centang outlet yang mau dipindahkan</b></p>}
      {perOutlet && !dari && <p className="muted">Pilih Dari Kode MD untuk melihat daftar outlet.</p>}
      {perOutlet && dari && <div style={{ margin: '4px 0 12px' }}>
        <input type="search" aria-label="Cari outlet yang akan dipindahkan" placeholder="Cari nama, kode, atau alamat outlet" value={cari} onChange={e => setCari(e.target.value)} style={{ width: '100%' }} />
        {daftar === null ? <p className="muted">Memuat outlet…</p> : tampil.length === 0 ? <p className="muted">Tidak ada outlet yang cocok.</p> : <>
          <label style={{ display: 'flex', flexDirection: 'row', gap: 10, alignItems: 'center', padding: '10px 4px' }}>
            <input type="checkbox" checked={semuaTampil} onChange={centangSemua} style={{ width: 18, height: 18, minHeight: 0, padding: 0, margin: 0, flex: 'none' }} />
            <b>Pilih semua yang tampil ({tampil.length})</b><span className="muted">{pilih.length} dipilih</span></label>
          <div style={{ maxHeight: 320, overflowY: 'auto' }}>
            {tampil.map(o => <label key={o.id} style={{ display: 'flex', flexDirection: 'row', gap: 10, alignItems: 'flex-start', padding: '8px 4px', borderTop: '1px solid rgba(128,128,128,.2)', cursor: 'pointer' }}>
              <input type="checkbox" checked={pilih.includes(o.id)} onChange={() => centang(o.id)} style={{ width: 18, height: 18, minHeight: 0, padding: 0, margin: 0, flex: 'none' }} />
              <span><b>{o.name}</b><small className="muted" style={{ display: 'block' }}>{o.code} · {o.rayon ? 'R' + String(o.rayon).padStart(2, '0') : 'Tanpa rayon'}{o.address ? ' · ' + o.address : ''}</small></span></label>)}
          </div></>}
      </div>}
      <p style={{ margin: '8px 0' }}><b>{perOutlet ? '4' : '3'}. Pindahkan</b>{' '}
        <span className="muted">{!dari ? 'Pilih Dari Kode MD dulu.' : !ke ? 'Pilih Ke Kode MD dulu.' : dari === ke ? 'Asal dan tujuan tidak boleh sama.' : perOutlet && !pilih.length ? 'Centang minimal 1 outlet.' : jumlah ? 'Siap dipindahkan.' : ''}</span></p>
      {err && <p className="err" role="alert" style={{ margin: '4px 0 8px' }}>{err}</p>}
      <div className="row" style={{ margin: 0 }}>
        <button disabled={busy || !jumlah} aria-busy={busy} onClick={pindah}><Icon name="store" size={18} /> {!jumlah ? 'Pindahkan' : `Pindahkan ${jumlah} outlet`}</button>
        {!perOutlet && dari && ke && n === 0 && <span className="muted">Tidak ada outlet yang cocok.</span>}</div>
    </div>)
}
