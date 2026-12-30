'use client'
import { useEffect, useState } from 'react'
import Shell from '../../components/Shell'
import PageHead from '../../components/PageHead'
import Empty from '../../components/Empty'
import SidePanel from '../../components/ui/SidePanel'
import Pilih from '../../components/ui/Pilih'
import RentangTanggal, { labelRentang } from '../../components/ui/RentangTanggal'
import { useDialog } from '../../components/Dialog'
import { supabase } from '../../lib/supabase'
import { cachedMe } from '../../lib/auth'
import './program.css'

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const senin = (t: string) => { const d = new Date(t + 'T00:00:00'); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return iso(d) }
const waktu = (t: string) => new Date(t).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })
const status = (p: any, h: string) => h < p.dari ? 'Akan datang' : h > p.sampai ? 'Selesai' : 'Berjalan'

const selisih = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000)

function Program() {
  const dlg = useDialog(), me = cachedMe(), hari = iso(new Date())
  const bisaBuat = ['mdm', 'rmdm'].includes(me?.role)
  const [list, setList] = useState<any[] | null>(null), [cabang, setCabang] = useState<any[]>([]), [jenis, setJenis] = useState<any[]>([])
  const [tab, setTab] = useState('Berjalan'), [buka, setBuka] = useState(''), [form, setForm] = useState(false), [err, setErr] = useState('')
  const [kelola, setKelola] = useState(false)
  const [ubah, setUbah] = useState<any>(null)
  const gagal = (e: { message: string } | null) => { if (e) dlg.alert({ title: 'Gagal menyimpan', tone: 'danger', icon: 'close', message: e.message }); return !!e }

  async function load() {
    const [p, c, j] = await Promise.all([
      supabase.from('programs').select('*,program_cabang(cabang_id)').order('dari', { ascending: false }),
      supabase.from('cabang').select('id,kode,nama,alamat,rmdm_id').order('kode'),
      supabase.from('program_jenis').select('*').order('id')])
    setErr(p.error?.message || ''); setList(p.data || []); setJenis(j.data || [])
    setCabang(c.data || [])
  }
  useEffect(() => { load() }, [])
  const milik = cabang.filter(c => me?.role !== 'rmdm' || c.rmdm_id === me.id)

  async function hapus(p: any) {
    if (!(await dlg.confirm({ title: 'Hapus program?', tone: 'danger', okText: 'Hapus', message: <><b>{p.nama}</b> beserta seluruh laporannya akan dihapus.</> }))) return
    const { error } = await supabase.from('programs').delete().eq('id', p.id)
    if (!gagal(error)) load()
  }
  const tampil = (list || []).filter(p => status(p, hari) === tab)

  return <>
    <PageHead title="Program" desc="Pantau program diskon dan promosi di setiap cabang.">
      {me?.role === 'mdm' && <button className="ghost" onClick={() => setKelola(true)}>Kelola jenis</button>}
      {bisaBuat && <button onClick={() => setForm(v => !v)}>{form ? 'Tutup' : 'Buat program'}</button>}
    </PageHead>
    {err && <p className="notice bad">Data program belum bisa dimuat. Pastikan 43_migration.sql sudah dijalankan. ({err})</p>}
    {kelola && <KelolaJenis jenis={jenis} gagal={gagal} muat={load} onClose={() => setKelola(false)} />}
    {ubah && <SidePanel judul="Edit program" onClose={() => setUbah(null)}><Form key={ubah.id} awal={ubah} jenis={jenis} cabang={milik} hari={hari} gagal={gagal} selesai={() => { setUbah(null); setBuka(''); load() }} /></SidePanel>}
    {form && <Form jenis={jenis} cabang={milik} hari={hari} gagal={gagal} selesai={() => { setForm(false); load() }} />}
    <div className="seg" style={{ marginBottom: 12 }}>{['Berjalan', 'Akan datang', 'Selesai'].map(t =>
      <button key={t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>{t} ({(list || []).filter(p => status(p, hari) === t).length})</button>)}</div>
    {!list ? <p className="muted">Memuat…</p> : !tampil.length ? <Empty icon="receipt" title={`Tidak ada program ${tab.toLowerCase()}`} /> :
      tampil.map(p => {
        const j = jenis.find(x => x.id === p.jenis_id), ikut = cabang.filter(c => p.program_cabang.some((x: any) => x.cabang_id === c.id)), terbuka = buka === p.id
        const total = selisih(p.dari, p.sampai) + 1, jalan = Math.min(total, Math.max(0, selisih(p.dari, hari) + 1))
        const ket = tab === 'Berjalan' ? (p.sampai === hari ? 'Berakhir hari ini' : `Sisa ${selisih(hari, p.sampai)} hari`) : tab === 'Akan datang' ? `Mulai ${selisih(hari, p.dari)} hari lagi` : 'Selesai'
        return (
        <article className="card pg-kartu" key={p.id}>
          <header><div><h3>{p.nama}</h3><p className="muted">{p.no_surat}</p></div><span className="pg-sisa">{ket}</span></header>
          <div className="pg-periode">
            <div><b>{labelRentang(p.dari, p.sampai, '')}</b><small className="muted">Hari ke-{jalan} dari {total}</small></div>
            <div className="pg-bar" role="progressbar" aria-label="Waktu program berjalan" aria-valuemin={0} aria-valuemax={total} aria-valuenow={jalan}><i style={{ width: `${jalan / total * 100}%` }} /></div>
          </div>
          <dl>
            <div><dt>Jenis program</dt><dd>{j?.nama}</dd></div>
            <div><dt>{ikut.length} cabang mengikuti</dt><dd>{ikut.map(c => c.nama).join(', ')}</dd></div>
          </dl>
          <footer>
            <button aria-expanded={terbuka} onClick={() => setBuka(terbuka ? '' : p.id)}>{terbuka ? 'Tutup laporan' : 'Lihat laporan'}</button>
            {(me.role === 'mdm' || (me.role === 'rmdm' && p.created_by === me.id)) && <><button className="ghost" onClick={() => setUbah(p)}>Edit program</button>
              <button className="ghost pg-hapus" onClick={() => hapus(p)}>Hapus program</button></>}
          </footer>
          {terbuka && <div className="pg-detail">
            <section><h4>Sistem program</h4><Sistem teks={p.sistem} /></section>
            <section><h4>Laporan cabang</h4><Laporan p={p} tipe={j?.laporan} cabang={ikut} hari={hari} gagal={gagal} /></section>
          </div>}
        </article>) })}
  </>
}

function Form({ jenis, cabang, hari, gagal, selesai, awal }: any) {
  const [f, setF] = useState(awal ? { nama: awal.nama, no: awal.no_surat, jenis: String(awal.jenis_id), sistem: awal.sistem, dari: awal.dari, sampai: awal.sampai } : { nama: '', no: '', jenis: '', sistem: '', dari: hari, sampai: hari })
  const [pilih, setPilih] = useState<string[]>(() => (awal?.program_cabang || []).map((x: any) => x.cabang_id).filter((id: string) => cabang.some((c: any) => c.id === id))), [sibuk, setSibuk] = useState(false)
  const [cari, setCari] = useState('')
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value })
  const lengkap = f.nama.trim() && f.no.trim() && f.jenis && f.sistem.trim() && pilih.length
  const dlg = useDialog()
  async function pilihCabang(c: any) {
    if (pilih.includes(c.id)) return setPilih(x => x.filter(id => id !== c.id))
    if (await dlg.confirm({ title: 'Ikutkan cabang ini?', okText: 'Ikutkan', message: <><b>{c.kode} {c.nama}</b> akan mengikuti program ini.</> })) setPilih(x => [...x, c.id])
  }
  async function semuaCabang() {
    if (semua) return setPilih([])
    if (await dlg.confirm({ title: 'Ikutkan semua cabang?', okText: 'Ikutkan', message: <><b>{cabang.length} cabang</b> akan mengikuti program ini.</> })) setPilih(cabang.map((c: any) => c.id))
  }
  async function simpan() {
    const dilepas = cabang.filter((c: any) => awal?.program_cabang.some((x: any) => x.cabang_id === c.id) && !pilih.includes(c.id))
    if (dilepas.length && !(await dlg.confirm({ title: 'Keluarkan cabang dari program?', tone: 'danger', okText: 'Keluarkan', message: <>Outlet peserta dan laporan <b>{dilepas.map((c: any) => c.nama).join(', ')}</b> di program ini akan terhapus.</> }))) return
    setSibuk(true)
    const isian = { p_nama: f.nama, p_no: f.no, p_jenis: +f.jenis, p_sistem: f.sistem, p_dari: f.dari, p_sampai: f.sampai, p_cabang: pilih }
    const { error } = awal ? await supabase.rpc('program_ubah', { p_id: awal.id, ...isian }) : await supabase.rpc('program_buat', isian)
    setSibuk(false)
    if (!gagal(error)) selesai()
  }
  const semua = !!cabang.length && pilih.length === cabang.length
  return <section className="card pg-form">
    <div className="pg-f">Periode program<RentangTanggal label="Periode program" dari={f.dari} sampai={f.sampai} hariIni={hari} onPilih={(dari, sampai) => setF({ ...f, dari, sampai })} /></div>
    <div className="pg-dua">
      <label className="pg-f">Nama program<input value={f.nama} onChange={set('nama')} /></label>
      <label className="pg-f">Nomor surat program<input value={f.no} onChange={set('no')} /></label>
    </div>
    <div className="pg-f">
      <div className="pg-kepala"><span id="pg-cab">Cabang yang mengikuti <small className="muted">{pilih.length} dari {cabang.length} dipilih</small></span>
        <button type="button" className="ghost" onClick={semuaCabang}>{semua ? 'Kosongkan' : 'Pilih semua'}</button></div>
      {cabang.length > 8 && <input type="search" aria-label="Cari cabang" placeholder="Cari nama, kode, atau alamat cabang" value={cari} onChange={e => setCari(e.target.value)} />}
      <div className="pg-cab" role="group" aria-labelledby="pg-cab">{cabang.filter((c: any) => `${c.kode} ${c.nama} ${c.alamat}`.toLowerCase().includes(cari.trim().toLowerCase())).map((c: any) => { const on = pilih.includes(c.id); return (
        <label key={c.id} className={on ? 'on' : ''}>
          <input type="checkbox" checked={on} onChange={() => pilihCabang(c)} />
          <small>{c.kode}</small><b>{c.nama}</b><span>{c.alamat}</span>
        </label>) })}</div>
    </div>
    <div className="pg-f">Jenis program
      <Pilih aria-label="Jenis program" value={f.jenis} onChange={set('jenis')}><option value="">Pilih jenis</option>{jenis.map((j: any) => <option key={j.id} value={j.id}>{j.nama}</option>)}</Pilih>
    </div>
    <label className="pg-f">Sistem program<textarea rows={5} placeholder="Jelaskan bagaimana program berjalan" value={f.sistem} onChange={set('sistem')} /></label>
    <button className="pg-simpan" disabled={!lengkap || sibuk} onClick={simpan}>{sibuk ? 'Menyimpan…' : awal ? 'Simpan perubahan' : 'Simpan program'}</button>
  </section>
}

function KelolaJenis({ jenis, gagal, muat, onClose }: any) {
  const dlg = useDialog()
  const [baru, setBaru] = useState(''), [tipe, setTipe] = useState('bungkus'), [edit, setEdit] = useState<any>(null)
  const bentuk = (t: string) => t === 'bungkus' ? 'Jumlah mingguan' : 'Pilih outlet'
  const kosongkan = () => { setEdit(null); setBaru(''); setTipe('bungkus') }
  async function simpan() {
    const isian = { nama: baru.trim(), laporan: tipe }
    if (edit && !(await dlg.confirm({ title: 'Simpan perubahan jenis?', okText: 'Simpan', message: <><b>{edit.nama}</b> ({bentuk(edit.laporan)}) menjadi <b>{isian.nama}</b> ({bentuk(tipe)}). Berlaku juga untuk program yang sudah memakai jenis ini.</> }))) return
    const { data, error } = edit ? await supabase.from('program_jenis').update(isian).eq('id', edit.id).select() : await supabase.from('program_jenis').insert(isian).select()
    if (gagal(error)) return
    if (!data?.length) return void gagal({ message: 'Tidak ada yang berubah. Pastikan 45_migration.sql sudah dijalankan.' })
    kosongkan(); muat()
  }
  async function hapus(j: any) {
    if (!(await dlg.confirm({ title: 'Hapus jenis program?', tone: 'danger', okText: 'Hapus', message: <><b>{j.nama}</b> akan dihapus dari pilihan jenis program.</> }))) return
    const { data, error } = await supabase.from('program_jenis').delete().eq('id', j.id).select()
    if (gagal(error?.code === '23503' ? { message: 'Jenis ini masih dipakai program. Ubah jenis program tersebut atau hapus programnya dulu.' } : error)) return
    if (!data?.length) return void gagal({ message: 'Jenis belum terhapus. Pastikan 45_migration.sql sudah dijalankan.' })
    if (edit?.id === j.id) kosongkan()
    muat()
  }
  return <SidePanel judul="Kelola jenis program" onClose={onClose}>
    <div className="formstack">
      <label className="fld"><span className="label">{edit ? `Ubah nama jenis "${edit.nama}"` : 'Nama jenis program'}</span><input value={baru} onChange={e => setBaru(e.target.value)} /></label>
      <label className="fld"><span className="label">Bentuk laporan</span><Pilih value={tipe} onChange={e => setTipe(e.target.value)}><option value="bungkus">Laporan jumlah mingguan</option><option value="branding">Laporan pilih outlet</option></Pilih></label>
    </div>
    <div className="row" style={{ justifyContent: 'flex-end' }}>
      {edit && <button className="ghost" onClick={kosongkan}>Batal</button>}
      <button disabled={!baru.trim()} onClick={simpan}>{edit ? 'Simpan perubahan' : 'Tambah jenis'}</button>
    </div>
    <h4>Jenis yang tersedia</h4>
    <ul className="pg-daftar">{jenis.map((j: any) => <li key={j.id}>
      <span><b>{j.nama}</b><small className="muted">{bentuk(j.laporan)}</small></span>
      <button className="ghost" aria-label={`Edit ${j.nama}`} onClick={() => { setEdit(j); setBaru(j.nama); setTipe(j.laporan) }}>Edit</button>
      <button className="ghost pg-merah" aria-label={`Hapus ${j.nama}`} onClick={() => hapus(j)}>Hapus</button>
    </li>)}</ul>
  </SidePanel>
}

function PilihOutlet({ cid, outlets, onClose, onTambah }: any) {
  const [fls, setFls] = useState<any[]>([]), [md, setMd] = useState(''), [rayon, setRayon] = useState(''), [q, setQ] = useState('')
  const [pilih, setPilih] = useState<number[]>([]), [sibuk, setSibuk] = useState(false)
  useEffect(() => { supabase.from('profiles').select('user_id,nama').eq('role', 'frontliner').eq('cabang_id', cid).order('user_id').then(({ data }) => setFls(data || [])) }, [cid])
  const namaMd = (k: string) => fls.find(f => f.user_id === k)?.nama || k || 'Tanpa frontliner'
  const kodeMd = Array.from(new Set<string>(outlets.map((o: any) => o.kode_md).filter(Boolean))).sort()
  const milik = outlets.filter((o: any) => !md || o.kode_md === md)
  const daftarRayon = Array.from(new Set<number>(milik.map((o: any) => o.rayon).filter((r: any) => r != null))).sort((a, b) => a - b)
  const k = q.trim().toLowerCase()
  const hasil = milik.filter((o: any) => (!rayon || String(o.rayon) === rayon) && (!k || `${o.name} ${o.code} ${o.address || ''}`.toLowerCase().includes(k)))
  return <SidePanel judul="Tambah outlet peserta" onClose={onClose}>
    <div className="formstack">
      <label className="fld"><span className="label">Frontliner</span><Pilih value={md} onChange={e => { setMd(e.target.value); setRayon('') }}><option value="">Semua frontliner</option>{kodeMd.map(x => <option key={x} value={x}>{namaMd(x) === x ? x : `${x} · ${namaMd(x)}`}</option>)}</Pilih></label>
      <label className="fld"><span className="label">Rayon</span><Pilih value={rayon} onChange={e => setRayon(e.target.value)}><option value="">Semua rayon</option>{daftarRayon.map(r => <option key={r} value={r}>Rayon {r}</option>)}</Pilih></label>
      <label className="fld"><span className="label">Nama, alamat, atau kode outlet</span><input type="search" value={q} onChange={e => setQ(e.target.value)} /></label>
    </div>
    <p className="muted">{hasil.length} outlet ditemukan{hasil.length > 100 && ', 100 pertama ditampilkan. Persempit dengan filter.'}</p>
    <div className="pg-out">{hasil.slice(0, 100).map((o: any) => { const on = pilih.includes(o.id); return (
      <label key={o.id} className={on ? 'on' : ''}>
        <input type="checkbox" checked={on} onChange={() => setPilih(on ? pilih.filter(x => x !== o.id) : [...pilih, o.id])} />
        <span><b>{o.name}</b><small>{o.code}{o.rayon != null && `, rayon ${o.rayon}`}{!md && `, ${namaMd(o.kode_md)}`}</small><span>{o.address || 'Alamat belum diisi'}</span></span>
      </label>) })}</div>
    <div className="pg-kaki"><button disabled={!pilih.length || sibuk} onClick={async () => { setSibuk(true); await onTambah(pilih); setSibuk(false) }}>{pilih.length ? `Tambah ${pilih.length} outlet` : 'Pilih outlet dulu'}</button></div>
  </SidePanel>
}

function Laporan({ p, tipe, cabang, hari, gagal }: any) {
  const dlg = useDialog()
  const [cid, setCid] = useState<string>(cabang[0]?.id || '')
  const [outlets, setOutlets] = useState<any[]>([]), [ikut, setIkut] = useState<any[]>([]), [lap, setLap] = useState<any[]>([])
  const [panel, setPanel] = useState(false)
  const berjalan = status(p, hari) === 'Berjalan'
  // Minggu ke berapa mengikuti tanggal pengisian: tgl 1–7 = minggu 1, 8–14 = minggu 2, dan seterusnya.
  const ke = (t: string) => Math.ceil(+t.slice(8, 10) / 7)
  const bulan: string[] = []
  for (let y = +p.dari.slice(0, 4), m = +p.dari.slice(5, 7); `${y}-${String(m).padStart(2, '0')}` <= p.sampai.slice(0, 7); m === 12 ? (y++, m = 1) : m++) bulan.push(`${y}-${String(m).padStart(2, '0')}`)
  const namaBulan = (b: string) => new Date(b + '-01T00:00:00').toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })
  const [bln, setBln] = useState(() => bulan.includes(hari.slice(0, 7)) ? hari.slice(0, 7) : hari < p.dari ? bulan[0] : bulan[bulan.length - 1])
  const hariBulan = new Date(+bln.slice(0, 4), +bln.slice(5, 7), 0).getDate()
  const kolom = Array.from({ length: Math.ceil(hariBulan / 7) }, (_, i) => i + 1)
  const mingguKini = berjalan && bln === hari.slice(0, 7) ? ke(hari) : 0
  const sel = `${bln}-${String((mingguKini - 1) * 7 + 1).padStart(2, '0')}`   // kunci simpan minggu berjalan
  async function muat() {
    const [a, b] = await Promise.all([
      supabase.from('program_outlet').select('outlet_id,created_at,outlets(name,code)').eq('program_id', p.id).eq('cabang_id', cid).order('created_at'),
      supabase.from('program_laporan').select('*').eq('program_id', p.id).eq('cabang_id', cid)])
    setIkut(a.data || []); setLap(b.data || [])
  }
  useEffect(() => {
    let batal = false
    ;(async () => {
      const semua: any[] = []
      for (let i = 0; ; i += 1000) {
        const { data } = await supabase.from('outlets').select('id,name,address,code,kode_md,rayon').eq('cabang_id', cid).order('name').range(i, i + 999)
        semua.push(...(data || [])); if (!data || data.length < 1000) break
      }
      if (!batal) setOutlets(semua)
    })()
    setOutlets([]); setIkut([]); setLap([]); muat()
    return () => { batal = true }
  }, [cid])   // eslint-disable-line react-hooks/exhaustive-deps

  const kunci = { program_id: p.id, cabang_id: cid }
  async function tambah(ids: number[]) { const { error } = await supabase.from('program_outlet').insert(ids.map(outlet_id => ({ ...kunci, outlet_id }))); if (!gagal(error)) { setPanel(false); muat() } }
  async function lepas(id: number) { const { error } = await supabase.from('program_outlet').delete().eq('program_id', p.id).eq('outlet_id', id); if (!gagal(error)) muat() }
  async function isi(id: number, v: string, lama?: number) {
    if (v === '' || +v === lama) return
    const { error } = await supabase.from('program_laporan').upsert({ ...kunci, outlet_id: id, minggu: sel, jumlah: Math.floor(+v) }, { onConflict: 'program_id,outlet_id,minggu' })
    if (!gagal(error)) muat()
  }
  const bungkus = tipe === 'bungkus'
  const lapBulan = lap.filter(l => l.minggu.startsWith(bln))
  const jumlah = (rows: any[]) => rows.reduce((n, l) => n + l.jumlah, 0)
  async function klikLepas(id: number) {
    if (!lap.some(l => l.outlet_id === id) || await dlg.confirm({ title: 'Lepas outlet?', tone: 'danger', okText: 'Lepas', message: 'Laporan outlet ini ikut terhapus.' })) lepas(id)
  }

  return <div className="pg-lap">
    <div className="pg-alat">
      <Pilih aria-label="Cabang" value={cid} onChange={e => setCid(e.target.value)}>{cabang.map((c: any) => <option key={c.id} value={c.id}>{c.kode} {c.nama}</option>)}</Pilih>
      {bungkus && <Pilih aria-label="Bulan" value={bln} onChange={e => setBln(e.target.value)}>{bulan.map(b => <option key={b} value={b}>{namaBulan(b)}</option>)}</Pilih>}
      <button type="button" className="pg-tambah" onClick={() => setPanel(true)}>Tambah outlet peserta</button>
    </div>
    {panel && <PilihOutlet cid={cid} outlets={outlets.filter(o => !ikut.some(x => x.outlet_id === o.id))} onClose={() => setPanel(false)} onTambah={tambah} />}
    <div className="pg-angka">
      <div><b>{ikut.length}</b><small>Outlet ikut</small></div>
      {bungkus && <><div><b>{jumlah(lapBulan)}</b><small>Bungkus {namaBulan(bln)}</small></div><div><b>{jumlah(lap)}</b><small>Total selama program</small></div></>}
    </div>
    {bungkus && !!mingguKini && <p className="muted">Pengisian hari ini masuk ke Minggu {mingguKini}.</p>}
    {!ikut.length ? <Empty icon="receipt" title="Belum ada outlet peserta" /> :
      <table className="rc"><thead><tr><th>Outlet</th>{bungkus ? <>{kolom.map(n => <th key={n}>Minggu {n}</th>)}<th>Total</th></> : <th>Ditambahkan</th>}<th><span className="sr-only">Aksi</span></th></tr></thead>
        <tbody>{ikut.map(x => { const milik = lapBulan.filter(l => l.outlet_id === x.outlet_id); return (
          <tr key={x.outlet_id}>
            <td><b>{x.outlets?.name}</b><br /><small className="muted">{x.outlets?.code}</small></td>
            {bungkus ? <>{kolom.map(n => {
              const isiMg = milik.filter(l => ke(l.minggu) === n), l = isiMg.find(l => l.minggu === sel)
              const akhir = isiMg.map(l => l.updated_at).sort().pop()
              return <td key={n}>
                {n === mingguKini ? <input className="pg-jml" key={`${sel}-${l?.updated_at}`} type="number" min={0} inputMode="numeric" aria-label={`Minggu ${n}, ${x.outlets?.name}`} placeholder="0" defaultValue={l?.jumlah ?? ''} onBlur={e => isi(x.outlet_id, e.target.value, l?.jumlah)} />
                  : <span className={isiMg.length ? '' : 'muted'}>{isiMg.length ? jumlah(isiMg) : '–'}</span>}
                {akhir && <small className="pg-waktu">{waktu(akhir)}</small>}
              </td> })}<td><b>{jumlah(milik)}</b></td></>
              : <td>{waktu(x.created_at)}</td>}
            <td><button className="ghost" onClick={() => klikLepas(x.outlet_id)}>Lepas</button></td>
          </tr>) })}</tbody></table>}
  </div>
}

// Baris berbentuk "35 bungkus mendapatkan ..." ditampilkan sebagai daftar hadiah; baris lain tetap teks biasa.
function Sistem({ teks }: { teks: string }) {
  return <ul className="pg-sistem">{teks.split('\n').map(t => t.trim().replace(/^[-•*]\s*/, '')).filter(Boolean).map((t, i) => {
    const m = t.match(/^(\d[\d.]*)\s*bungkus.*?mendapat\w*\s+(.+)$/i)
    return m ? <li key={i} className="hadiah"><b>{m[1]} bungkus</b><span>{m[2]}</span></li> : <li key={i}>{t}</li>
  })}</ul>
}

export default function Page() { return <Shell roles={['mdm', 'rmdm', 'mds', 'tl', 'kormot']}><Program /></Shell> }
