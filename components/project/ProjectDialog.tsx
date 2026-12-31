'use client'
import PilihTanggal from '../ui/PilihTanggal'
import Pilih from '../ui/Pilih'
import { useEffect, useMemo, useRef, useState } from 'react'
import Icon from '../Icon'
import { Switch } from '../Switch'
import { useDialog } from '../Dialog'
import { inisial } from '../mds/AkunCard'
import type { Fl, Prod, Proj } from './ProjectRow'
import { KOLOM_BIAYA, bersihkanAngka, cariSdm, hariEfektif, hariKerjaOtomatis, kunciForm, namaPeriode, nilaiRatio, periksaProject, persen, ringkasBiaya, rupiah, sdmTersedia, susunBiaya, tampilAngka, costRatio,
  type FormProject, type HariPerMinggu, type KunciBiaya } from '../../lib/project'

export type Awal = FormProject
export type Kirim = { p_name: string; p_sdm: string[]; p_produk: string[]; p_fokus: string[]; p_biaya: ReturnType<typeof susunBiaya> }

// Popup satu project: nama, frontliner, biaya project (periode, hari kerja, gaji, bensin, makan, sewa motor, insentif), produk, dan produk fokus.
// Dipakai untuk membuat project baru maupun melihat/mengubah yang ada. Biaya hanya muncul di sini, dan popup hanya bisa dibuka MDS, RMDM, dan MDM.
export default function ProjectDialog({ proj, kode, fls, cabangId, katalog, awal, omzet, lain, produkLain, tabAwal = 'sdm', pilihAwal = false, onSimpan, onHapus, onTutup }: {
  proj: Proj | null; kode: string; fls: Fl[]; cabangId: string; katalog: Prod[]; awal: Awal
  omzet: Record<string, number> | null                     // omzet per SDM pada periode tersimpan (null = belum/ tidak tersedia)
  lain: Proj[]; produkLain: Record<string, string[]>       // project lain di cabang yang sama, untuk menyalin daftar produk
  tabAwal?: 'sdm' | 'biaya' | 'produk'
  pilihAwal?: boolean                                      // tab Produk langsung membuka layar memilih produk dari katalog
  onSimpan: (k: Kirim) => Promise<string | null>; onHapus?: () => void; onTutup: () => void }) {
  const dlg = useDialog()
  const baru = !proj
  // Hari kerja tersimpan yang sama dengan hitungan kalender dianggap "otomatis"; selain itu dianggap isian manual.
  const mula = useMemo(() => {
    const t = hariKerjaOtomatis(awal.periode, 5), e = hariKerjaOtomatis(awal.periode, 6), h = awal.hari.trim()
    const mgg: HariPerMinggu = h !== '' && Number(h) === t && Number(h) !== e ? 5 : 6
    return { mgg, hari: h !== '' && Number(h) === hariKerjaOtomatis(awal.periode, mgg) ? '' : h }
  }, [])   // eslint-disable-line react-hooks/exhaustive-deps
  const [nama, setNama] = useState(awal.nama)
  const [sdm, setSdm] = useState<string[]>(awal.sdm)
  const [produk, setProduk] = useState<string[]>(awal.produk)
  const [fokus, setFokus] = useState<string[]>(awal.fokus)
  const [periode, setPeriode] = useState(awal.periode)
  const [hari, setHari] = useState(mula.hari)
  const [mgg, setMgg] = useState<HariPerMinggu>(mula.mgg)
  const [biaya, setBiaya] = useState(awal.biaya)
  const [cari, setCari] = useState('')
  const [cariOrang, setCariOrang] = useState('')
  const [galat, setGalat] = useState('')
  const [tab, setTab] = useState<'sdm' | 'biaya' | 'produk'>(tabAwal)
  const [pilih, setPilih] = useState(pilihAwal)   // tab Produk: false = daftar produk project, true = layar memilih produk dari katalog
  const [sibuk, setSibuk] = useState(false)
  const kotak = useRef<HTMLDivElement>(null)
  const kunciAwal = useMemo(() => kunciForm(awal, mula.mgg), [])   // eslint-disable-line react-hooks/exhaustive-deps
  const form: FormProject = { nama, sdm, produk, fokus, periode, hari, biaya }
  const berubah = kunciForm(form, mgg) !== kunciAwal

  // Halaman di belakang dikunci selama popup terbuka; fokus pindah ke popup dan kembali ke tombol pembuka saat ditutup.
  useEffect(() => {
    const h = document.documentElement, lama = { o: h.style.overflow, p: h.style.paddingRight }, balik = document.activeElement as HTMLElement | null
    const lebar = window.innerWidth - h.clientWidth
    h.style.overflow = 'hidden'; if (lebar > 0) h.style.paddingRight = lebar + 'px'
    kotak.current?.querySelector<HTMLElement>('input')?.focus()
    return () => { h.style.overflow = lama.o; h.style.paddingRight = lama.p; balik?.focus?.() }
  }, [])

  async function tutup() {
    if (berubah && !(await dlg.confirm({ title: 'Buang perubahan?', okText: 'Buang', cancelText: 'Lanjut mengisi', tone: 'danger', icon: 'alert', message: 'Isian di project ini belum disimpan.' }))) return
    onTutup()
  }

  // ===== SDM =====
  const info = (id: string) => fls.find(f => f.id === id)
  const bebas = useMemo(() => sdmTersedia(fls, cabangId, proj?.id ?? null, sdm), [fls, cabangId, proj, sdm])
  const tampilBebas = useMemo(() => cariSdm(bebas, cariOrang), [bebas, cariOrang])
  const anggota = sdm.map(id => info(id)).filter((x): x is Fl => !!x)
  const tambahSdm = (id: string) => setSdm(s => s.includes(id) ? s : [...s, id])
  const tambahSemua = () => setSdm(s => [...s, ...tampilBebas.map(f => f.id).filter(id => !s.includes(id))])

  // ===== Biaya =====
  const ubahBiaya = (k: KunciBiaya, v: string) => setBiaya(b => ({ ...b, [k]: bersihkanAngka(v) }))
  const otomatis = hariKerjaOtomatis(periode, mgg)
  const hariTampil = hari.trim() !== '' ? hari : String(otomatis)
  const omzetPakai = omzet && periode === awal.periode ? omzet : null      // omzet hanya cocok dengan periode yang tersimpan
  const ring = ringkasBiaya(form, mgg, omzetPakai)
  const ubahPeriode = (v: string) => { setPeriode(v); setHari('') }
  const ubahMgg = (v: HariPerMinggu) => { setMgg(v); setHari('') }

  // ===== Produk =====
  // Produk yang dibawa frontliner = daftar "Produk project" (kanan). Urutannya (atas ke bawah) adalah urutan yang dilihat frontliner di
  // stok pembawaan dan penjualan. Katalog (kiri) hanya menampilkan produk yang BELUM masuk project, jadi daftar tidak memanjang.
  const tambahProduk = (id: string) => setProduk(p => p.includes(id) ? p : [...p, id])
  const lepasProduk = async (id: string) => {
    const nm = katalog.find(k => k.id === id)?.product || 'Produk ini'
    if (!(await dlg.confirm({ title: 'Lepas produk?', okText: 'Lepas', tone: 'danger', icon: 'alert', message: `${nm} akan dilepas dari project ini.` }))) return
    setProduk(p => p.filter(x => x !== id)); setFokus(f => f.filter(x => x !== id))
  }
  const togFokus = (id: string, on: boolean) => setFokus(f => on ? (f.includes(id) ? f : [...f, id]) : f.filter(x => x !== id))
  const geser = (id: string, arah: -1 | 1) => setProduk(p => { const i = p.indexOf(id), j = i + arah; if (i < 0 || j < 0 || j >= p.length) return p; const n = [...p]; [n[i], n[j]] = [n[j], n[i]]; return n })
  const salinDari = (pid: string) => { const ids = produkLain[pid] || []; setProduk(p => [...p, ...ids.filter(x => !p.includes(x) && katalog.some(k => k.id === x && k.active !== false))]) }
  // Produk project, sesuai urutan daftar (produk yang kini nonaktif tetap terlihat supaya bisa dilepas).
  const terpilih = useMemo(() => produk.map(id => katalog.find(k => k.id === id)).filter((x): x is Prod => !!x), [katalog, produk])
  // Katalog aktif yang belum masuk project, difilter pencarian, lalu dikelompokkan per kategori (urut abjad; "Tanpa kategori" paling bawah).
  const TANPA = 'Tanpa kategori'
  const [tutupKat, setTutupKat] = useState<string[]>([])   // kategori yang sedang dilipat (diabaikan saat mencari)
  const tersedia = useMemo(() => {
    const k = cari.trim().toLowerCase()
    return katalog.filter(x => x.active !== false && !produk.includes(x.id)).filter(x => !k || `${x.product} ${x.brand || ''} ${x.category_product || ''}`.toLowerCase().includes(k))
      .sort((a, b) => a.product.localeCompare(b.product))
  }, [katalog, cari, produk])
  const daftar = useMemo(() => {
    const k = cari.trim().toLowerCase()
    return katalog.filter(x => (x.active !== false || produk.includes(x.id)) && (!k || `${x.product} ${x.brand || ''} ${x.category_product || ''}`.toLowerCase().includes(k)))
      .sort((a, b) => a.product.localeCompare(b.product))
  }, [katalog, cari, produk])
  const kelompok = useMemo(() => {
    const m = new Map<string, Prod[]>()
    for (const x of daftar) { const kat = (x.category_product || '').trim() || TANPA; m.set(kat, [...(m.get(kat) || []), x]) }
    return [...m.entries()].sort(([a], [b]) => a === TANPA ? 1 : b === TANPA ? -1 : a.localeCompare(b))
  }, [daftar])
  const lipat = (kat: string) => setTutupKat(s => s.includes(kat) ? s.filter(x => x !== kat) : [...s, kat])
  const tambahKelompok = (ids: string[]) => setProduk(p => [...p, ...ids.filter(id => !p.includes(id))])
  const tambahSemuaProduk = () => setProduk(p => [...p, ...tersedia.map(x => x.id).filter(id => !p.includes(id))])

  async function simpan() {
    const e = periksaProject(form, baru, mgg)
    if (e) { setGalat(e); if (/produk/i.test(e)) { setTab('produk'); setPilih(false) } else if (/periode|hari kerja/i.test(e)) setTab('biaya'); return }
    const keluar = proj ? awal.sdm.filter(a => !sdm.includes(a)) : []
    const lepas = proj ? awal.produk.filter(a => !produk.includes(a)) : []
    if (baru || keluar.length || lepas.length) {
      const ok = await dlg.confirm({
        title: baru ? 'Buat project ini?' : 'Simpan perubahan project?', okText: baru ? 'Buat project' : 'Simpan', tone: 'default', icon: 'check',
        message: <>
          <b>{nama.trim()}</b> · cabang {kode}<br />
          {sdm.length > 0 ? `${sdm.length} frontliner` : 'Belum ada frontliner (bisa menyusul)'} · {hariEfektif(form, mgg)} hari kerja · {namaPeriode(periode)}<br />
          Total biaya {rupiah(ring.total)}<br />
          {produk.length} produk · {fokus.length} fokus
          {keluar.length > 0 && <><br /><span className="err">{keluar.length} frontliner dikeluarkan dari project.</span></>}
          {lepas.length > 0 && <><br /><span className="err">{lepas.length} produk dilepas dari project (fokusnya ikut lepas).</span></>}
        </> })
      if (!ok) return
    }
    setGalat(''); setSibuk(true)
    const msg = await onSimpan({ p_name: nama.trim(), p_sdm: sdm, p_produk: produk, p_fokus: fokus, p_biaya: susunBiaya(form, mgg) })
    setSibuk(false)
    if (msg) setGalat(msg)
  }
  function tombol(e: React.KeyboardEvent) {
    if (e.key === 'Escape') { e.stopPropagation(); void tutup() }
    else if (e.key === 'Tab') {   // fokus tidak keluar dari popup
      const f = Array.from(kotak.current!.querySelectorAll<HTMLElement>('button,input,select')).filter(x => !(x as HTMLInputElement).disabled && x.offsetParent !== null)
      if (!f.length) return
      const a = f[0], z = f[f.length - 1]
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus() } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus() }
    }
  }

  const tabs: [typeof tab, string][] = [
    ['sdm', 'Frontliner'],
    ['biaya', 'Biaya'],
    ['produk', 'Produk'],
  ]

  return (
    <div className="overlay pm-overlay" onMouseDown={e => e.target === e.currentTarget && void tutup()} onKeyDown={tombol}>
      <div className="pmodal" role="dialog" aria-modal="true" aria-labelledby="pm-judul" ref={kotak}>
        <header className="pm-head">
          <div><h3 id="pm-judul">{baru ? 'Buat project baru' : proj!.name}</h3><p className="muted">{baru ? 'Project baru' : 'Detail project'} · cabang {kode}</p></div>
          <button type="button" className="ghost iconbtn" aria-label="Tutup" onClick={() => void tutup()}><Icon name="close" size={18} /></button>
        </header>

        <div className="pm-top">
          <label className="fld" style={{ margin: 0 }}><span className="label">Nama project</span>
            <input value={nama} onChange={e => { setNama(e.target.value); setGalat('') }} placeholder="mis. Taskforce Beverage Pulogadung Des 2026" maxLength={120} aria-invalid={galat.startsWith('Nama')} /></label>
          <div className="pm-tabs" role="tablist" aria-label="Bagian project">
            {tabs.map(([k, t]) => <button key={k} type="button" role="tab" id={`pm-tab-${k}`} aria-selected={tab === k} aria-controls={`pm-pnl-${k}`} className={tab === k ? 'on' : ''} onClick={() => { setTab(k); setPilih(false) }}>
              <span>{t}</span></button>)}
          </div>
        </div>

        <div className="pm-body">
          {tab === 'sdm' && <section className="pm-sec pm-tabpanel" role="tabpanel" id="pm-pnl-sdm" aria-labelledby="pm-tab-sdm">
            <div className="pm-dua">
              <div className="pm-kolom" role="group" aria-label="Frontliner tersedia">
                <div className="pm-kolom-h"><span>Tersedia di cabang {kode} <span className="cnt">{bebas.length}</span></span>
                  {tampilBebas.length > 1 && <button type="button" className="pm-link" onClick={tambahSemua}>{cariOrang.trim() ? `Tambah ${tampilBebas.length} hasil` : 'Tambah semua'}</button>}</div>
                <div className="pm-panel">
                <label className="pm-cari2"><Icon name="search" size={16} />
                  <input type="search" aria-label="Cari frontliner" placeholder="Cari nama atau ID frontliner" value={cariOrang} onChange={e => setCariOrang(e.target.value)} autoComplete="off" /></label>
                <ul className="pm-daftar" aria-label="Daftar frontliner tersedia">
                  {tampilBebas.map(f => <li key={f.id} className="pm-item">
                    <span className="lrow-ic" aria-hidden="true">{inisial(f.nama)}</span>
                    <span className="lrow-tx"><b>{f.nama}</b><small>{f.user_id}</small></span>
                    <button type="button" className="pm-add" aria-label={`Tambah ${f.nama}`} onClick={() => tambahSdm(f.id)}><Icon name="plus" size={14} /> Tambah</button>
                  </li>)}
                  {tampilBebas.length === 0 && <li className="pm-kosong"><Icon name="users" size={22} />
                    {cariOrang.trim() ? <span>Tidak ada hasil untuk “{cariOrang.trim()}”.</span> : bebas.length === 0 && fls.some(f => f.cabang_id === cabangId) ? <span>Semua frontliner cabang ini sudah masuk project.</span> : <span>Belum ada frontliner di cabang ini.</span>}</li>}
                </ul>
                </div>
              </div>
              <div className="pm-kolom" role="group" aria-label="Anggota project">
                <div className="pm-kolom-h"><span>Anggota project <span className="cnt">{anggota.length}</span></span></div>
                <div className="pm-panel">
                <ul className="pm-daftar pm-anggota" aria-label="Daftar anggota project">
                  {anggota.map(f => {
                    const om = omzetPakai ? omzetPakai[f.id] || 0 : null, r = om == null || ring.perSdm <= 0 ? null : costRatio(ring.perSdm, om)
                    return <li key={f.id} className="pm-item">
                      <span className="lrow-ic" aria-hidden="true">{inisial(f.nama)}</span>
                      <span className="lrow-tx"><b>{f.nama}</b><small>{f.user_id}</small></span>
                      {om != null && <span className={`pm-ratio ${nilaiRatio(r)}`} title={`Omzet ${rupiah(om)} · biaya ${rupiah(ring.perSdm)}`}>Cost ratio <b>{persen(r)}</b></span>}
                      <button type="button" className="pm-out" aria-label={`Keluarkan ${f.nama} dari project`} onClick={() => setSdm(x => x.filter(y => y !== f.id))}>Keluarkan</button>
                    </li>
                  })}
                  {anggota.length === 0 && <li className="pm-kosong"><Icon name="user" size={22} /><span>Belum ada anggota.</span></li>}
                </ul>
                </div>
              </div>
            </div>
          </section>}

          {tab === 'biaya' && <section className="pm-sec pm-tabpanel" role="tabpanel" id="pm-pnl-biaya" aria-labelledby="pm-tab-biaya">
            <div className="pm-blok">
              <h4 className="pm-bt">Periode</h4>
              <div className="pm-periode">
                <label className="fld"><span className="label">Bulan</span>
                  <PilihTanggal jenis="month" value={periode} onChange={e => ubahPeriode(e.target.value)} aria-label="Periode biaya" /></label>
                <label className="fld"><span className="label">Hari kerja</span>
                  <input inputMode="numeric" autoComplete="off" aria-label="Hari kerja" value={hariTampil} onChange={e => setHari(e.target.value.replace(/\D/g, '').slice(0, 2))} /></label>
                <label className="fld"><span className="label">Kalender</span>
                  <Pilih value={mgg} aria-label="Hari kerja per minggu" onChange={e => ubahMgg(Number(e.target.value) as HariPerMinggu)}>
                    <option value={6}>Senin–Sabtu</option><option value={5}>Senin–Jumat</option></Pilih></label>
              </div>
              {hari.trim() !== '' && <p className="pm-hari">Hari kerja diisi manual. <button type="button" className="pm-link" onClick={() => setHari('')}>Pakai otomatis ({otomatis})</button></p>}
            </div>
            <div className="pm-blok">
              <h4 className="pm-bt">Komponen biaya</h4>
              <div className="pm-bgrid">{KOLOM_BIAYA.map(([k, label, satuan]) => <label key={k} className="fld"><span className="label">{label} <span className="pm-unit">{satuan}</span></span>
                <span className="pm-rp"><i aria-hidden="true">Rp</i><input inputMode="numeric" autoComplete="off" aria-label={label} value={tampilAngka(biaya[k])} placeholder="0" onChange={e => ubahBiaya(k, e.target.value)} /></span></label>)}</div>
            </div>
            <div className="pm-blok">
              <h4 className="pm-bt">Rincian</h4>
              <dl className="pm-rincian" aria-label="Rincian biaya project">
                {ring.baris.map(b => <div key={b.kunci} className="pm-rr"><dt>{b.label}<small>{b.rumus}</small></dt><dd>{rupiah(b.jumlah)}</dd></div>)}
                <div className="pm-rr total"><dt>Total biaya project</dt><dd>{rupiah(ring.total)}</dd></div>
                {sdm.length > 0 && <div className="pm-rr"><dt>Biaya per frontliner</dt><dd>{rupiah(ring.perSdm)}</dd></div>}
                {ring.omzet != null && <div className="pm-rr"><dt>Omzet {namaPeriode(awal.periode)}</dt><dd>{rupiah(ring.omzet)}</dd></div>}
                {ring.omzet != null && <div className="pm-rr"><dt>Cost ratio project</dt><dd><span className={`pm-ratio ${nilaiRatio(ring.ratio)}`}><b>{persen(ring.ratio)}</b></span></dd></div>}
              </dl>
            </div>
          </section>}

          {tab === 'produk' && <section className="pm-sec pm-tabpanel" role="tabpanel" id="pm-pnl-produk" aria-labelledby="pm-tab-produk">
            {!pilih ? <>
              <div className="projsech"><span className="pm-sumprod"><b>{produk.length}</b> produk · <b>{fokus.length}</b> fokus</span>
                <span className="pm-prodaksi">
                  {lain.length > 0 && <Pilih className="addsel quiet" value="" aria-label="Salin produk dari project lain" onChange={e => e.target.value && salinDari(e.target.value)}>
                    <option value="">Salin dari project lain…</option>{lain.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</Pilih>}
                  <button type="button" className="pm-tambahprod" onClick={() => setPilih(true)} disabled={katalog.length === 0}><Icon name="plus" size={16} /> Tambah produk</button>
                </span></div>
              {katalog.length === 0 && <p className="pm-kosong flat">Katalog produk masih kosong.</p>}
              <div className="pm-panel flow" role="group" aria-label="Produk yang dibawa">
                <ul className="pm-daftar pm-anggota" aria-label="Daftar produk project">
                  {terpilih.map((x, i) => <li key={x.id} className={`pm-item pm-pitem ${fokus.includes(x.id) ? 'fokus' : ''}`}>
                    <span className="pm-no" aria-hidden="true">{i + 1}</span>
                    <span className="lrow-tx"><b>{x.product}</b><small>{[x.brand, x.active === false ? 'nonaktif' : ''].filter(Boolean).join(' · ') || ' '}</small></span>
                    <label className="pm-fokus"><Switch label={`Fokus ${x.product}`} checked={fokus.includes(x.id)} onChange={v => togFokus(x.id, v)} /><span>Produk fokus</span></label>
                    <span className="pm-geser">
                      <button type="button" className="pm-ic" aria-label={`Naikkan ${x.product}`} title="Naikkan urutan" disabled={i === 0} onClick={() => geser(x.id, -1)}><Icon name="naik" size={16} /></button>
                      <button type="button" className="pm-ic" aria-label={`Turunkan ${x.product}`} title="Turunkan urutan" disabled={i === terpilih.length - 1} onClick={() => geser(x.id, 1)}><Icon name="turun" size={16} /></button>
                      <button type="button" className="pm-out" aria-label={`Lepas ${x.product} dari project`} onClick={() => lepasProduk(x.id)}>Lepas</button>
                    </span>
                  </li>)}
                  {terpilih.length === 0 && <li className="pm-kosong"><Icon name="box" size={22} /><span>Belum ada produk di project ini.</span>
                    {katalog.length > 0 && <button type="button" className="pm-tambahprod" onClick={() => setPilih(true)}><Icon name="plus" size={16} /> Tambah produk</button>}</li>}
                </ul>
              </div>
            </> : <>
              <div className="pm-pilihbar">
                <b>Pilih produk <small aria-live="polite">{terpilih.length} dipilih</small></b>
                <span className="pm-prodaksi">
                  {tersedia.length > 1 && <button type="button" className="pm-link" onClick={tambahSemuaProduk}>{cari.trim() ? `Tambah ${tersedia.length} hasil` : 'Tambah semua'}</button>}
                  <button type="button" className="pm-selesai" onClick={() => { setPilih(false); setCari('') }}><Icon name="check" size={16} /> Selesai</button>
                </span>
              </div>
              {terpilih.length > 0 && <ul className="pm-terpilih" aria-label="Produk yang sudah dipilih">{terpilih.map(x => <li key={x.id} className="pm-item">
                <span className="lrow-tx"><b>{x.product}</b><small>{x.brand || ' '}</small></span>
                <button type="button" className="pm-add" aria-label={`Lepas ${x.product} dari project`} onClick={() => lepasProduk(x.id)}>Lepas</button>
              </li>)}</ul>}
              <div className="pm-panel" role="group" aria-label="Katalog produk">
                <label className="pm-cari2"><Icon name="search" size={16} />
                  <input type="search" aria-label="Cari produk" placeholder="Cari produk, brand, atau kategori" value={cari} onChange={e => setCari(e.target.value)} autoComplete="off" /></label>
                <ul className="pm-daftar" aria-label="Daftar katalog produk">
                  {kelompok.map(([kat, isi]) => {
                    const tutup = !cari.trim() && tutupKat.includes(kat)
                    return <li key={kat} className="pm-grup">
                      <div className="pm-grup-h">
                        <button type="button" className="pm-grup-t" aria-expanded={!tutup} onClick={() => lipat(kat)}><Icon name="chevron" size={14} /><b>{kat}</b></button>
                        {isi.length > 1 && isi.some(x => !produk.includes(x.id)) && <button type="button" className="pm-link" aria-label={`Tambah semua produk ${kat}`} onClick={() => tambahKelompok(isi.map(x => x.id))}>Tambah semua</button>}
                      </div>
                      {!tutup && <ul className="pm-grup-isi">{isi.map(x => { const on = produk.includes(x.id); return <li key={x.id} className={`pm-item${on ? ' pm-on' : ''}`}>
                        <span className="lrow-tx"><b>{x.product}</b><small>{x.brand || ' '}</small></span>
                        <button type="button" className="pm-add" aria-pressed={on} aria-label={on ? `Lepas produk ${x.product}` : `Tambah produk ${x.product}`} onClick={() => on ? lepasProduk(x.id) : tambahProduk(x.id)}><Icon name={on ? 'check' : 'plus'} size={14} /> {on ? 'Ditambahkan' : 'Tambah'}</button>
                      </li> })}</ul>}
                    </li>
                  })}
                  {daftar.length === 0 && <li className="pm-kosong"><Icon name="box" size={22} />
                    {cari.trim() ? <span>Tidak ada hasil untuk “{cari.trim()}”.</span> : <span>Katalog kosong.</span>}</li>}
                </ul>
              </div>
            </>}
          </section>}
        </div>

        <footer className="pm-foot">
          {galat && <p className="err" role="alert">{galat}</p>}
          <div className="pm-aksi">
            {onHapus && <button type="button" className="ghost danger small" onClick={onHapus}><Icon name="trash" size={16} /> Hapus project</button>}
            <span className="pm-spasi" />
            <button type="button" className="ghost" onClick={() => void tutup()}>Batal</button>
            <button type="button" onClick={() => void simpan()} disabled={sibuk}>{sibuk ? 'Menyimpan…' : baru ? 'Buat project' : 'Simpan'}</button>
          </div>
        </footer>
      </div>
    </div>)
}
