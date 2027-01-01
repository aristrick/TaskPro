'use client'
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react'
import Ombak from '../gerak/Ombak'
import Icon from '../Icon'
import OutletForm from '../OutletForm'
import { SkelRows } from '../Loaders'
import { useDialog } from '../Dialog'
import { buzz, fmt, meters, ringkasAlamat } from '../../lib/hp'
import RayonSheet from './RayonSheet'
import OutletLainSheet from './OutletLainSheet'
import OutletLamaSheet from './OutletLamaSheet'
import RayonBulat from '../RayonBulat'
import PullRefresh from './PullRefresh'
import GeserAksi, { type AksiGeser } from './GeserAksi'
import { useTunda } from './useTunda'
import { useUndo } from '../UndoToast'
import { supabase } from '../../lib/supabase'
import { kecamatanOutlet } from '../../lib/kalender'
import { hariIniDi, kodeRayon, labelHari, ringkasRayon, type JadwalHariIni } from '../../lib/jadwal'
import type { Me, Outlet, Posisi } from '../../lib/types'

type Baris = Outlet & { d: number | null }

// Tab "Input": judul, pencarian dan rayon, progres kunjungan, lalu daftar outlet (terdekat dulu). Mode Edit Outlet dan menu ada di sini.
export default function OutletList({ tz, me, rayon, setRayon, rows, loading, visited, perRayon, pos, getPos, lokMuat, busy, busyId, err, onMasuk, onReload, onToast, bar, luring, jadwal, pilihan, dariSisir, onSegarkan }: {
  onSegarkan: () => Promise<unknown>;
  pilihan?: React.ReactNode; dariSisir?: boolean;   // daftar "Rayon hari ini" di cabang Sisir
  tz: string; me: Me; rayon: number; setRayon: (r: number) => void; rows: Outlet[]; loading: boolean; visited: Set<number>; perRayon: Record<number, number>; pos: Posisi | null; getPos: () => void; lokMuat?: boolean
  busy: boolean; busyId: number | null; err: string; onMasuk: (r: Outlet) => void; onReload: (keep?: boolean) => void; onToast: (t: string) => void; bar?: ReactNode; luring?: boolean; jadwal?: JadwalHariIni | null }) {
  const dlg = useDialog()
  const [q, setQ] = useState('')
  const [editMode, setEditMode] = useState(false)
  const [form, setForm] = useState<Outlet | 'new' | null>(null)
  const [menu, setMenu] = useState(false)
  const [closingMenu, setClosingMenu] = useState(false)
  const [sheetRayon, setSheetRayon] = useState(false)
  const [sheetLama, setSheetLama] = useState(false)   // sisir: panggil outlet lama
  const [sheetLain, setSheetLain] = useState(false)   // sheet "Outlet dari rayon lain"
  const [pilihTambah, setPilihTambah] = useState(false)   // pilihan di atas tombol + (outlet baru / dari rayon lain)
  const [savedId, setSavedId] = useState<number | null>(null)
  const tunda = useTunda(rows, () => muatUlang.current(true), t => onToast(t))
  const muatUlang = useRef(onReload); muatUlang.current = onReload
  const batalEdit = useUndo()   // "Urungkan" setelah menyimpan hasil edit
  const sebelumEdit = useRef<Outlet | null>(null)   // isi outlet sebelum diedit lewat geser
  const closeMenu = () => { setClosingMenu(true); setTimeout(() => { setMenu(false); setClosingMenu(false) }, 200) }
  const sedangMuat = useRef(false)
  useEffect(() => {   // menu "Perbarui lokasi" tetap terbuka selama loading, lalu menutup sendiri setelah selesai
    if (lokMuat) { sedangMuat.current = true; return }
    if (sedangMuat.current) { sedangMuat.current = false; if (menu) { closeMenu(); onToast('Lokasi diperbarui') } }
  }, [lokMuat])   // eslint-disable-line react-hooks/exhaustive-deps
  // Mode Edit Outlet: warna status bar ikut merah
  useEffect(() => { document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#F2F4F9'); return () => document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#F2F4F9') }, [editMode])

  const terkunciAwal = !!jadwal?.locked, rayonJadwalAwal = jadwal?.rayon || []
  const sisir = !!jadwal?.sisir
  const keluar = jadwal?.keluar || []   // kecamatan yang dikeluarkan admin dari jadwal hari ini (kalender Schedule)
  // Terapkan aksi yang masih menunggu (bisa diurungkan) ke tampilan
  const aktif = tunda.daftar
  const rayonTampil = jadwal?.locked ? jadwal.rayon : [rayon]
  const dilepas = (id: number) => aktif.filter(t => t.id === id && t.jenis === 'rayon').map(t => t.rayon!)
  const tampilan = rows
    .filter(r => !aktif.some(t => t.id === r.id && t.jenis !== 'rayon'))
    .filter(r => !dilepas(r.id).length || [r.rayon, ...(r.rayons || [])].some(x => x != null && !dilepas(r.id).includes(x) && rayonTampil.includes(x)))
    .map(r => {
      const l = dilepas(r.id)
      return l.length ? { ...r, rayons: r.rayons?.filter(x => !l.includes(x)), tambahan: r.tambahan?.filter(x => !l.includes(x.rayon)) } : r
    })
  const list: Baris[] = tampilan
    .filter(r => sisir || !(r.rayon != null && jadwal?.rayon.includes(r.rayon) && keluar.includes(kecamatanOutlet(r.district))))
    .map(r => ({ ...r, d: r.lat == null || !pos ? null : meters(pos.lat, pos.lng, r.lat, r.long as number) }))
    .filter(r => !q.trim() || (r.name + ' ' + r.address).toLowerCase().includes(q.trim().toLowerCase()))
    .sort((a, b) => (a.d ?? 1e12) - (b.d ?? 1e12))
  // Outlet yang ditambahkan dari rayon lain (rayon utamanya bukan rayon yang sedang dibuka) tampil di paling atas, terdekat dulu,
  // di bagian tersendiri, lalu outlet asli rayon hari itu. Pengurutan terdekat tetap berlaku di dalam masing-masing bagian.
  const rayonAktif = terkunciAwal ? rayonJadwalAwal : [rayon]
  const dariLain = (r: Baris) => !sisir && r.rayon != null && !rayonAktif.includes(r.rayon)
  // Outlet ganda (lebih dari satu rayon, termasuk yang ditambahkan dari rayon lain) selalu di bagian paling atas.
  const diAtas = (r: Baris) => !sisir && ((r.rayons?.length ?? 0) > 1 || dariLain(r))
  const tambah = list.filter(diAtas), asli = list.filter(r => !diAtas(r))
  const baru = sisir ? list.filter(r => r.baru).sort((a, b) => (b.created_at || '').localeCompare(a.created_at || '')) : []
  const urut = sisir ? [...baru, ...list.filter(r => !r.baru)] : [...tambah, ...asli]
  const done = jadwal?.sisir && !jadwal.murni ? visited.size : rows.filter(r => visited.has(r.id)).length
  // Jadwal dikunci MDM/RMDM: rayon tidak bisa dipilih, daftar mengikuti rayon jadwal hari ini.
  const terkunci = !!jadwal?.locked, rayonJadwal = jadwal?.rayon || []
  const namaRayon = sisir ? 'Sisir' : terkunci ? (rayonJadwal.length ? ringkasRayon(rayonJadwal) : 'Tidak ada jadwal') : kodeRayon(rayon)
  const selesai = !jadwal?.sisir && rows.length > 0 && done === rows.length, sudahSelesai = useRef(false)
  useEffect(() => { if (selesai && !sudahSelesai.current) { sudahSelesai.current = true; buzz(40) } if (!selesai) sudahSelesai.current = false }, [selesai])   // getar singkat sekali saat semua outlet selesai
  const tujuanLain = terkunci ? rayonJadwal : [rayon]   // rayon yang boleh menerima outlet dari rayon lain (jadwal terkunci: hanya rayon hari ini)
  const bisaLain = !editMode && !luring && (sisir || tujuanLain.length > 0)
  useEffect(() => {   // tombol Escape menutup pilihan tambah outlet
    if (!pilihTambah) return
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setPilihTambah(false) }
    document.addEventListener('keydown', k); return () => document.removeEventListener('keydown', k)
  }, [pilihTambah])
  // Tombol +: bila outlet dari rayon lain tidak bisa dipakai (luring / tidak ada jadwal), langsung buka form outlet baru.
  const tekanTambah = () => {
    if (dariSisir && !rayonJadwal.length) return onToast('Tidak ada jadwal rayon hari ini. Tambah outlet lewat tab Sisir.')
    if (!bisaLain) return setForm('new'); buzz(10); setPilihTambah(v => !v)
  }
  // Aksi geser pada tiap baris. Selalu dikonfirmasi dulu, lalu bisa diurungkan.
  const tanya = (title: string, okText: string, message: ReactNode, bahaya = true) => {
    if (luring) { onToast('Aksi ini butuh sinyal'); return Promise.resolve(false) }
    return dlg.confirm({ title, okText, message, tone: bahaya ? 'danger' : undefined, icon: 'info' })
  }
  async function editOutlet(o: Outlet) {
    if (!(await tanya('Edit outlet ini?', 'Edit', <>Anda akan mengubah data <b>{o.name}</b>.</>, false))) return
    const { data, error } = await supabase.from('outlets').select('*').eq('id', o.id).single()
    if (error || !data) return onToast('Data outlet belum bisa dibaca. Coba lagi.')
    sebelumEdit.current = data as Outlet; setForm(data as Outlet)
  }
  async function urungkanEdit(o: Outlet) {
    const kolom = ['name', 'address', 'lat', 'long', 'category', 'account', 'owner', 'phone', 'status', 'province_name', 'city_name', 'district', 'village', ...(sisir ? [] : ['rayon'])]
    const { error } = await supabase.from('outlets').update(Object.fromEntries(kolom.map(k => [k, (o as Record<string, unknown>)[k]]))).eq('id', o.id)
    muatUlang.current(true); onToast(error ? 'Perubahan belum bisa diurungkan' : 'Perubahan diurungkan')
  }
  async function hapus(o: Outlet) {
    if (!(await tanya('Hapus outlet ini?', 'Hapus', <><b>{o.name}</b> akan dihapus. Jika sudah punya riwayat kunjungan, outlet hanya dinonaktifkan agar laporan tetap utuh.</>))) return
    tunda.jadwalkan({ key: `hapus-${o.id}`, id: o.id, jenis: 'hapus' }, `${o.name} dihapus`, async () => {
      const { data, error } = await supabase.from('outlets').delete().eq('id', o.id).select('id')
      if (error?.code === '23503') return (await supabase.from('outlets').update({ status: 'INAKTIF' }).eq('id', o.id)).error ? 'Outlet belum bisa dinonaktifkan' : null
      return error || !data?.length ? 'Outlet tidak bisa dihapus. Periksa izin atau sinyal.' : null
    })
  }
  async function lepasSisir(o: Outlet) {
    if (!(await tanya('Lepas outlet dari daftar hari ini?', 'Lepas', <><b>{o.name}</b> dikeluarkan dari daftar Sisir hari ini. Outletnya tidak dihapus.</>))) return
    tunda.jadwalkan({ key: `sisir-${o.id}`, id: o.id, jenis: 'sisir' }, `${o.name} dilepas dari daftar`, async () => {
      const { error } = await supabase.from('daftar_sisir').delete().eq('outlet_id', o.id).eq('tanggal', hariIniDi(tz))
      return error ? 'Outlet belum bisa dilepas' : null
    })
  }
  async function lepasRayon(o: Outlet, r: number) {
    if (!(await tanya(`Lepas dari ${kodeRayon(r)}?`, 'Lepas', <><b>{o.name}</b> tidak lagi tampil di <b>{kodeRayon(r)}</b>. Outlet dan riwayatnya tetap ada di rayon lain.</>))) return
    tunda.jadwalkan({ key: `rayon-${o.id}-${r}`, id: o.id, jenis: 'rayon', rayon: r }, `${o.name} dilepas dari ${kodeRayon(r)}`, async () => {
      const { error } = await supabase.rpc('outlet_rayon_lepas', { p_outlets: [o.id], p_rayon: r })
      return error ? 'Rayon belum bisa dilepas' : null
    })
  }
  const aksiBaris = (r: Outlet): AksiGeser[] => {
    if (editMode || r.klon) return []   // outlet cloning milik frontliner lain
    const lepas: AksiGeser[] = sisir
      ? (r.dipanggil && !r.baru && !visited.has(r.id) ? [{ label: 'Lepas', icon: 'minus', warna: 'jingga', jalan: () => lepasSisir(r) }] : [])
      : (r.tambahan || []).filter(t => t.created_by === me.id).map(t => ({ label: `Lepas ${kodeRayon(t.rayon)}`, icon: 'minus', warna: 'jingga', jalan: () => lepasRayon(r, t.rayon) }))
    return [{ label: 'Edit', icon: 'edit', warna: 'biru', jalan: () => editOutlet(r) }, ...lepas, { label: 'Hapus', icon: 'trash', warna: 'merah', jalan: () => hapus(r) }]
  }
  const saranJadwal = !sisir && !terkunci && rayonJadwal.length > 0 && !rayonJadwal.includes(rayon) ? rayonJadwal[0] : null   // petunjuk saja: tidak mengubah pilihan sendiri

  return (<>
    {form && <OutletForm me={me} sisir={sisir} murni={!!jadwal?.murni} rayon={terkunci && rayonJadwal.length ? rayonJadwal[0] : rayon} rayonKunci={terkunci} pos={pos} outlet={form === 'new' ? null : form} onClose={() => { sebelumEdit.current = null; setForm(null) }} onSaved={() => { const lama = sebelumEdit.current; sebelumEdit.current = null; if (lama) batalEdit.tampil(`${lama.name} diperbarui`, () => urungkanEdit(lama)); const id = form !== 'new' ? form?.id : null; setForm(null); onReload(true); onToast('Outlet tersimpan'); if (id) { setSavedId(id); setTimeout(() => setSavedId(null), 2000) } }}
      onDeleted={(r: string) => { setForm(null); setEditMode(false); onReload(); onToast(r === 'deleted' ? 'Outlet dihapus' : 'Outlet dinonaktifkan') }} />}
    {menu && <div className={`drawer ${closingMenu ? 'out' : ''}`} onClick={closeMenu}><div onClick={e => e.stopPropagation()}>
      <h3>Menu</h3>
      <a onClick={() => { closeMenu(); setEditMode(true); buzz(25) }}><Icon name="edit" size={20} /> Edit Outlet</a>
      <a aria-busy={lokMuat} aria-disabled={lokMuat} onClick={() => { if (lokMuat) return; buzz(10); getPos(); onReload(true) }}>{lokMuat ? <span className="spinner" aria-hidden="true" /> : <Icon name="refresh" size={20} />} {lokMuat ? 'Memperbarui lokasi…' : 'Perbarui lokasi'}</a>
      <a onClick={() => { closeMenu(); dlg.alert({ title: 'TaskPro', message: 'Aplikasi kunjungan dan penjualan Taskforce.' }) }}><Icon name="info" size={20} /> About</a></div></div>}
    {sheetRayon && <RayonSheet rayon={rayon} jadwal={rayonJadwal} perRayon={perRayon} onPilih={r => { setRayon(r); localStorage.setItem('rayon', String(r)); buzz(10) }} onClose={() => setSheetRayon(false)} />}
    {sheetLain && tujuanLain.length > 0 && <OutletLainSheet me={me} targets={tujuanLain} onClose={() => setSheetLain(false)} onChanged={() => onReload(true)} onToast={onToast} />}
    {sheetLama && <OutletLamaSheet murni={!!jadwal?.murni} me={me} tz={tz} pos={pos} diDaftar={new Set(rows.map(r => r.id))} dikunjungi={visited} rayonHariIni={jadwal?.rayon || []} keluar={keluar} onClose={() => setSheetLama(false)} onChanged={() => onReload(true)} />}
    <PullRefresh aktif={!editMode && !form && !sheetRayon && !sheetLain && !sheetLama && !pilihTambah} onRefresh={onSegarkan} />
    <div className={`ph-head light sambung ${editMode ? 'editing' : ''}`}>
      <div className="hrow">
        <button className="icon" aria-label="Menu" onClick={() => setMenu(true)}><Icon name="dots" /></button>
        <div className="ph-judul">
          <h1>{editMode ? 'Edit Outlet' : 'Input Selling'}</h1>
          {!editMode && <span className="ph-progres"><span className={`ph-angka ${selesai ? 'done' : ''}`} role="progressbar" aria-label="Progres kunjungan" aria-valuemin={0} aria-valuemax={rows.length} aria-valuenow={done}>{selesai && <Icon name="check" size={13} />}{sisir ? done : `${done}/${rows.length}`}</span> {sisir ? 'dikunjungi hari ini' : 'dikunjungi'}</span>}
        </div>
        {editMode
          ? <button className="donebtn" onClick={() => setEditMode(false)}><Icon name="check" size={18} /> Selesai</button>
          : sisir ? null
          : terkunci
            ? <div className="rayon-kunci" role="status" aria-label={`Rayon dikunci mengikuti jadwal: ${namaRayon}`} title="Rayon mengikuti jadwal yang ditetapkan admin"><Icon name="lock" size={16} />{namaRayon}</div>
            : <button className="rayonbtn" aria-label={`Rayon ${namaRayon}, ketuk untuk mengganti`} aria-haspopup="dialog" onClick={() => setSheetRayon(true)}>{namaRayon}<Icon name="chevron" size={16} className="rot90" /></button>}
      </div>
      {editMode && <div className="editbanner" role="status"><Icon name="alert" size={16} /> Mode edit · check-in dinonaktifkan</div>}
    </div>
    <div className="bigtitle lengkung" aria-hidden="true"><Ombak kunci="input" /></div>
    <label className="searchfield cari-lengkung"><Icon name="search" size={20} />
      <input type="search" enterKeyHint="search" aria-label="Cari outlet" placeholder="Cari outlet…" value={q} onChange={e => setQ(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur() }} />
      {q && <button type="button" aria-label="Hapus pencarian" onClick={() => setQ('')}><Icon name="close" size={18} /></button>}
    </label>
    {!editMode && pilihan}
    {!editMode && terkunci && jadwal?.minggu != null && jadwal.hari != null && <div className="jadwal-hint light"><Icon name="lock" size={14} /> Jadwal dikunci · {labelHari(jadwal.minggu, jadwal.hari)}</div>}
    {!editMode && saranJadwal && <div className="jadwal-hint light"><Icon name="info" size={14} /> Jadwal hari ini {ringkasRayon(rayonJadwal)}
      <button type="button" onClick={() => { setRayon(saranJadwal); localStorage.setItem('rayon', String(saranJadwal)) }}>Pakai {kodeRayon(saranJadwal)}</button></div>}
    {bar}
    {err && <p className="err" role="alert" style={{ padding: '8px 16px', margin: 0 }}>{err}</p>}
    {loading ? <SkelRows n={6} /> : list.length === 0 && luring ? <div className="empty kosong-daftar"><b>Daftar outlet butuh sinyal</b><p className="muted">Check-in baru bisa dilakukan setelah sinyal kembali. Check-out yang tersimpan di HP akan terkirim otomatis.</p></div>
      : terkunci && rayonJadwal.length === 0 ? <div className="empty kosong-daftar"><b>Tidak ada jadwal kunjungan hari ini</b><p className="muted">Jadwal Anda dikunci oleh admin dan hari ini tidak ada rayon yang dijadwalkan. Hubungi MDS atau MDM jika ini keliru.</p></div>
      : list.length === 0 && q.trim() ? <div className="empty kosong-daftar"><b>Outlet tidak ditemukan</b><p className="muted">Tidak ada outlet di {namaRayon} yang cocok dengan “{q.trim()}”.</p></div>
      : list.length === 0 && sisir ? <div className="empty kosong-daftar"><b>Daftar hari ini masih kosong</b><p className="muted">Tekan tombol + untuk menambah outlet baru atau memanggil outlet lama.</p></div>
      : list.length === 0 ? <div className="empty kosong-daftar"><b>Belum ada outlet di rayon {namaRayon}</b><p className="muted">{terkunci && !dariSisir ? 'Hubungi MDS atau MDM untuk menambahkan outlet di rayon jadwal Anda.' : dariSisir ? 'Tambah outlet dengan tombol + di kanan bawah.' : 'Pilih rayon lain, atau tambah outlet baru dengan tombol + di kanan bawah.'}</p></div>
      : urut.map((r, i) => {
        const dekat = r.lat != null && r.d != null && r.d <= 50
        const rs = r.rayons || [], ganda = rs.length > 1
        const aksi = aksiBaris(r)
        const baris = <div className={`item ${r.lat == null ? 'nolat-row' : ''} ${savedId === r.id ? 'flash' : ''}`} style={{ ['--i' as string]: Math.min(i, 10) }} onClick={() => !busy && (editMode ? setForm(r) : onMasuk(r))}>
          <div className={`dist ${r.lat == null ? 'nolat' : dekat ? 'near' : ''}`} title={r.lat == null ? 'Lokasi outlet belum ada' : undefined}>{busyId === r.id ? <span className="spinner" /> : r.lat == null ? <Icon name="alert" size={24} /> : r.d == null ? '?' : fmt(r.d)}</div>
          <div className="grow"><span className="onama"><b className="oname">{r.name}</b>
            {ganda && <span className="ralur">{r.rayon && <><span className="rasal" role="img" aria-label={`Rayon asal ${kodeRayon(r.rayon)}`}>{kodeRayon(r.rayon)}</span><span className="rpanah" aria-hidden="true">→</span></>}<RayonBulat rayons={rs} utama={r.rayon} /></span>}{r.klon && <span className="badge" title="Outlet ini juga dicover frontliner lain (cloning)">CLONING</span>}{visited.has(r.id) && <span className="badge ok"><Icon name="check" size={12} /> SUDAH</span>}</span>
            <div className="addr" title={r.address}>{ringkasAlamat(r.address)}</div>
            {r.lat == null && <div className="nolat-msg"><Icon name="alert" size={14} /> Lokasi outlet belum ada</div>}</div>
          {editMode ? <span className="rowact edit" aria-hidden="true"><Icon name="edit" size={18} /></span>
            : dekat ? <button type="button" className="masuk" disabled={busy} onClick={e => { e.stopPropagation(); onMasuk(r) }}>Masuk</button>
            : r.lat != null && <a className="rute" aria-label={`Rute ke ${r.name}`} target="_blank" rel="noreferrer" onClick={e => e.stopPropagation()} href={`https://www.google.com/maps/dir/?api=1&destination=${r.lat},${r.long}`}><Icon name="nav" size={16} /> Rute</a>}
        </div>
        return <Fragment key={r.id}>
          {baru.length > 0 && i === 0 && <div className="sec-lbl lain" role="heading" aria-level={2}>Outlet baru hari ini <span>{baru.length}</span></div>}
          {sisir && i === baru.length && <div className="sec-lbl asli" role="heading" aria-level={2}>Outlet lama hari ini <span>{urut.length - baru.length}</span></div>}
          {tambah.length > 0 && i === 0 && <div className="sec-lbl lain" role="heading" aria-level={2}>Outlet ganda <span>{tambah.length}</span></div>}
          {i === 0 && !editMode && <p className="sw-lepas-petunjuk">Geser outlet ke kiri untuk aksi lainnya</p>}
          {tambah.length > 0 && asli.length > 0 && i === tambah.length && <div className="sec-lbl asli" role="heading" aria-level={2}>Outlet rayon {namaRayon} <span>{asli.length}</span></div>}
          {aksi.length ? <GeserAksi aksi={aksi} nama={r.name} contoh={i === 0}>{baris}</GeserAksi> : baris}</Fragment>
      })}
    {pilihTambah && bisaLain && <>
      <div className="fab-latar" aria-hidden="true" onClick={() => setPilihTambah(false)} />
      <div className="fab-menu" role="group" aria-label="Pilihan tambah outlet">
        <button type="button" onClick={() => { setPilihTambah(false); if (sisir) setSheetLama(true); else setSheetLain(true) }}><Icon name="search" size={20} /> {sisir ? 'Outlet lama' : 'Outlet dari rayon lain'}</button>
        <button type="button" autoFocus onClick={() => { setPilihTambah(false); setForm('new') }}><Icon name="plus" size={20} /> Outlet baru</button>
      </div>
    </>}
    {tunda.node}{batalEdit.node}
    {!editMode && <button type="button" className={`fab ${pilihTambah && bisaLain ? 'buka' : ''}`} aria-label="Tambah outlet" aria-expanded={bisaLain ? pilihTambah : undefined} onClick={tekanTambah}><Icon name="plus" size={26} /></button>}
  </>)
}
