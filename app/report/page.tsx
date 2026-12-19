'use client'
import { useEffect, useState } from 'react'
import Shell from '../../components/Shell'
import PageHead from '../../components/PageHead'
import { supabase } from '../../lib/supabase'
import Icon from '../../components/Icon'
import { friendly } from '../../lib/friendly'
import PintasanTanggal from '../../components/ui/Pintasan'
import { day, jam, hari, dt, dur, fetchAll } from '../../lib/rekap'
import { rekapPeriode, SEL_REPORT as SEL, type RekapPeriode } from '../../lib/rekap-periode'
import RekapFrontliner from '../../components/report/RekapFrontliner'

const up = (s: any) => (s ? String(s).toUpperCase() : '')

function Report() {
  const [fl, setFl] = useState<any[]>([])
  const [sel, setSel] = useState('')
  const [cab, setCab] = useState('')
  const [cabs, setCabs] = useState<any[]>([])
  const [role, setRole] = useState('')
  const [proj, setProj] = useState('')
  const [projs, setProjs] = useState<any[]>([])
  const [from, setFrom] = useState(() => day(new Date()).slice(0, 8) + '01')
  const [to, setTo] = useState(() => day(new Date()))
  const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false); const [aktif, setAktif] = useState<'' | 'kunjungan' | 'selling' | 'stok'>('')   // tombol yang sedang berjalan: hanya ini yang berputar
  useEffect(() => {
    supabase.from('profiles').select('id,user_id,nama,cabang_id,project_id').eq('role', 'frontliner').order('user_id').then(({ data }) => setFl(data || []))
    supabase.from('cabang').select('id,kode,nama').order('kode').then(({ data }) => setCabs(data || []))
    supabase.from('projects').select('id,name,cabang_id').order('name').then(({ data }) => setProjs(data || []))
    supabase.auth.getUser().then(async ({ data }) => { const { data: p } = await supabase.from('profiles').select('role').eq('id', data.user!.id).single(); setRole(p?.role || '') })
  }, [])
  const [rk, setRk] = useState<RekapPeriode | null>(null); const [rkMsg, setRkMsg] = useState('')   // rekap frontliner terpilih (tampil di bawah tombol download)
  const multi = ['mdm', 'rmdm'].includes(role)   // MDM/RMDM boleh memilih cabang; kosong = semua cabang dalam wewenangnya

  const nmProj = () => (proj ? '_' + String(projs.find(p => p.id === proj)?.name || 'project').replace(/[^A-Za-z0-9]+/g, '_').slice(0, 30) : '')
  const flOpsi = fl.filter(x => (!cab || x.cabang_id === cab) && (!proj || x.project_id === proj))
  const projOpsi = projs.filter(p => !cab || p.cabang_id === cab)

  // Stok pembawaan per hari: dibawa, terjual, sisa (mengikuti hak akses akun dan filter di atas)
  async function unduhStok() {
    if (!from || !to || from > to) return setMsg('Rentang tanggal tidak valid.')
    if ((+new Date(to) - +new Date(from)) / 864e5 > 92) return setMsg('Maksimal rentang 92 hari.')
    setBusy(true); setAktif('stok'); setMsg('Mengambil data stok…')
    try {
      const data = await fetchAll((a, b) => supabase.rpc('stok_laporan', { p_from: from, p_to: to, p_cabang: cab || null, p_frontliner: sel || null }).range(a, b) as any)
      const { data: pr } = await supabase.from('products').select('id,product,sku_code,brand')
      const P = Object.fromEntries((pr || []).map(x => [x.id, x])), F = Object.fromEntries(fl.map(x => [x.id, x]))
      const rows = data.filter(r => !proj || F[r.frontliner_id]?.project_id === proj).sort((a, b) => (a.tanggal + (F[a.frontliner_id]?.user_id || '')).localeCompare(b.tanggal + (F[b.frontliner_id]?.user_id || ''))).map(r => {
        const f = F[r.frontliner_id] || {}, p = P[r.product_id] || {}
        return { Tanggal: r.tanggal, Project: projs.find(x => x.id === f.project_id)?.name || '', Area: up(cabs.find(c => c.id === f.cabang_id)?.nama), 'ID Frontliner': f.user_id || '', 'Frontliner Name': f.nama || '',
          'SKU Code': p.sku_code || '', Product: p.product || '', Brand: p.brand || '', Dibawa: r.dibawa, Terjual: r.terjual, Sisa: r.dibawa - r.terjual }
      })
      if (!rows.length) { setBusy(false); return setMsg('Tidak ada data stok pada rentang ini.') }
      const { unduhXlsx } = await import('../../lib/excel')
      await unduhXlsx(`STOK_PEMBAWAAN${cab ? '_' + cabs.find(c => c.id === cab)?.kode : ''}${nmProj()}_${from}_${to}.xlsx`, 'STOK', rows)
      setMsg(`Selesai: ${rows.length} baris diunduh.`)
    } catch (e: any) { setMsg(friendly(e, 'Gagal mengambil data stok')) }
    setBusy(false)
  }

  // Kunjungan sesuai filter (frontliner, cabang, project, rentang tanggal lokal cabang). Dipakai Excel dan rekap di bawahnya.
  async function ambilVisits() {
    // Batas diperlebar agar mencakup semua zona waktu (WIT paling awal, WIB paling akhir); lalu disaring per tanggal lokal cabangnya.
    const start = `${from}T00:00:00+09:00`, end = `${to}T23:59:59.999+07:00`
    const members = fl.filter(x => x.project_id === proj).map(x => x.id)
    const vsAll = await fetchAll((a, b) => {
      let q = supabase.from('visits').select(SEL).gte('checkin_at', start).lte('checkin_at', end).order('checkin_at').range(a, b)
      if (sel) q = q.eq('frontliner_id', sel)
      if (cab) q = q.eq('cabang_id', cab)
      // Project: kunjungan yang tercatat di project itu, ditambah kunjungan lama (sebelum fitur project) milik anggotanya
      if (proj) q = q.or(members.length ? `project_id.eq.${proj},and(project_id.is.null,frontliner_id.in.(${members.join(',')}))` : `project_id.eq.${proj}`)
      return q
    })
    return vsAll.filter(v => { const d = day(v.checkin_at, v.cabang?.tz || 'Asia/Jakarta'); return d >= from && d <= to })
  }
  // Rekap muncul otomatis setelah frontliner dan rentang tanggal valid dipilih.
  useEffect(() => {
    setRk(null); setRkMsg('')
    if (!sel) return
    if (!from || !to || from > to) return setRkMsg('Rentang tanggal tidak valid.')
    if ((+new Date(to) - +new Date(from)) / 864e5 > 92) return setRkMsg('Maksimal rentang 92 hari.')
    let batal = false; setRkMsg('Menghitung rekap…')
    ambilVisits().then(vs => { if (!batal) { setRk(rekapPeriode(vs)); setRkMsg('') } }).catch(e => { if (!batal) setRkMsg(friendly(e, 'Gagal menghitung rekap')) })
    return () => { batal = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sel, cab, proj, from, to, fl])

  async function unduh(jenis: 'kunjungan' | 'selling') {
    if (!from || !to || from > to) return setMsg('Rentang tanggal tidak valid.')
    if ((+new Date(to) - +new Date(from)) / 864e5 > 92) return setMsg('Maksimal rentang 92 hari.')
    setBusy(true); setAktif(jenis); setMsg('Mengambil data…')
    try {
      const vs = await ambilVisits()
      const ids = [...new Set(vs.map(v => v.fl?.atasan_id).filter(Boolean))]
      const { data: at } = ids.length ? await supabase.from('profiles').select('id,user_id,nama').in('id', ids) : { data: [] as any[] }
      const atasan = Object.fromEntries((at || []).map(x => [x.id, x]))
      const rows: any[] = []
      for (const v of vs) {
        const o = v.outlets || {}, a = atasan[v.fl?.atasan_id] || {}, area = up(v.cabang?.nama), ci = v.checkin_at, co = v.checkout_at, tz = v.cabang?.tz || 'Asia/Jakarta'
        const proj = v.project?.name || v.fl?.project?.name || `TASKFORCE BEVERAGE ${area}`   // nama dari halaman Project
        if (jenis === 'kunjungan') rows.push({ 'Checkin Date': day(ci, tz), 'Checkin Time': jam(ci, tz), 'Checkin Day': hari(ci, tz), 'Checkout Date': co ? day(co, tz) : '', 'Checkout Time': co ? jam(co, tz) : '',
          Project: proj, 'ID Teamleader': a.user_id || '', 'Teamleader Name': a.nama || '', 'ID Frontliner': v.fl?.user_id, 'Frontliner Name': v.fl?.nama, Position: 'TF', Area: area,
          'Oultet ID': o.ext_id || '', 'Oultet Code': o.code, 'Oulte Name': o.name, 'Oulte Address': o.address, Province: up(o.province_name), City: up(o.city_name), District: up(o.district), Village: up(o.village),
          Category: o.category || '', Account: o.account || '', Duration: dur(ci, co), 'Effective Call': v.effective ? 'Yes' : 'No', 'Dashboard Checkout': '',
          'Outlet Created at': o.created_at ? dt(o.created_at, tz) : '', Penjualan: v.sales.reduce((s: number, x: any) => s + Number(x.value), 0) || '' })
        else for (const s of v.sales) { const p = s.products || {}
          rows.push({ 'Checkin Date': day(ci, tz), 'Checkin Time': jam(ci, tz), 'Checkin Day': hari(ci, tz), 'Checkout Date': co ? day(co, tz) : '', 'Checkout Time': co ? jam(co, tz) : '', Duration: dur(ci, co),
            Project: proj, 'ID Teamleader': a.user_id || '', 'Teamleader Name': a.nama || '', 'ID Frontliner': v.fl?.user_id, 'Frontliner Name': v.fl?.nama, Position: 'TF', Area: area,
            'Oultet ID': o.ext_id || '', 'Oultet Code': o.code, 'Oulte Name': o.name, 'Oulte Address': o.address, Province: up(o.province_name), City: up(o.city_name), District: up(o.district), Village: up(o.village),
            Category: o.category || '', Account: o.account || '', 'SKU Code': p.sku_code || '', Product: p.product, Description: `${String(p.product).replace(/ /g, '-')}-${p.product}`, Brand: p.brand || '',
            'Category Product': p.category_product || '', Price: Number(s.price), 'Total (Pcs)': s.qty, Value: Number(s.value), Images: '' }) }
      }
      if (!rows.length) { setBusy(false); return setMsg('Tidak ada data pada rentang ini.') }
      const { unduhXlsx } = await import('../../lib/excel')
      await unduhXlsx(`${jenis === 'kunjungan' ? 'CHECKIN_KUNJUNGAN' : 'SELLING_PENJUALAN'}${cab ? '_' + cabs.find(c => c.id === cab)?.kode : ''}${nmProj()}_${from}_${to}.xlsx`, jenis === 'kunjungan' ? 'CHECKIN' : 'SELLING', rows)
      setMsg(`Selesai: ${rows.length} baris diunduh.`)
    } catch (e: any) { setMsg(friendly(e, 'Gagal mengambil data')) }
    setBusy(false)
  }
  return (<>
    <PageHead title="Report" desc="Unduh laporan kunjungan, penjualan, dan stok pembawaan ke Excel." />
    <div className="card">
      <div className="rp-grid">
        {multi && <label className="fld"><span className="label">Cabang</span>
          <select value={cab} onChange={e => { const c = e.target.value; setCab(c); setSel(''); if (proj && c && projs.find(p => p.id === proj)?.cabang_id !== c) setProj('') }}><option value="">Semua cabang</option>{cabs.map(c => <option key={c.id} value={c.id}>{c.kode} · {c.nama}</option>)}</select></label>}
        <label className="fld"><span className="label">Project</span>
          <select value={proj} onChange={e => { setProj(e.target.value); setSel('') }}><option value="">Semua project</option>{projOpsi.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
        <label className="fld"><span className="label">Frontliner</span>
          <select value={sel} onChange={e => setSel(e.target.value)}><option value="">Semua frontliner</option>{flOpsi.map(x => <option key={x.id} value={x.id}>{x.user_id} · {x.nama}</option>)}</select></label>
      </div>
      <div className="rp-grid rp-waktu">
        <div className="fld"><span className="label">Periode</span><PintasanTanggal dari={from} sampai={to} onPilih={(a, b) => { setFrom(a); setTo(b) }} /></div>
        <label className="fld"><span className="label">Dari tanggal</span><input type="date" value={from} onChange={e => setFrom(e.target.value)} /></label>
        <label className="fld"><span className="label">Sampai tanggal</span><input type="date" value={to} onChange={e => setTo(e.target.value)} /></label>
      </div>
      <div className="row rp-aksi" style={{ margin: 0 }}>
        <button disabled={busy} aria-busy={busy && aktif === 'kunjungan'} onClick={() => unduh('kunjungan')}><Icon name="download" size={18} /> Download Kunjungan (Check-in)</button>
        <button disabled={busy} aria-busy={busy && aktif === 'selling'} onClick={() => unduh('selling')}><Icon name="download" size={18} /> Download Selling (Penjualan)</button>
        <button className="ghost" disabled={busy} aria-busy={busy && aktif === 'stok'} onClick={unduhStok}><Icon name="download" size={18} /> Download Stok Pembawaan</button></div>
      {msg && <p className={msg.startsWith('Selesai') || msg.endsWith('…') ? 'muted' : 'err'} role="status">{msg}</p>}
    </div>
    {rkMsg && <p className={rkMsg.endsWith('…') ? 'muted' : 'err'} role="status">{rkMsg}</p>}
    {rk && sel && <RekapFrontliner judul={fl.find(x => x.id === sel)?.nama || 'frontliner'} rk={rk} />}
    {!sel && <p className="muted">Pilih satu frontliner untuk melihat rekap Call, OC, EC per produk, qty, value, dan outlet yang bertransaksi di bawah tombol download.</p>}
    <p className="muted">Kolom mengikuti contoh file CHECKIN dan SELLING. Tanggal dan jam mengikuti zona waktu cabang (WIB/WITA/WIT). Rentang tanggal wajib. Cabang, project, dan frontliner yang dikosongkan berarti semua. Jika project dipilih, daftar frontliner dan datanya hanya yang masuk project itu. Kolom Project berisi nama dari halaman Project.</p>
  </>)
}
export default function Page() { return <Shell roles={['mds', 'mdm', 'rmdm', 'tl', 'kormot']}><Report /></Shell> }
