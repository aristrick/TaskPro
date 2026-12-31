'use client'
import { useEffect, useMemo, useRef, useState } from 'react'
import { SkelRows } from '../../components/Loaders'
import PindahOutlet from '../../components/PindahOutlet'
import HapusMassalOutlet from '../../components/HapusMassalOutlet'
import { loadMe } from '../../lib/auth'
import Link from 'next/link'
import Shell from '../../components/Shell'
import PageHead from '../../components/PageHead'
import { supabase } from '../../lib/supabase'
import { alamatDari } from '../../lib/geo'
import Icon from '../../components/Icon'
import WilayahPilih from '../../components/WilayahPilih'
import { susunAlamat, bedaDariTitik, type Wil } from '../../lib/alamat'
import { useDialog } from '../../components/Dialog'
import { hapusOutlet } from '../../lib/outlet'
import { fetchAll, dt, day } from '../../lib/rekap'
import MenuAksi from '../../components/ui/MenuAksi'
import StatusChip from '../../components/ui/StatusChip'
import SidePanel from '../../components/ui/SidePanel'
import { n as fmtN } from '../../lib/angka'
import { meters, fmt as fmtJarak, tahanMin } from '../../lib/hp'
import { infoCloning, prosesClone, barisSingle, barisPerFrontliner, type InfoClone, type BarisClone } from '../../lib/klon'
import Pilih from '../../components/ui/Pilih'
import OutletSatuLokasi from '../../components/OutletSatuLokasi'
import TitikTransaksi from '../../components/TitikTransaksi'
import OutletDekat from '../../components/OutletDekat'
import OutletWilayahSalah from '../../components/OutletWilayahSalah'

const PAGE = 50
function Outlet() {
  const dlg = useDialog()
  const [cabang, setCabang] = useState<any[]>([])
  const [pindah, setPindah] = useState(false)
  const [hapusMassal, setHapusMassal] = useState(false)
  const [mdm, setMdm] = useState(false)
  const [kelolaClone, setKelolaClone] = useState(false)   // MDM, RMDM, MDS boleh menambah/melepas frontliner cloning
  const [pos, setPos] = useState<{ lat: number; lng: number } | null>(null); const [lokMsg, setLokMsg] = useState('')   // lokasi perangkat saat ini, untuk kolom Jarak
  const [info, setInfo] = useState<Record<number, InfoClone>>({})   // ringkasan cloning per outlet
  useEffect(() => { loadMe().then(({ me }) => { setMdm(me?.role === 'mdm'); setKelolaClone(['mdm', 'rmdm', 'mds'].includes(me?.role || '')) }) }, [])
  const refreshKmds = () => supabase.rpc('kode_md_list').then(({ data }) => setKmds((data as string[]) || []))
  const [wilSalah, setWilSalah] = useState(false)
  const [dekat, setDekat] = useState(false); const [sama, setSama] = useState(false); const [namaFl, setNamaFl] = useState<Record<string, string>>({})
  useEffect(() => { supabase.from('profiles').select('user_id,nama').eq('role', 'frontliner').then(({ data }) => setNamaFl(Object.fromEntries((data || []).map(p => [p.user_id, p.nama])))) }, [])
  const [kmd, setKmd] = useState(''); const [kmds, setKmds] = useState<string[]>([])
  const [cid, setCid] = useState(''); const [q, setQ] = useState(''); const [rayon, setRayon] = useState(''); const [page, setPage] = useState(0)
  const [rows, setRows] = useState<any[]>([]); const [total, setTotal] = useState(0); const [loading, setLoading] = useState(true)
  const [sisirSaja, setSisirSaja] = useState(false)   // hanya outlet hasil sistem Sisir (migrasi 50)
  const [ed, setEd] = useState<any>(null); const [err, setErr] = useState(''); const [tanpa, setTanpa] = useState(false)
  useEffect(() => { supabase.rpc('kode_md_list').then(({ data }) => setKmds((data as string[]) || [])) }, [])
  useEffect(() => { supabase.from('cabang').select('*').order('kode').then(({ data }) => setCabang(data || [])) }, [])
  // Dekat cabang: outlet di sekitar titik koordinat cabang (migrasi 51), untuk menemukan outlet yang di-input di kantor.
  const [dekatCab, setDekatCab] = useState(false); const [alamatBusy, setAlamatBusy] = useState(false)
  const cabPilih = cabang.find(c => c.id === cid)
  const titikCab = useMemo(() => (cabPilih?.lat != null && cabPilih?.long != null ? { lat: Number(cabPilih.lat), lng: Number(cabPilih.long) } : null), [cabPilih?.lat, cabPilih?.long])
  const acuan = dekatCab && titikCab ? titikCab : pos
  // Jarak dari lokasi perangkat ke outlet. Tujuannya mendeteksi outlet yang dibuat di kantor (tidak sempat tagging di lapangan): jarak sangat dekat dari lokasi kantor patut dicek.
  function ambilLokasi() {
    if (!navigator.geolocation) return setLokMsg('Peramban ini tidak mendukung lokasi.')
    setLokMsg('Mengambil lokasi…')
    const mulai = Date.now()
    navigator.geolocation.getCurrentPosition(async p => { await tahanMin(mulai); setPos({ lat: p.coords.latitude, lng: p.coords.longitude }); setLokMsg('') },
      async e => { await tahanMin(mulai); setLokMsg(e.code === 1 ? 'Izin lokasi ditolak. Izinkan lokasi di pengaturan peramban untuk melihat jarak.' : 'Lokasi tidak bisa diambil. Coba lagi.') },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 })
  }
  const jarakM = (o: { lat: number | null; long: number | null }) => (acuan && o.lat != null && o.long != null ? meters(acuan.lat, acuan.lng, o.lat, o.long) : null)
  // Outlet yang dicover frontliner ini sebagai clone (agar filter Kode MD menampilkan juga outlet cloning-nya)
  const idsKlon = async (): Promise<number[]> => {
    if (!kmd) return []
    const { data } = await supabase.from('outlet_clone').select('outlet_id').eq('kode_md', kmd)
    return ((data || []) as { outlet_id: number }[]).map(x => x.outlet_id)
  }
  const filt = (s: any, ids: number[] = []) => {
    if (cid) s = s.eq('cabang_id', cid)
    if (rayon) s = s.eq('rayon', +rayon)
    if (kmd) s = ids.length ? s.or(`kode_md.eq.${kmd},id.in.(${ids.join(',')})`) : s.eq('kode_md', kmd)
    if (tanpa) s = s.or('lat.is.null,long.is.null')
    if (sisirSaja) s = s.not('sisir_pada', 'is', null)
    const t = q.replace(/[,()%]/g, ' ').trim()
    if (t) s = s.or(`name.ilike.%${t}%,code.ilike.%${t}%,kode_md.ilike.%${t}%`)
    return s
  }
  const [versi, setVersi] = useState(0)   // naik setiap data dimuat ulang (mis. sesudah simpan), agar daftar di luar halaman ini ikut diperbarui
  async function load() {
    setLoading(true)
    const ids = await idsKlon()
    const { data, count } = await filt(supabase.from('outlets').select('*', { count: 'exact' }).order('code').range(page * PAGE, page * PAGE + PAGE - 1), ids)
    setRows(data || []); setTotal(count || 0); setLoading(false); setVersi(v => v + 1)
    infoCloning().then(setInfo)
  }
  // single=false: DMP per frontliner (outlet cloning muncul di tiap frontliner yang mengcover). single=true: DMP single counting (satu baris per outlet).
  async function unduh(single = false) {
    try {
      const ids = await idsKlon()
      const all = await fetchAll((a, b) => filt(supabase.from('outlets').select('*').order('code').range(a, b), ids))
      if (!all.length) return void dlg.alert({ title: 'Tidak ada data', message: 'Tidak ada outlet yang cocok dengan filter saat ini.' })
      const kd = Object.fromEntries(cabang.map(c => [c.id, c.kode]))
      const inf = await infoCloning()
      let rows: any[]
      if (single) rows = barisSingle(all, inf)
      else {
        const klon = (await fetchAll((a, b) => supabase.from('outlet_clone').select('outlet_id,kode_md,rayon').order('outlet_id').range(a, b))) as BarisClone[]
        const { data: pf } = await supabase.from('profiles').select('user_id,nama').eq('role', 'frontliner')
        const nama = Object.fromEntries(((pf || []) as { user_id: string; nama: string }[]).map(x => [x.user_id, x.nama]))
        rows = barisPerFrontliner(all, klon, inf, nama, kmd)
      }
      const data = rows.map(o => ({ 'Outlet ID': o.ext_id || '', 'Outlet Code': o.code, Cabang: kd[o.cabang_id] || '', 'Kode MD': o.kode_md || '', Rayon: o.rayon ? 'R' + String(o.rayon).padStart(2, '0') : '',
        Cycle: o.cycle || '', Name: o.name, Address: o.address, Province: o.province_name || '', City: o.city_name || '', District: o.district || '', Village: o.village || '',
        Latitude: o.lat ?? '', Longitude: o.long ?? '', Category: o.category || '', Account: o.account || '', 'Profile Outlet': o.profile_outlet || '', Owner: o.owner || '', Phone: o.phone || '',
        Status: o.status, 'Created at': o.created_at ? dt(o.created_at) : '', Penanda: o.sisir_pada ? 'SISIR' : '', 'Tanggal Sisir': o.sisir_pada ? dt(o.sisir_pada) : '', ...o._klon, ...(acuan ? { 'Jarak (m)': jarakM(o) == null ? '' : Math.round(jarakM(o)!) } : {}) }))
      const { unduhXlsx } = await import('../../lib/excel')
      await unduhXlsx(`${single ? 'DMP_SINGLE_COUNTING' : 'OUTLET'}_${day(new Date())}.xlsx`, single ? 'DMP SINGLE' : 'OUTLET', data)
    } catch (e: any) { dlg.alert({ title: 'Gagal mengunduh', message: e.message || 'Terjadi kesalahan.', tone: 'danger', icon: 'close' }) }
  }
  // Frontliner yang sudah mengcover outlet ini (pemilik asli lebih dulu, lalu clone), lengkap dengan namanya bila ada.
  const pemegang = (o: any) => {
    const kode = (info[o.id]?.kode_mds || '').split(' / '), nama = (info[o.id]?.frontliners || '').split(' / ')
    return kode.map((k, i) => ({ kode: k, nama: nama[i] && nama[i] !== '-' ? nama[i] : '' })).filter(x => x.kode)
  }
  // Tambah frontliner cloning ke satu outlet (boleh lebih dari dua). Bentrok produk TIDAK memblokir: ditampilkan, lalu pengguna memilih Lanjut atau Batal.
  async function tambahClone(o: any) {
    const k = kode(o.cabang_id), sudah = pemegang(o).map(x => x.kode), ada = sudah.length > 1
    const calon = kmds.filter(x => x.startsWith(k + '-') && !sudah.includes(x) && x !== o.kode_md)
    if (!calon.length) return void dlg.alert({ title: 'Tidak ada frontliner lain', message: 'Semua frontliner di cabang ini sudah mengcover outlet tersebut.', icon: 'info' })
    const v = await dlg.form({ title: `Tambah frontliner cloning`, okText: 'Periksa',
      message: <>Outlet <b>{o.name}</b> {ada ? <>dicover <b>{sudah.join(', ')}</b></> : <>dimiliki <b>{o.kode_md}</b></>}. Frontliner tambahan mengcover outlet yang sama (kode outlet tetap satu). Boleh lebih dari dua frontliner.</>,
      fields: [{ key: 'kode_md', label: 'KODE MD frontliner tambahan', opsi: [{ value: '', label: 'Pilih KODE MD…' }, ...calon.map(x => ({ value: x, label: x }))] },
        { key: 'rayon', label: 'Rayon untuk frontliner ini', opsi: [{ value: '', label: `Ikut rayon outlet${o.rayon ? ' (R' + String(o.rayon).padStart(2, '0') + ')' : ''}` }, ...Array.from({ length: 24 }, (_, i) => ({ value: String(i + 1), label: 'R' + String(i + 1).padStart(2, '0') }))] }],
      validate: x => !x.kode_md ? 'Pilih KODE MD frontliner' : null })
    if (!v) return
    const item = { outlet_id: o.id, kode_md: v.kode_md.trim(), rayon: v.rayon ? +v.rayon : null }
    try {
      const cek = await prosesClone(o.cabang_id, [item], false)
      if (cek.ditolak.length) return void dlg.alert({ title: 'Tidak bisa ditambahkan', message: cek.ditolak[0].alasan, tone: 'danger', icon: 'close' })
      if (cek.bentrok.length) {
        const lanjut = await dlg.confirm({ title: 'Ada produk yang sama', okText: 'Lanjut', cancelText: 'Batal', tone: 'danger',
          message: <>{item.kode_md} dan frontliner lain di outlet ini sama-sama membawa: <b>{cek.bentrok[0].produk.join(', ')}</b>. Outlet tetap bisa dicover bersama. Lanjutkan?</> })
        if (!lanjut) return
      }
      await prosesClone(o.cabang_id, [item], true)
      dlg.alert({ title: 'Cloning ditambahkan', tone: 'ok', message: <><b>{o.name}</b> sekarang dicover {[...sudah, item.kode_md].join(', ')}.</> }); load()
    } catch (e: any) { dlg.alert({ title: 'Gagal', message: e.message, tone: 'danger', icon: 'close' }) }
  }
  async function lepasClone(o: any) {
    const klon = pemegang(o).filter(x => x.kode !== o.kode_md)
    if (!klon.length) return
    // Lebih dari satu clone: pilih dulu yang mana yang dilepas.
    const kmdClone = klon.length === 1 ? klon[0].kode : await dlg.pilih({ title: 'Lepas frontliner mana?', icon: 'users', opsi: klon.map(x => ({ value: x.kode, label: x.kode, desc: x.nama || undefined, tone: 'danger' as const })) })
    if (!kmdClone) return
    if (!(await dlg.confirm({ title: 'Lepas cloning?', okText: 'Lepas', tone: 'danger', message: <>{kmdClone} tidak lagi mengcover <b>{o.name}</b>. Riwayat penjualannya tetap utuh.</> }))) return
    const { error } = await supabase.rpc('outlet_clone_lepas', { p_outlet: o.id, p_kode_md: kmdClone })
    if (error) return void dlg.alert({ title: 'Gagal', message: error.message, tone: 'danger', icon: 'close' }); load()
  }
  useEffect(() => { const t = setTimeout(load, 300); return () => clearTimeout(t) }, [cid, rayon, q, page, kmd, tanpa, sisirSaja])
  const kode = (id: string) => cabang.find(c => c.id === id)?.kode

  // Sama seperti "Isi alamat dari titik" di HP: alamat dan wilayah diisi menurut Latitude/Longitude. Belum tersimpan sampai tombol Simpan.
  async function isiAlamat() {
    const la = Number(ed.lat), lo = Number(ed.long), id = ed.id
    if (ed.lat === '' || ed.lat == null || ed.long === '' || ed.long == null || isNaN(la) || isNaN(lo)) return setErr('Isi Latitude dan Longitude dulu.')
    setErr(''); setAlamatBusy(true); const g = await alamatDari(la, lo); setAlamatBusy(false)
    if (!g) return setErr('Alamat otomatis gagal. Isi manual.')
    setTitik(g)
    setEd((x: any) => x && x.id === id ? { ...x, address: g.address || x.address, province_name: g.province_name || '', city_name: g.city_name || '', district: g.district || '', village: g.village || '' } : x)
  }

  // Wilayah menurut peta, pembanding pilihan manual (sama seperti form frontliner).
  const [titik, setTitik] = useState<Wil | null>(null)
  const titikDari = async () => {
    const la = Number(ed.lat), lo = Number(ed.long)
    return ed.lat == null || ed.lat === '' || ed.long == null || ed.long === '' || isNaN(la) || isNaN(lo) ? null : alamatDari(la, lo)
  }
  // Saat panel dibuka: hanya kolom wilayah yang kosong yang dilengkapi dari titik.
  useEffect(() => {
    setTitik(null)
    if (!ed || (ed.province_name && ed.city_name && ed.district && ed.village)) return
    const id = ed.id; let batal = false
    titikDari().then(g => { if (batal || !g) return; setTitik(g)
      setEd((x: any) => x && x.id === id ? { ...x, province_name: x.province_name || g.province_name || '', city_name: x.city_name || g.city_name || '', district: x.district || g.district || '', village: x.village || g.village || '' } : x) })
    return () => { batal = true }
  }, [ed?.id])   // eslint-disable-line react-hooks/exhaustive-deps
  // Titik diubah: pembanding lama tidak berlaku lagi.
  useEffect(() => { setTitik(null) }, [ed?.lat, ed?.long])
  function ubahWilayah(w: Partial<Wil>) {
    setEd((x: any) => x && ({ ...x, ...w, address: susunAlamat(x.address || '', x, { ...x, ...w }) }))
    if (!titik) titikDari().then(g => g && setTitik(g))
  }

  // Shortcut keyboard panel edit (web). Esc (Batal) sudah ditangani SidePanel.
  const aksi = useRef<(e: KeyboardEvent) => void>(() => {})
  aksi.current = e => {
    if (!ed || e.repeat || document.querySelector('.dialog')) return
    if ((e.ctrlKey || e.metaKey) && e.code === 'KeyS') { e.preventDefault(); save() }
    else if (e.altKey && e.code === 'KeyL') { e.preventDefault(); if (!alamatBusy) isiAlamat() }
    else if (e.altKey && e.code === 'Delete') { e.preventDefault(); hapus(ed) }
  }
  useEffect(() => { const k = (e: KeyboardEvent) => aksi.current(e); document.addEventListener('keydown', k); return () => document.removeEventListener('keydown', k) }, [])

  async function save() {
    const la = ed.lat === '' || ed.lat == null ? null : Number(ed.lat), lo = ed.long === '' || ed.long == null ? null : Number(ed.long)
    const k = kode(ed.cabang_id)
    const why = !ed.name.trim() ? 'Nama wajib diisi' : !ed.address.trim() ? 'Alamat wajib diisi'
      : !(ed.kode_md || '').startsWith(k + '-') ? `KODE MD harus diawali ${k}-` : !(ed.rayon == null || ed.rayon === '' || (+ed.rayon >= 1 && +ed.rayon <= 24)) ? 'Rayon harus 1–24 atau dikosongkan'
      : (la === null) !== (lo === null) ? 'Lat/long: isi keduanya atau kosongkan keduanya'
      : la !== null && (isNaN(la) || isNaN(lo!) || Math.abs(la) > 90 || Math.abs(lo!) > 180) ? 'Lat/long tidak valid' : ''
    if (why) return setErr(why)
    const { error } = await supabase.from('outlets').update({ name: ed.name.trim(), address: ed.address.trim(), lat: la, long: lo, rayon: ed.rayon === '' || ed.rayon == null ? null : +ed.rayon,
      kode_md: ed.kode_md.trim(), province_name: ed.province_name || null, city_name: ed.city_name || null, district: ed.district || null, village: ed.village || null, category: ed.category || null, account: ed.account || null, profile_outlet: ed.profile_outlet || null, status: ed.status }).eq('id', ed.id)
    setErr(error ? error.message : ''); if (!error) { setEd(null); load() }
  }
  async function hapus(o: any) {
    const r = await hapusOutlet(dlg, o)
    if (r === 'deleted' || r === 'inactive') { if (ed?.id === o.id) setEd(null); load(); dlg.alert({ title: r === 'deleted' ? 'Outlet dihapus' : 'Outlet dinonaktifkan', tone: 'ok', message: <><b>{o.name}</b> {r === 'deleted' ? 'sudah dihapus.' : 'sekarang berstatus INAKTIF.'}</> }) }
  }
  const f = (k: string, label: string) => <label className="fld" key={k}><span className="label">{label}</span><input value={ed[k] ?? ''} onChange={e => setEd({ ...ed, [k]: e.target.value })} /></label>

  const kepala = <thead><tr><th>Kode</th><th>Outlet</th><th>Rayon · KODE MD</th><th>Koordinat</th><th>Status</th><th className="jr">Jarak</th><th>Dibuat</th><th /></tr></thead>
  const baris = (r: any) => <tr key={r.id} className={`klik ${r.lat == null || r.long == null ? 'nolat-tr' : ''}`} onClick={() => { setEd({ ...r }); setErr('') }}>
        <td className="nowrap ot-kode">{r.code}</td>
        <td className="ot-nama"><b>{r.name}</b>{r.sisir_pada && <i className="titik-trx titik-sisir" role="img" aria-label="Outlet Sisir" title="Outlet Sisir" />}<TitikTransaksi id={r.id} />{r.address && <small title={r.address}>{r.address}</small>}</td>
        <td className="ot-ry"><b>{r.rayon ? 'R' + String(r.rayon).padStart(2, '0') : '-'}</b><small>{r.kode_md || '-'}</small></td>
        <td className="ot-koor">{r.lat == null || r.long == null ? <span className="nolat-badge"><Icon name="alert" size={14} /> Belum ada lokasi</span> : <><span>{Number(r.lat).toFixed(6)}</span><span>{Number(r.long).toFixed(6)}</span></>}</td>
        <td className="ot-st"><StatusChip tone={r.status === 'AKTIF' ? 'on' : 'off'}>{r.status === 'AKTIF' ? 'Aktif' : 'Nonaktif'}</StatusChip>
          {info[r.id] ? <span title={`${info[r.id].frontliners} · ${info[r.id].kode_mds}${info[r.id].produk_bentrok ? ' · Produk sama: ' + info[r.id].produk_bentrok : ''}`}><StatusChip tone={info[r.id].produk_bentrok ? 'warn' : 'on'}>Cloning{info[r.id].jumlah > 2 ? ` ×${info[r.id].jumlah}` : ''}{info[r.id].produk_bentrok ? ' ⚠' : ''}</StatusChip></span> : <small className="muted">Single</small>}</td>
        <td className="nowrap jr">{(() => { const d = jarakM(r); return d == null ? <span className="muted">-</span> : <span className={d <= 100 ? 'jarak-dekat' : ''} title={d <= 100 ? 'Sangat dekat dengan lokasi Anda sekarang. Jika Anda sedang di kantor, cek apakah outlet ini dibuat di kantor.' : undefined}>{fmtJarak(d)}</span> })()}</td>
        <td className="nowrap ot-koor">{r.created_at ? <><span>{new Date(r.created_at).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' })}</span><span>{new Date(r.created_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}</span></> : <span className="muted">-</span>}</td>
        <td className="td-aksi"><MenuAksi label={`Aksi untuk ${r.name}`} items={[{ label: 'Edit outlet', icon: 'edit', onClick: () => { setEd({ ...r }); setErr('') } }, ...(kelolaClone && r.status === 'AKTIF' ? [{ label: 'Tambah frontliner (cloning)', icon: 'users', onClick: () => tambahClone(r) }] : []), ...(kelolaClone && info[r.id] ? [{ label: 'Lepas cloning', icon: 'users', onClick: () => lepasClone(r) }] : []), { label: 'Hapus outlet', icon: 'trash', danger: true, onClick: () => hapus(r) }]} /></td></tr>
  return (<>
    <PageHead title="Outlet">
      <MenuAksi teks="Kelola" ikon="settings" label="Kelola outlet" items={[{ label: 'Pindahkan outlet', icon: 'store', onClick: () => setPindah(p => !p) }, ...(mdm ? [{ label: 'Hapus paksa outlet', icon: 'trash', danger: true, onClick: () => setHapusMassal(p => !p) }] : [])]} />
      <MenuAksi teks="Unduh" ikon="download" label="Unduh outlet ke Excel" items={[{ label: 'Download Excel', icon: 'download', onClick: () => unduh(false) }, { label: 'DMP single counting', icon: 'download', onClick: () => unduh(true) }]} />
      <Link href="/import" className="btnlink ot-import"><Icon name="plus" size={18} /> Import DMP</Link>
    </PageHead>
    {hapusMassal && <HapusMassalOutlet kmds={kmds} onDone={() => { load(); refreshKmds() }} />}
    {pindah && <PindahOutlet kmds={kmds} onDone={() => { load(); refreshKmds() }} />}
    <div className="ot-bar">
      <label className="ot-cari"><Icon name="search" size={18} />
        <input type="search" aria-label="Cari outlet" placeholder="Cari nama, kode outlet, atau KODE MD" value={q} onChange={e => { setQ(e.target.value); setPage(0) }} /></label>
      <div className="ot-filter" role="group" aria-label="Filter outlet">
        <label className={`fchip ${cid ? 'on' : ''}`}><Icon name="building" size={16} /><Pilih aria-label="Filter cabang" value={cid} onChange={e => { setCid(e.target.value); setPage(0) }}>
          <option value="">Semua cabang</option>{cabang.map(c => <option key={c.id} value={c.id}>{c.kode} {c.nama}</option>)}</Pilih></label>
        <label className={`fchip ${rayon ? 'on' : ''}`}><Icon name="pin" size={16} /><Pilih aria-label="Filter rayon" value={rayon} onChange={e => { setRayon(e.target.value); setPage(0) }}>
          <option value="">Semua rayon</option>{Array.from({ length: 24 }, (_, i) => <option key={i} value={i + 1}>R{String(i + 1).padStart(2, '0')}</option>)}</Pilih></label>
        <label className={`fchip ${kmd ? 'on' : ''}`}><Icon name="users" size={16} /><Pilih aria-label="Filter Kode MD" value={kmd} onChange={e => { setKmd(e.target.value); setPage(0) }}>
          <option value="">Semua Kode MD</option>{kmds.map(k => <option key={k} value={k}>{k}</option>)}</Pilih></label>
        <label className={`fchip chipcheck ${sisirSaja ? 'on' : ''}`}><input type="checkbox" checked={sisirSaja} onChange={e => { setSisirSaja(e.target.checked); setPage(0) }} /><Icon name="list" size={16} /> Hasil Sisir</label>
        <label className={`fchip chipcheck ${tanpa ? 'on' : ''}`}><input type="checkbox" checked={tanpa} onChange={e => { setTanpa(e.target.checked); setPage(0) }} /><Icon name="alert" size={16} /> Tanpa koordinat</label>
        {(q || cid || rayon || kmd || sisirSaja || tanpa) && <button type="button" className="fchip ot-reset" onClick={() => { setQ(''); setCid(''); setRayon(''); setKmd(''); setSisirSaja(false); setTanpa(false); setPage(0) }}><Icon name="close" size={16} /> Hapus filter</button>}
      </div>
      <div className="ot-alat">
        <div className="ot-mode" role="group" aria-label="Cara menampilkan outlet">
          <button type="button" aria-pressed={!dekat && !dekatCab && !sama && !wilSalah} onClick={() => { setDekat(false); setDekatCab(false); setSama(false); setWilSalah(false) }}><Icon name="list" size={16} /> Semua</button>
          <button type="button" aria-pressed={dekat} onClick={() => { setDekat(!dekat); setDekatCab(false); setSama(false); setWilSalah(false); if (!dekat) ambilLokasi() }}><Icon name="pin" size={16} /> Outlet terdekat</button>
          <button type="button" aria-pressed={dekatCab} onClick={() => { setDekatCab(!dekatCab); setDekat(false); setSama(false); setWilSalah(false) }}><Icon name="building" size={16} /> Dekat cabang</button>
          <button type="button" aria-pressed={sama} onClick={() => { setSama(!sama); setDekat(false); setDekatCab(false); setWilSalah(false) }}><Icon name="copy" size={16} /> Satu lokasi</button>
          <button type="button" aria-pressed={wilSalah} onClick={() => { setWilSalah(!wilSalah); setDekat(false); setDekatCab(false); setSama(false) }}><Icon name="alert" size={16} /> Wilayah tidak sesuai</button>
        </div>
        <button type="button" className={`fchip ot-jarak ${pos ? 'on' : ''}`} onClick={ambilLokasi} disabled={lokMsg.endsWith('…')} aria-busy={lokMsg.endsWith('…')} aria-label="Hitung jarak dari lokasi saya">{!lokMsg.endsWith('…') && <Icon name="locate" size={16} />} {lokMsg.endsWith('…') ? 'Memperbarui…' : pos ? 'Jarak aktif · perbarui' : 'Hitung jarak'}</button>
      </div>
    </div>
    <p className="ot-legenda"><i className="titik-trx" aria-hidden="true" /> Pernah transaksi <i className="titik-trx titik-sisir" aria-hidden="true" /> Outlet Sisir</p>
    {lokMsg && <p className={lokMsg.endsWith('…') ? 'muted' : 'err'} role="status">{lokMsg}</p>}
    {dekatCab && !titikCab && <p className="card">{!cid ? 'Pilih satu cabang di saringan cabang dulu.' : <>Cabang ini belum punya titik koordinat. Isi di halaman <Link href="/cabang">Cabang</Link> lewat Edit cabang.</>}</p>}
    {dekatCab && titikCab && <OutletDekat key={cid} radiusAwal={100} pos={titikCab} nama={namaFl} kepala={kepala} baris={baris} kunci={JSON.stringify([cid, rayon, kmd, q, total, versi])}
      ambil={async ([a, b, c, d]) => { const ids = await idsKlon(); return fetchAll((x, y) => filt(supabase.from('outlets').select('*').gte('lat', a).lte('lat', b).gte('long', c).lte('long', d).order('code').range(x, y), ids)) as any }} />}
    {ed && <SidePanel judul={`Edit ${ed.code}`} onClose={() => { setEd(null); setErr('') }} kaki={<>
      {err && <p className="err" role="alert">{err}</p>}
      <div className="sp-aksi">
        <button onClick={save} aria-keyshortcuts="Control+S"><span>Simpan</span><kbd>Ctrl S</kbd></button>
        <button className="ghost" onClick={() => { setEd(null); setErr('') }} aria-keyshortcuts="Escape"><span>Batal</span><kbd>Esc</kbd></button>
        <button className="ghost danger sp-hapus" onClick={() => hapus(ed)} aria-keyshortcuts="Alt+Delete"><span><Icon name="trash" size={16} /> Hapus</span><kbd>Alt Del</kbd></button>
      </div></>}>
      {(ed.lat == null || ed.lat === '') && <p><span className="nolat-badge"><Icon name="alert" size={14} /> Belum ada lokasi</span></p>}
      <div className="formstack">{f('name', 'Nama')}
        <fieldset className="sp-titik"><legend>Titik lokasi</legend>
          <div className="sp-dua">{f('lat', 'Latitude')}{f('long', 'Longitude')}</div>
          <button type="button" className="ghost" onClick={isiAlamat} disabled={alamatBusy} aria-busy={alamatBusy} aria-keyshortcuts="Alt+L"><Icon name="locate" size={16} /> {alamatBusy ? 'Mencari alamat…' : 'Isi alamat dari titik'} <kbd>Alt L</kbd></button>
        </fieldset>
        {f('address', 'Alamat')}
        <WilayahPilih nilai={{ province_name: ed.province_name || '', city_name: ed.city_name || '', district: ed.district || '', village: ed.village || '' }} onUbah={ubahWilayah} />
        {bedaDariTitik(ed, titik) && <p className="wil-beda" role="alert"><Icon name="alert" size={16} /> Wilayah yang dipilih berbeda dengan titik lokasi ({[titik?.city_name, titik?.province_name].filter(Boolean).join(', ')}). Periksa lagi Latitude dan Longitude.</p>}
        {f('rayon', 'Rayon (1–24)')}{f('kode_md', 'KODE MD')}{f('category', 'Category')}{f('account', 'Account')}{f('profile_outlet', 'Profile outlet')}
        <label className="fld"><span className="label">Status</span><Pilih value={ed.status} onChange={e => setEd({ ...ed, status: e.target.value })}><option>AKTIF</option><option>INAKTIF</option></Pilih></label></div>
    </SidePanel>}
    {dekat && pos && <OutletDekat pos={pos} nama={namaFl} kepala={kepala} baris={baris} kunci={JSON.stringify([cid, rayon, kmd, q, total, versi])}
      ambil={async ([a, b, c, d]) => { const ids = await idsKlon(); return fetchAll((x, y) => filt(supabase.from('outlets').select('*').gte('lat', a).lte('lat', b).gte('long', c).lte('long', d).order('code').range(x, y), ids)) as any }} />}
    {sama && <OutletSatuLokasi kepala={kepala} baris={baris} kunci={JSON.stringify([cid, rayon, kmd, q, total, versi])}
      ambil={async () => { const ids = await idsKlon(); return fetchAll((x, y) => filt(supabase.from('outlets').select('*').not('lat', 'is', null).not('long', 'is', null).order('code').range(x, y), ids)) as any }} />}
    {wilSalah && <OutletWilayahSalah kepala={kepala} baris={baris} kunci={JSON.stringify([cid, rayon, kmd, q, tanpa, sisirSaja, total, versi])}
      ambil={async () => { const ids = await idsKlon(); return fetchAll((x, y) => filt(supabase.from('outlets').select('*').order('code').range(x, y), ids)) as any }} />}
    {!dekat && !sama && !dekatCab && !wilSalah && <><div className="ot-meta"><span><b>{fmtN(total)}</b> outlet</span><span className="muted">Halaman {page + 1} dari {Math.max(1, Math.ceil(total / PAGE))}</span></div>
    <div className="scroll"><table className="ot-tbl rc rc-2">
      {kepala}
      <tbody>{loading ? <tr><td colSpan={8}><SkelRows n={5} /></td></tr> : rows.map(baris)}</tbody>
    </table></div>
    <div className="ot-pager">
      <button className="ghost" disabled={page === 0} onClick={() => setPage(page - 1)}>← Sebelumnya</button>
      <span className="muted">{page + 1} / {Math.max(1, Math.ceil(total / PAGE))}</span>
      <button className="ghost" disabled={(page + 1) * PAGE >= total} onClick={() => setPage(page + 1)}>Berikutnya →</button>
    </div></>}
  </>)
}
export default function Page() { return <Shell roles={['mds', 'mdm', 'rmdm', 'tl', 'kormot']}><Outlet /></Shell> }
