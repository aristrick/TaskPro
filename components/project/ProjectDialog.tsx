'use client'
import { useEffect, useMemo, useRef, useState } from 'react'
import Icon from '../Icon'
import Combobox from '../Combobox'
import { Switch } from '../Switch'
import { useDialog } from '../Dialog'
import { inisial } from '../mds/AkunCard'
import type { Fl, Prod, Proj } from './ProjectRow'
import { KOLOM_BIAYA, costRatio, kunciForm, nilaiRatio, periksaProject, persen, ringkasBiaya, rupiah, sdmTersedia, susunSdm, tampilAngka, bersihkanAngka, totalBiaya, biayaKosong, type FormProject, type KunciBiaya, type SdmDipilih } from '../../lib/project'

export type Awal = FormProject
export type Kirim = { p_name: string; p_sdm: ReturnType<typeof susunSdm>; p_produk: string[]; p_fokus: string[] }

// Popup satu project: nama, SDM beserta biayanya, produk project, dan produk fokus. Dipakai untuk membuat project baru maupun melihat/mengubah yang ada.
// Biaya (gaji, bensin, makan, sewa motor, insentif) hanya muncul di halaman ini, dan halaman ini hanya bisa dibuka MDS, RMDM, dan MDM.
export default function ProjectDialog({ proj, kode, fls, cabangId, katalog, awal, omzet, lain, produkLain, onSimpan, onHapus, onTutup }: {
  proj: Proj | null; kode: string; fls: Fl[]; cabangId: string; katalog: Prod[]; awal: Awal
  omzet: Record<string, number> | null                     // omzet per SDM di project ini (null = belum/ tidak tersedia)
  lain: Proj[]; produkLain: Record<string, string[]>       // project lain di cabang yang sama, untuk menyalin daftar produk
  onSimpan: (k: Kirim) => Promise<string | null>; onHapus?: () => void; onTutup: () => void }) {
  const dlg = useDialog()
  const baru = !proj
  const [nama, setNama] = useState(awal.nama)
  const [sdm, setSdm] = useState<SdmDipilih[]>(awal.sdm)
  const [produk, setProduk] = useState<string[]>(awal.produk)
  const [fokus, setFokus] = useState<string[]>(awal.fokus)
  const [cari, setCari] = useState('')
  const [galat, setGalat] = useState('')
  const [sibuk, setSibuk] = useState(false)
  const kotak = useRef<HTMLDivElement>(null)
  const kunciAwal = useMemo(() => kunciForm(awal), [])   // eslint-disable-line react-hooks/exhaustive-deps
  const form: FormProject = { nama, sdm, produk, fokus }
  const berubah = kunciForm(form) !== kunciAwal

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
  const tersedia = sdmTersedia(fls, cabangId, proj?.id ?? null, sdm)
  const info = (id: string) => fls.find(f => f.id === id)
  const tambahSdm = (id: string) => setSdm(s => [...s, { id, biaya: biayaKosong() }])
  const ubahBiaya = (id: string, k: KunciBiaya, v: string) => setSdm(s => s.map(x => x.id === id ? { ...x, biaya: { ...x.biaya, [k]: bersihkanAngka(v) } } : x))
  const adaProduk = (id: string) => produk.includes(id)
  const togProduk = (id: string, on: boolean) => { setProduk(p => on ? [...p, id] : p.filter(x => x !== id)); if (!on) setFokus(f => f.filter(x => x !== id)) }
  const togFokus = (id: string, on: boolean) => setFokus(f => on ? [...f, id] : f.filter(x => x !== id))
  const salinDari = (pid: string) => { const ids = produkLain[pid] || []; setProduk(p => [...p, ...ids.filter(x => !p.includes(x) && katalog.some(k => k.id === x && k.active !== false))]) }

  // Daftar produk: katalog aktif, ditambah produk project yang kini nonaktif (supaya tetap terlihat dan bisa dilepas).
  const daftar = useMemo(() => {
    const k = cari.trim().toLowerCase()
    return katalog.filter(x => x.active !== false || produk.includes(x.id)).filter(x => !k || `${x.product} ${x.brand || ''}`.toLowerCase().includes(k))
      .sort((a, b) => Number(produk.includes(b.id)) - Number(produk.includes(a.id)) || a.product.localeCompare(b.product))
  }, [katalog, cari, produk])
  const ring = ringkasBiaya(sdm, omzet)

  async function simpan() {
    const e = periksaProject(form, baru)
    if (e) { setGalat(e); return }
    const keluar = proj ? awal.sdm.filter(a => !sdm.some(s => s.id === a.id)) : []
    const lepas = proj ? awal.produk.filter(a => !produk.includes(a)) : []
    if (baru || keluar.length || lepas.length) {
      const ok = await dlg.confirm({
        title: baru ? 'Buat project ini?' : 'Simpan perubahan project?', okText: baru ? 'Buat project' : 'Simpan', tone: 'default', icon: 'check',
        message: <>
          <b>{nama.trim()}</b> · cabang {kode}<br />
          {sdm.length} SDM · total biaya {rupiah(ring.biaya)}<br />
          {produk.length} produk · {fokus.length} fokus
          {keluar.length > 0 && <><br /><span className="err">{keluar.length} SDM dikeluarkan; biaya mereka di project ini ikut dihapus.</span></>}
          {lepas.length > 0 && <><br /><span className="err">{lepas.length} produk dilepas dari project (fokusnya ikut lepas).</span></>}
        </> })
      if (!ok) return
    }
    setGalat(''); setSibuk(true)
    const msg = await onSimpan({ p_name: nama.trim(), p_sdm: susunSdm(sdm), p_produk: produk, p_fokus: fokus })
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

  return (
    <div className="overlay pm-overlay" onMouseDown={e => e.target === e.currentTarget && void tutup()} onKeyDown={tombol}>
      <div className="pmodal" role="dialog" aria-modal="true" aria-labelledby="pm-judul" ref={kotak}>
        <header className="pm-head">
          <div><h3 id="pm-judul">{baru ? 'Buat project baru' : proj!.name}</h3><p className="muted">{baru ? 'Isi data project, lalu konfirmasi.' : 'Detail project'} · cabang {kode}</p></div>
          <button type="button" className="ghost iconbtn" aria-label="Tutup" onClick={() => void tutup()}><Icon name="close" size={18} /></button>
        </header>

        <div className="pm-body">
          <section className="pm-sec" aria-label="Nama project">
            <label className="fld" style={{ margin: 0 }}><span className="label">Nama project</span>
              <input value={nama} onChange={e => { setNama(e.target.value); setGalat('') }} placeholder="mis. Taskforce Beverage Pulogadung Des 2026" maxLength={120} aria-invalid={galat.startsWith('Nama')} /></label>
          </section>

          <section className="pm-sec" aria-label="SDM dan biaya">
            <h4 className="projsh"><Icon name="users" size={16} /> SDM dan biaya <span className="cnt">{sdm.length}</span></h4>
            <p className="pm-note"><Icon name="lock" size={14} /> Gaji dan biaya hanya terlihat oleh MDS, RMDM, dan MDM. Frontliner tidak bisa melihatnya.</p>
            <Combobox label="Tambah SDM" placeholder="+ Tambah SDM… (ketik untuk mencari)" kosong="Tidak ada SDM bebas di cabang ini" onPilih={tambahSdm}
              opsi={tersedia.map(f => ({ value: f.id, label: f.nama, sub: f.user_id }))} />
            <p className="pm-note">Hanya SDM cabang {kode} yang belum masuk project lain yang bisa ditambahkan. Pindah project: keluarkan dulu dari project asalnya.</p>
            {sdm.length === 0 && <p className="projempty">Belum ada SDM di project ini.</p>}
            <ul className="pm-sdm">{sdm.map(s => {
              const f = info(s.id), tot = totalBiaya(s.biaya), om = omzet ? omzet[s.id] || 0 : null, r = om == null ? null : costRatio(tot, om)
              return <li key={s.id} className="pm-kartu">
                <div className="pm-kartu-h">
                  <span className="lrow-ic" aria-hidden="true">{inisial(f?.nama || '?')}</span>
                  <span className="lrow-tx"><b>{f?.nama || 'SDM'}</b><small>{f?.user_id}</small></span>
                  <button type="button" className="lrow-act" aria-label={`Keluarkan ${f?.nama} dari project`} onClick={() => setSdm(x => x.filter(y => y.id !== s.id))}>Keluarkan</button>
                </div>
                <div className="pm-biaya">{KOLOM_BIAYA.map(([k, label]) => <label key={k} className="fld"><span className="label">{label}</span>
                  <span className="pm-rp"><i aria-hidden="true">Rp</i><input inputMode="numeric" autoComplete="off" aria-label={`${label} ${f?.nama}`} value={tampilAngka(s.biaya[k])} placeholder="0" onChange={e => ubahBiaya(s.id, k, e.target.value)} /></span></label>)}</div>
                <div className="pm-kartu-f"><span>Total biaya <b>{rupiah(tot)}</b></span>
                  {om != null && <span>Omzet <b>{rupiah(om)}</b></span>}
                  {om != null && <span className={`pm-ratio ${nilaiRatio(r)}`} title="Total biaya dibagi omzet">Cost ratio <b>{persen(r)}</b></span>}</div>
              </li>
            })}</ul>
            {sdm.length > 0 && <div className="pm-total" aria-label="Ringkasan biaya project">
              <span>Total biaya <b>{rupiah(ring.biaya)}</b></span>
              {ring.omzet != null && <span>Total omzet <b>{rupiah(ring.omzet)}</b></span>}
              {ring.omzet != null && <span className={`pm-ratio ${nilaiRatio(ring.ratio)}`}>Cost ratio project <b>{persen(ring.ratio)}</b></span>}</div>}
            {!baru && omzet == null && <p className="pm-note">Cost ratio belum bisa dihitung (jalankan 26_migration.sql atau muat ulang).</p>}
            {baru && <p className="pm-note">Cost ratio muncul setelah project berjalan dan ada penjualan.</p>}
          </section>

          <section className="pm-sec" aria-label="Produk project">
            <div className="projsech"><h4 className="projsh"><Icon name="box" size={16} /> Produk project <span className="cnt">{produk.length}</span><span className="cnt" title="Produk fokus">{fokus.length} fokus</span></h4>
              {lain.length > 0 && <select className="addsel quiet" value="" aria-label="Salin produk dari project lain" onChange={e => e.target.value && salinDari(e.target.value)}>
                <option value="">Salin produk dari project lain…</option>{lain.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select>}</div>
            <p className="pm-note">Produk dipilih dari katalog yang dibuat MDM/RMDM, jadi namanya sama di semua cabang. Daftar ini khusus project ini; cabang lain bisa membawa produk berbeda. Produk fokus dipilih dari produk project.</p>
            <input type="search" className="pm-cari" aria-label="Cari produk" placeholder="Cari produk atau brand…" value={cari} onChange={e => setCari(e.target.value)} />
            {katalog.length === 0 && <p className="projempty">Katalog produk masih kosong. Minta MDM atau RMDM menambahkan produk di menu Produk.</p>}
            <ul className="pm-prod">{daftar.map(x => <li key={x.id} className={`pm-prow ${adaProduk(x.id) ? 'on' : ''}`}>
              <span className="lrow-tx"><b>{x.product}</b><small>{[x.brand, x.active === false ? 'nonaktif' : ''].filter(Boolean).join(' · ') || ' '}</small></span>
              <label className="pm-sw"><small>Dibawa</small><Switch label={`Dibawa ${x.product}`} checked={adaProduk(x.id)} onChange={v => togProduk(x.id, v)} disabled={x.active === false && !adaProduk(x.id)} /></label>
              <label className="pm-sw"><small>Fokus</small><Switch label={`Fokus ${x.product}`} checked={fokus.includes(x.id)} disabled={!adaProduk(x.id)} onChange={v => togFokus(x.id, v)} /></label>
            </li>)}
              {daftar.length === 0 && katalog.length > 0 && <li className="projempty">Tidak ada produk yang cocok.</li>}</ul>
          </section>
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
