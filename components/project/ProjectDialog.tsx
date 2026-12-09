'use client'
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

// Popup satu project: nama, SDM, biaya project (periode, hari kerja, gaji, bensin, makan, sewa motor, insentif), produk, dan produk fokus.
// Dipakai untuk membuat project baru maupun melihat/mengubah yang ada. Biaya hanya muncul di sini, dan popup hanya bisa dibuka MDS, RMDM, dan MDM.
export default function ProjectDialog({ proj, kode, fls, cabangId, katalog, awal, omzet, lain, produkLain, onSimpan, onHapus, onTutup }: {
  proj: Proj | null; kode: string; fls: Fl[]; cabangId: string; katalog: Prod[]; awal: Awal
  omzet: Record<string, number> | null                     // omzet per SDM pada periode tersimpan (null = belum/ tidak tersedia)
  lain: Proj[]; produkLain: Record<string, string[]>       // project lain di cabang yang sama, untuk menyalin daftar produk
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

  async function simpan() {
    const e = periksaProject(form, baru, mgg)
    if (e) { setGalat(e); return }
    const keluar = proj ? awal.sdm.filter(a => !sdm.includes(a)) : []
    const lepas = proj ? awal.produk.filter(a => !produk.includes(a)) : []
    if (baru || keluar.length || lepas.length) {
      const ok = await dlg.confirm({
        title: baru ? 'Buat project ini?' : 'Simpan perubahan project?', okText: baru ? 'Buat project' : 'Simpan', tone: 'default', icon: 'check',
        message: <>
          <b>{nama.trim()}</b> · cabang {kode}<br />
          {sdm.length} SDM · {hariEfektif(form, mgg)} hari kerja · {namaPeriode(periode)}<br />
          Total biaya {rupiah(ring.total)}<br />
          {produk.length} produk · {fokus.length} fokus
          {keluar.length > 0 && <><br /><span className="err">{keluar.length} SDM dikeluarkan dari project.</span></>}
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

          <section className="pm-sec" aria-label="SDM">
            <h4 className="projsh"><Icon name="users" size={16} /> SDM <span className="cnt">{sdm.length}</span></h4>
            <div className="pm-dua">
              <div className="pm-kolom" role="group" aria-label="SDM tersedia">
                <div className="pm-kolom-h"><span>Tersedia di cabang {kode} <span className="cnt">{bebas.length}</span></span>
                  {tampilBebas.length > 1 && <button type="button" className="pm-link" onClick={tambahSemua}>{cariOrang.trim() ? `Tambah ${tampilBebas.length} hasil` : 'Tambah semua'}</button>}</div>
                <label className="pm-cari2"><Icon name="search" size={16} />
                  <input type="search" aria-label="Cari SDM" placeholder="Cari nama atau ID SDM" value={cariOrang} onChange={e => setCariOrang(e.target.value)} autoComplete="off" /></label>
                <ul className="pm-daftar" aria-label="Daftar SDM tersedia">
                  {tampilBebas.map(f => <li key={f.id} className="pm-item">
                    <span className="lrow-ic" aria-hidden="true">{inisial(f.nama)}</span>
                    <span className="lrow-tx"><b>{f.nama}</b><small>{f.user_id}</small></span>
                    <button type="button" className="pm-add" aria-label={`Tambah ${f.nama}`} onClick={() => tambahSdm(f.id)}><Icon name="plus" size={14} /> Tambah</button>
                  </li>)}
                  {tampilBebas.length === 0 && <li className="pm-kosong"><Icon name="users" size={22} />
                    {cariOrang.trim() ? <span>Tidak ada SDM yang cocok dengan “{cariOrang.trim()}”.</span> : bebas.length === 0 && fls.some(f => f.cabang_id === cabangId) ? <span>Semua SDM cabang ini sudah masuk project.</span> : <span>Belum ada SDM di cabang ini.</span>}</li>}
                </ul>
              </div>
              <div className="pm-kolom" role="group" aria-label="Anggota project">
                <div className="pm-kolom-h"><span>Anggota project <span className="cnt">{anggota.length}</span></span></div>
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
                  {anggota.length === 0 && <li className="pm-kosong"><Icon name="user" size={22} /><span>Belum ada anggota. Pilih SDM dari daftar.</span></li>}
                </ul>
              </div>
            </div>
          </section>

          <section className="pm-sec" aria-label="Biaya project">
            <h4 className="projsh"><Icon name="receipt" size={16} /> Biaya project</h4>
            <div className="pm-periode">
              <label className="fld"><span className="label">Periode</span>
                <input type="month" value={periode} onChange={e => ubahPeriode(e.target.value)} aria-label="Periode biaya" /></label>
              <label className="fld"><span className="label">Hari kerja</span>
                <input inputMode="numeric" autoComplete="off" aria-label="Hari kerja" value={hariTampil} onChange={e => setHari(e.target.value.replace(/\D/g, '').slice(0, 2))} /></label>
              <label className="fld"><span className="label">Kalender</span>
                <select value={mgg} aria-label="Hari kerja per minggu" onChange={e => ubahMgg(Number(e.target.value) as HariPerMinggu)}>
                  <option value={6}>Senin–Sabtu</option><option value={5}>Senin–Jumat</option></select></label>
            </div>
            <p className="pm-hari">{hari.trim() === '' ? <>Hari kerja otomatis dari kalender.</> : <>Hari kerja diisi manual. <button type="button" className="pm-link" onClick={() => setHari('')}>Pakai otomatis ({otomatis})</button></>}</p>
            <div className="pm-bgrid">{KOLOM_BIAYA.map(([k, label, satuan]) => <label key={k} className="fld"><span className="label">{label} <span className="pm-unit">{satuan}</span></span>
              <span className="pm-rp"><i aria-hidden="true">Rp</i><input inputMode="numeric" autoComplete="off" aria-label={label} value={tampilAngka(biaya[k])} placeholder="0" onChange={e => ubahBiaya(k, e.target.value)} /></span></label>)}</div>
            <dl className="pm-rincian" aria-label="Rincian biaya project">
              {ring.baris.map(b => <div key={b.kunci} className="pm-rr"><dt>{b.label}<small>{b.rumus}</small></dt><dd>{rupiah(b.jumlah)}</dd></div>)}
              <div className="pm-rr total"><dt>Total biaya project</dt><dd>{rupiah(ring.total)}</dd></div>
              {sdm.length > 0 && <div className="pm-rr"><dt>Biaya per SDM</dt><dd>{rupiah(ring.perSdm)}</dd></div>}
              {ring.omzet != null && <div className="pm-rr"><dt>Omzet {namaPeriode(awal.periode)}</dt><dd>{rupiah(ring.omzet)}</dd></div>}
              {ring.omzet != null && <div className="pm-rr"><dt>Cost ratio project</dt><dd><span className={`pm-ratio ${nilaiRatio(ring.ratio)}`}><b>{persen(ring.ratio)}</b></span></dd></div>}
            </dl>
          </section>

          <section className="pm-sec" aria-label="Produk project">
            <div className="projsech"><h4 className="projsh"><Icon name="box" size={16} /> Produk project <span className="cnt">{produk.length}</span><span className="cnt" title="Produk fokus">{fokus.length} fokus</span></h4>
              {lain.length > 0 && <select className="addsel quiet" value="" aria-label="Salin produk dari project lain" onChange={e => e.target.value && salinDari(e.target.value)}>
                <option value="">Salin produk dari project lain…</option>{lain.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select>}</div>
            <label className="pm-cari2"><Icon name="search" size={16} />
              <input type="search" aria-label="Cari produk" placeholder="Cari produk atau brand" value={cari} onChange={e => setCari(e.target.value)} autoComplete="off" /></label>
            {katalog.length === 0 && <p className="pm-kosong flat">Katalog produk masih kosong. Minta MDM atau RMDM menambahkan produk di menu Produk.</p>}
            <ul className="pm-prod">{daftar.map(x => <li key={x.id} className={`pm-prow ${adaProduk(x.id) ? 'on' : ''}`}>
              <span className="lrow-tx"><b>{x.product}</b><small>{[x.brand, x.active === false ? 'nonaktif' : ''].filter(Boolean).join(' · ') || ' '}</small></span>
              <label className="pm-sw"><small>Dibawa</small><Switch label={`Dibawa ${x.product}`} checked={adaProduk(x.id)} onChange={v => togProduk(x.id, v)} disabled={x.active === false && !adaProduk(x.id)} /></label>
              <label className="pm-sw"><small>Fokus</small><Switch label={`Fokus ${x.product}`} checked={fokus.includes(x.id)} disabled={!adaProduk(x.id)} onChange={v => togFokus(x.id, v)} /></label>
            </li>)}
              {daftar.length === 0 && katalog.length > 0 && <li className="pm-kosong flat">Tidak ada produk yang cocok.</li>}</ul>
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
