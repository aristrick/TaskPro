'use client'
import { useEffect, useMemo, useState } from 'react'
import { SkelRows } from '../../components/Loaders'
import TipBantuan from '../../components/ui/TipBantuan'
import Shell from '../../components/Shell'
import Icon from '../../components/Icon'
import { supabase } from '../../lib/supabase'
import { useDialog } from '../../components/Dialog'
import PageHead from '../../components/PageHead'
import Empty from '../../components/Empty'
import ProjectRow, { type Fl, type Prod, type Proj } from '../../components/project/ProjectRow'
import ProjectDialog, { type Awal, type Kirim } from '../../components/project/ProjectDialog'
import { inisial } from '../../components/mds/AkunCard'
import { biayaDariDb, periodeIni, totalBiayaProject, type BiayaDb } from '../../lib/project'

type Cab = { id: string; kode: string; nama: string }
type ProjC = Proj & { cabang_id: string }
type Biaya = BiayaDb & { project_id: string }
type Buka = { proj: Proj | null; omzet: Record<string, number> | null }

// Project = nama yang tampil di kolom "Project" pada Excel Kunjungan dan Selling. Satu SDM (frontliner) hanya di satu project.
// Daftar hanya menampilkan nama project; seluruh keterangan (SDM, biaya, produk, fokus) ada di popup saat project diklik.
function Project() {
  const dlg = useDialog()
  const [cabang, setCabang] = useState<Cab[]>([])
  const [cid, setCid] = useState('')
  const [projects, setProjects] = useState<ProjC[]>([])
  const [fls, setFls] = useState<Fl[]>([])
  const [katalog, setKatalog] = useState<Prod[]>([])
  const [focus, setFocus] = useState<{ project_id: string; product_id: string }[]>([])
  const [pprod, setPprod] = useState<{ project_id: string; product_id: string; urutan?: number | null }[]>([])
  const [biaya, setBiaya] = useState<Biaya[]>([])
  const [ready, setReady] = useState(false)
  const [siap, setSiap] = useState(true)           // false bila migrasi 26 atau 27 belum dijalankan
  const [buka, setBuka] = useState<Buka | null>(null)
  const [ok, setOk] = useState('')
  const [err, setErr] = useState('')

  async function load() {
    const [{ data: p }, { data: f }, { data: pr }, { data: fo }, { data: pp, error: e26 }, { data: bi, error: e27 }] = await Promise.all([
      supabase.from('projects').select('id,name,cabang_id').order('name'),
      supabase.from('profiles').select('id,user_id,nama,cabang_id,project_id').eq('role', 'frontliner').order('user_id'),
      supabase.from('products').select('id,product,brand,category_product,price,active').order('product'),
      supabase.from('project_focus').select('project_id,product_id'),
      supabase.from('project_products').select('project_id,product_id,urutan').order('urutan', { ascending: true }),
      supabase.from('project_biaya_bulanan').select('project_id,periode,hari_kerja,gaji,uang_bensin,uang_makan,sewa_motor,insentif')])
    // Migrasi 28 (urutan produk) belum dijalankan: baca ulang tanpa kolom urutan agar halaman tetap jalan (urutan = abjad).
    let rows: { project_id: string; product_id: string; urutan?: number | null }[] | null = pp, galat26 = e26
    if (e26) { const r = await supabase.from('project_products').select('project_id,product_id'); if (!r.error) { rows = r.data; galat26 = null } }
    setSiap(!galat26 && !e27)
    setProjects(p || []); setFls(f || []); setKatalog(pr || []); setFocus(fo || []); setPprod(rows || []); setBiaya(bi || []); setReady(true)
  }
  useEffect(() => {
    supabase.from('cabang').select('id,kode,nama').order('kode').then(({ data }) => { setCabang(data || []); if (data?.length) setCid(data[0].id) })
    load()
  }, [])

  const cab = cabang.find(c => c.id === cid)
  const inCab = projects.filter(p => p.cabang_id === cid)
  const flCab = fls.filter(f => f.cabang_id === cid)
  const free = flCab.filter(f => !f.project_id)
  const produkLain = useMemo(() => { const m: Record<string, string[]> = {}; for (const x of pprod) (m[x.project_id] ||= []).push(x.product_id); return m }, [pprod])
  const totalProject = (id: string) => totalBiayaProject(biaya.find(b => b.project_id === id), flCab.filter(f => f.project_id === id).length)

  // Popup terbuka setelah omzet per SDM dimuat (untuk cost ratio). Gagal memuat bukan alasan menahan popup.
  async function bukaProject(p: Proj | null) {
    setOk(''); setErr('')
    let omzet: Record<string, number> | null = null
    if (p) {
      const { data, error } = await supabase.rpc('project_cost_ratio_bulan', { p_project: p.id })
      if (!error) omzet = Object.fromEntries((data || []).map((x: { frontliner_id: string; omzet: number | string }) => [x.frontliner_id, Number(x.omzet) || 0]))
    }
    setBuka({ proj: p, omzet })
  }
  const awal = (p: Proj | null): Awal => {
    const bp = p ? biaya.find(b => b.project_id === p.id) : undefined
    return { nama: p?.name || '', sdm: p ? flCab.filter(f => f.project_id === p.id).map(f => f.id) : [],
      produk: p ? pprod.filter(x => x.project_id === p.id).sort((a, b) => (a.urutan ?? 0) - (b.urutan ?? 0) || (katalog.find(k => k.id === a.product_id)?.product || '').localeCompare(katalog.find(k => k.id === b.product_id)?.product || '')).map(x => x.product_id) : [], fokus: p ? focus.filter(x => x.project_id === p.id).map(x => x.product_id) : [],
      periode: bp?.periode ? String(bp.periode).slice(0, 7) : periodeIni(), hari: bp && bp.hari_kerja != null ? String(bp.hari_kerja) : '', biaya: biayaDariDb(bp) }
  }

  async function simpan(p: Proj | null, k: Kirim): Promise<string | null> {
    const { error } = await supabase.rpc('project_simpan', { p_project: p?.id ?? null, p_cabang: cid, ...k })
    if (error) return error.message
    await load(); setBuka(null); setOk(p ? `Project "${k.p_name}" disimpan.` : `Project "${k.p_name}" dibuat.`)
    return null
  }
  async function hapus(p: Proj) {
    if (!(await dlg.confirm({ title: 'Hapus project?', tone: 'danger', okText: 'Hapus', message: <><b>{p.name}</b> akan dihapus, semua SDM dilepas, dan biaya SDM di project ini ikut terhapus.</> }))) return
    const { error } = await supabase.from('projects').delete().eq('id', p.id)
    if (error) return void dlg.alert({ title: 'Project tidak bisa dihapus', tone: 'danger', icon: 'close',
      message: error.code === '23503' ? 'Project ini sudah tercatat pada data kunjungan. Ganti namanya saja (buka project, ubah nama) agar riwayat tetap utuh.' : error.message })
    setBuka(null); await load(); setOk(`Project "${p.name}" dihapus.`)
  }

  return (<>
    <PageHead title="Project" desc="Buat project, tentukan SDM, biaya, dan produknya. Klik nama project untuk melihat semua keterangannya.">
      {cabang.length > 1 && <label className="fld-inline cabpick"><span className="label">Cabang</span>
        <select value={cid} onChange={e => setCid(e.target.value)}>{cabang.map(c => <option key={c.id} value={c.id}>{c.kode} {c.nama}</option>)}</select></label>}
      <button onClick={() => bukaProject(null)} disabled={!cid || !siap}><Icon name="plus" size={18} /> Buat project</button>
    </PageHead>
    <TipBantuan id="project" judul="Bagaimana project bekerja?"><ul>
        <li>Nama project dipakai untuk kolom <b>Project</b> pada Excel Kunjungan dan Selling.</li>
        <li>Satu SDM hanya bisa di <b>satu project</b>, dan hanya SDM dari cabang yang sama. Untuk memindahkan, keluarkan dulu dari project asalnya.</li>
        <li>Tiap project punya <b>daftar produk sendiri</b> yang dipilih dari katalog MDM/RMDM. SDM hanya bisa menjual produk project-nya.</li>
        <li><b>Biaya diisi per project</b>: gaji dan sewa motor dikalikan jumlah SDM; uang bensin dan uang makan dikalikan jumlah SDM dan hari kerja; insentif adalah total project. Hanya terlihat oleh MDS, RMDM, dan MDM, dan dari situ dihitung <b>cost ratio</b> per SDM.</li>
        <li>Project dan fokus dicatat saat transaksi, jadi riwayat lama tidak berubah jika SDM pindah project atau fokus diganti.</li>
      </ul></TipBantuan>

    {!siap && <section className="warnbox" role="alert"><h4><Icon name="alert" size={18} /> Database belum diperbarui</h4>
      <p style={{ margin: 0 }}>Fitur produk dan biaya per project butuh <b>26_migration.sql</b> lalu <b>27_migration.sql</b>. Jalankan yang belum di Supabase &gt; SQL Editor, lalu muat ulang halaman ini.</p></section>}
    {ok && <div className="notice ok" role="status"><Icon name="check" size={16} /> {ok}</div>}
    {err && <p className="err" role="alert">{err}</p>}

    {!ready && <SkelRows n={3} />}
    {ready && cid && inCab.length === 0 && <Empty icon="folder" title="Belum ada project di cabang ini">Klik <b>Buat project</b>, isi nama, SDM, biaya, dan produknya, lalu konfirmasi.</Empty>}
    {inCab.length > 0 && <ul className="projlist2" aria-label={`Project cabang ${cab?.kode || ''}`}>{inCab.map(p => <ProjectRow key={p.id} p={p}
      sdm={flCab.filter(f => f.project_id === p.id).length} produk={(produkLain[p.id] || []).length} fokus={focus.filter(x => x.project_id === p.id).length}
      totalBiaya={totalProject(p.id)} onBuka={() => bukaProject(p)} />)}</ul>}

    {cid && free.length > 0 && <section className="warnbox" aria-label="Frontliner belum masuk project">
      <h4><Icon name="alert" size={18} /> {free.length} frontliner belum masuk project</h4>
      <ul className="lrows">{free.map(f => <li className="lrow" key={f.id}><span className="lrow-ic" aria-hidden="true">{inisial(f.nama)}</span><span className="lrow-tx"><b>{f.nama}</b><small>{f.user_id}</small></span></li>)}</ul>
      <p>Kolom Project di Excel untuk frontliner ini berisi nama default (TASKFORCE BEVERAGE + nama cabang), dan mereka masih bisa menjual semua produk aktif. Masukkan lewat Buat project atau buka detail project.</p></section>}

    {buka && cab && <ProjectDialog key={buka.proj?.id || 'baru'} proj={buka.proj} kode={cab.kode} fls={fls} cabangId={cid} katalog={katalog} awal={awal(buka.proj)} omzet={buka.omzet}
      lain={inCab.filter(x => x.id !== buka.proj?.id)} produkLain={produkLain}
      onSimpan={k => simpan(buka.proj, k)} onHapus={buka.proj ? () => hapus(buka.proj!) : undefined} onTutup={() => setBuka(null)} />}
  </>)
}
export default function Page() { return <Shell roles={['mds', 'mdm', 'rmdm']}><Project /></Shell> }
