'use client'
import { useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import { alamatDari } from '../lib/geo'
import Icon from './Icon'
import { Spinner } from './Loaders'
import WilayahPilih from './WilayahPilih'
import { susunAlamat, bedaDariTitik, type Wil } from '../lib/alamat'
import { namaMirip } from '../lib/sisir'
import { useDialog } from './Dialog'
import { hapusOutlet } from '../lib/outlet'
import { KATEGORI, ACCOUNTS, PREFIX, JENIS, HP_MENYUSUL } from '../lib/const'
import Pilih from './ui/Pilih'

// Tambah/Edit outlet di HP. Nilai awal diisi otomatis (lokasi, alamat, kota/kecamatan/kelurahan, rayon aktif).
export default function OutletForm({ me, rayon, rayonKunci, sisir, murni, pos, outlet, onClose, onSaved, onDeleted }: any) {
  const dlg = useDialog()
  const baru = !outlet
  const wilayah = { province_name: '', city_name: '', district: '', village: '' }
  const [f, setF] = useState<any>(outlet
    ? { ...wilayah, ...Object.fromEntries(Object.entries(outlet).map(([k, v]) => [k, v ?? ''])) }
    : { ...wilayah, prefix: 'Wr', name: '', owner: '', phone: '', address: '', lat: pos?.lat ?? '', long: pos?.lng ?? '', category: 'General Trade', account: 'Retail', rayon, status: 'AKTIF' })
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false); const [out, setOut] = useState(false)
  const [tried, setTried] = useState(false)
  const [gpsBusy, setGpsBusy] = useState(false); const [addrBusy, setAddrBusy] = useState(false)
  const close = () => { setOut(true); setTimeout(onClose, 220) }
  const set = (k: string, v: any) => setF((x: any) => ({ ...x, [k]: v }))
  // Kotak alamat meninggi mengikuti isinya supaya seluruh alamat terbaca.
  const alamatRef = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    const el = alamatRef.current; if (!el) return
    const ukur = () => { el.style.height = 'auto'; el.style.height = `${el.scrollHeight + el.offsetHeight - el.clientHeight}px` }
    ukur(); window.addEventListener('resize', ukur)
    return () => window.removeEventListener('resize', ukur)
  }, [f.address])
  const menyusul = String(f.phone) === HP_MENYUSUL
  const [titik, setTitik] = useState<Wil | null>(null)   // wilayah menurut peta untuk titik koordinat, pembanding pilihan manual
  async function isiAlamat(lat: number, lng: number) {
    setAddrBusy(true); const g = await alamatDari(lat, lng); setAddrBusy(false); setTitik(g)
    if (g) setF((x: any) => ({ ...x, address: g.address || x.address, province_name: g.province_name || '', city_name: g.city_name || '', district: g.district || '', village: g.village || '' }))
    else setErr('Alamat otomatis gagal. Isi manual.')
  }
  // Outlet baru: isi semua dari titik. Edit outlet lama: hanya melengkapi kolom wilayah yang masih kosong (data yang sudah ada tidak ditimpa).
  async function lengkapiKosong(lat: number, lng: number) {
    setAddrBusy(true); const g = await alamatDari(lat, lng); setAddrBusy(false); setTitik(g)
    if (g) setF((x: any) => ({ ...x, province_name: x.province_name || g.province_name || '', city_name: x.city_name || g.city_name || '', district: x.district || g.district || '', village: x.village || g.village || '' }))
  }
  useEffect(() => {
    if (f.lat === '' || f.long === '') return
    if (baru) isiAlamat(+f.lat, +f.long)
    else if (!f.province_name || !f.city_name || !f.district || !f.village) lengkapiKosong(+f.lat, +f.long)
  }, [])
  function pakaiLokasi() {
    setGpsBusy(true)
    navigator.geolocation.getCurrentPosition(p => { setGpsBusy(false); setErr(''); set('lat', p.coords.latitude); set('long', p.coords.longitude); isiAlamat(p.coords.latitude, p.coords.longitude) },
      () => { setGpsBusy(false); setErr('Lokasi tidak terbaca. Aktifkan GPS.') }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 })
  }
  // Kolom wajib yang belum benar. Dipakai untuk status di bar bawah, penyorotan merah, dan fokus otomatis saat simpan.
  const la = Number(f.lat), lo = Number(f.long)
  const lokOk = !(f.lat === '' || f.long === '' || isNaN(la) || isNaN(lo) || Math.abs(la) > 90 || Math.abs(lo) > 180)
  const masalah = ([
    !String(f.name).trim() && { k: 'name', label: 'Nama outlet', msg: 'Nama outlet wajib diisi' },
    !String(f.owner).trim() && { k: 'owner', label: 'Nama pemilik', msg: 'Nama pemilik wajib diisi' },
    !/^[0-9+\- ]{8,16}$/.test(String(f.phone).trim()) && { k: 'phone', label: 'No. HP', msg: 'No. HP tidak valid (8–16 angka)' },
    !String(f.address).trim() && { k: 'address', label: 'Alamat', msg: 'Alamat wajib diisi' },
    !lokOk && { k: 'lat', label: 'Lokasi', msg: 'Lokasi (lat/long) wajib valid' },
    !sisir && !(+f.rayon >= 1 && +f.rayon <= 24) && { k: 'rayon', label: 'Rayon', msg: 'Rayon harus 1–24' },
  ].filter(Boolean)) as { k: string; label: string; msg: string }[]
  const salah = (k: string) => tried && masalah.some(x => x.k === k)
  async function simpan() {
    if (masalah.length) {
      setTried(true); setErr(masalah[0].msg)
      const el = document.querySelector<HTMLElement>(`[data-f="${masalah[0].k}"]`); el?.scrollIntoView({ block: 'center', behavior: 'smooth' }); el?.focus({ preventScroll: true })
      return
    }
    // Sisir: cegah outlet dobel. Peringatkan bila ada outlet sendiri bernama mirip dalam ±50 m.
    if (baru && sisir && la != null && lo != null) {
      let cari = supabase.from('outlets').select('name').eq('kode_md', me.user_id).gte('lat', +la - 0.00045).lte('lat', +la + 0.00045).gte('long', +lo - 0.00045).lte('long', +lo + 0.00045)
      if (murni) cari = cari.not('sisir_pada', 'is', null)
      const { data: dekat } = await cari
      const sama = (dekat || []).find((x: { name: string }) => namaMirip(x.name, f.name))
      if (sama && !(await dlg.confirm({ title: 'Outlet ini mungkin sudah ada', okText: 'Tetap simpan', icon: 'info',
        message: <><b>{sama.name}</b> sudah terdaftar di dekat titik ini. Batalkan, lalu panggil lewat <b>Outlet lama</b>{murni ? '' : <> atau pilihan <b>Rayon hari ini</b></>}.</> }))) return
    }
    setBusy(true)
    const n = (v: any) => (String(v).trim() ? String(v).trim() : null)
    const d: any = { address: f.address.trim(), lat: la, long: lo, category: f.category, account: f.account, owner: f.owner.trim(), phone: f.phone.trim(), ...(sisir ? {} : { rayon: +f.rayon }),
      province_name: n(f.province_name), city_name: n(f.city_name), district: n(f.district), village: n(f.village) }
    const { error } = baru
      ? await supabase.from('outlets').insert({ ...d, name: `${f.prefix} ${f.name.trim()}`, cabang_id: me.cabang_id, kode_md: me.user_id, status: 'AKTIF' })
      : await supabase.from('outlets').update({ ...d, name: f.name.trim(), status: f.status }).eq('id', outlet.id)
    setBusy(false); if (error) return setErr(error.message); setOut(true); setTimeout(onSaved, 220)
  }
  async function hapus() {
    const r = await hapusOutlet(dlg, outlet)
    if (r === 'deleted' || r === 'inactive') { setOut(true); setTimeout(() => onDeleted?.(r), 220) }
  }
  const fld = (label: string, el: any, k?: string, req = false) => <label className={`fld ${k && salah(k) ? 'bad' : ''}`}><span className="label">{label}{req && <i className="req" aria-hidden="true"> *</i>}</span>{el}</label>
  return (
    <div className={`modal ${out ? 'out' : ''}`}><div>
      <div className="row"><h3 style={{ margin: 0 }}>{baru ? 'Tambah Outlet' : 'Edit Outlet'}</h3><div className="grow" /><button className="ghost" onClick={close}><Icon name="close" size={16} /> Tutup</button></div>
      <p className="muted" style={{ margin: '0 0 12px', fontSize: 13 }}>{baru ? 'Outlet ID dan kode outlet dibuat otomatis saat disimpan.' : `Kode ${outlet.code} · Outlet ID ${outlet.ext_id || '-'}`} · <i className="req">*</i> wajib diisi</p>
      {!sisir && <section className="fsec rayon">
        <div className="fsec-h"><span className="fico"><Icon name="list" size={18} /></span><div><b>Rayon kunjungan</b><small>{rayonKunci ? 'Jadwal dikunci: rayon outlet hanya bisa diubah admin' : 'Outlet ini masuk ke rayon yang dipilih'}</small></div></div>
        <Pilih data-f="rayon" className="bigsel" aria-label="Rayon" value={f.rayon} disabled={!!rayonKunci} onChange={e => set('rayon', e.target.value)}>
          {Array.from({ length: 24 }, (_, i) => <option key={i} value={i + 1}>R{String(i + 1).padStart(2, '0')}</option>)}</Pilih>
      </section>}

      <section className="fsec">
        <div className="fsec-t">Data outlet</div>
        <div className={baru ? 'fdua' : ''}>
          {baru && fld('Jenis', <Pilih aria-label="Jenis" value={f.prefix} onChange={e => setF((x: any) => ({ ...x, prefix: e.target.value, account: JENIS[e.target.value].account }))}>{PREFIX.map(p => <option key={p} value={p}>{JENIS[p].nama}</option>)}</Pilih>)}
          {fld('Nama outlet', <input data-f="name" value={f.name} onChange={e => set('name', e.target.value)} placeholder={baru ? 'mis. Ibu Yuni' : ''} />, 'name', true)}
        </div>
        {baru && String(f.name).trim() && <p className="fhint fsimpan">Disimpan sebagai <b>{f.prefix} {String(f.name).trim()}</b></p>}
        <div className="fdua">
          {fld('No. HP', <input data-f="phone" inputMode="tel" value={f.phone} readOnly={menyusul} onChange={e => set('phone', e.target.value)} />, 'phone', true)}
          {fld('Nama pemilik', <input data-f="owner" value={f.owner} onChange={e => set('owner', e.target.value)} />, 'owner', true)}
        </div>
        <button type="button" className={`menyusul ${menyusul ? 'on' : ''}`} aria-pressed={menyusul} onClick={() => set('phone', menyusul ? '' : HP_MENYUSUL)}>
          <span className="kotak" aria-hidden="true">{menyusul && <Icon name="check" size={14} />}</span> No. HP diisi di kunjungan berikutnya</button>
        {fld('Account', <Pilih aria-label="Account" value={f.account || ''} onChange={e => set('account', e.target.value)}>{ACCOUNTS.map(x => <option key={x}>{x}</option>)}</Pilih>)}
      </section>

      <section className="fsec">
        <div className="fsec-t">Lokasi</div>
      <div className="tiles">
        <button className="tile primary" onClick={pakaiLokasi} disabled={gpsBusy}>
          <span className="tico">{gpsBusy ? <Spinner size={22} /> : <Icon name="locate" size={22} />}</span>
          <b>{gpsBusy ? 'Mencari lokasi…' : 'Pakai lokasi saya'}</b><small>Ambil titik dari GPS HP</small></button>
        <button className="tile" onClick={() => isiAlamat(+f.lat, +f.long)} disabled={addrBusy || f.lat === '' || f.long === ''}>
          <span className="tico">{addrBusy ? <Spinner size={22} /> : <Icon name="search" size={22} />}</span>
          <b>{addrBusy ? 'Mencari alamat…' : 'Isi alamat dari titik'}</b><small>Dari koordinat di bawah</small></button>
      </div>
        <div className="row" style={{ flexWrap: 'nowrap', marginBottom: 0 }}>
          <div className="grow">{fld('Latitude', <input data-f="lat" inputMode="decimal" value={f.lat} onChange={e => set('lat', e.target.value)} />, 'lat', true)}</div>
          <div className="grow">{fld('Longitude', <input inputMode="decimal" value={f.long} onChange={e => set('long', e.target.value)} />, 'lat', true)}</div>
        </div>
        {fld('Alamat', <textarea ref={alamatRef} className="falamat" data-f="address" rows={1} value={f.address} onChange={e => set('address', e.target.value.replace(/\n/g, ' '))} />, 'address', true)}
        <WilayahPilih nilai={f} onUbah={w => setF((x: any) => ({ ...x, ...w, address: susunAlamat(x.address, x, { ...x, ...w }) }))} />
        {bedaDariTitik(f, titik) && <p className="wil-beda" role="alert"><Icon name="alert" size={16} /> Wilayah yang dipilih berbeda dengan titik lokasi ({[titik?.city_name, titik?.province_name].filter(Boolean).join(', ')}). Periksa lagi Latitude dan Longitude.</p>}
      </section>

      <section className="fsec">
        <div className="fsec-t">{baru ? 'Kategori' : 'Kategori dan status'}</div>
        {fld('Kategori', <Pilih value={f.category || ''} onChange={e => set('category', e.target.value)}>{KATEGORI.map(x => <option key={x}>{x}</option>)}</Pilih>)}
        {!baru && fld('Status', <Pilih value={f.status} onChange={e => set('status', e.target.value)}><option>AKTIF</option><option>INAKTIF</option></Pilih>)}
      </section>
      {err && <p className="err" role="alert">{err}</p>}
      <div className="stickybar">
        <div className={`fstat ${masalah.length ? '' : 'ok'}`} aria-live="polite">{masalah.length ? <>Lengkapi: <b>{masalah.map(x => x.label).join(', ')}</b></> : <><Icon name="check" size={14} /> Semua data wajib sudah terisi</>}</div>
        <div className="fbtns">
          {!baru && <button type="button" className="ghost danger fhapus" disabled={busy} onClick={hapus}><Icon name="trash" size={18} /> Hapus</button>}
          <button className={masalah.length ? 'belum' : ''} aria-disabled={masalah.length > 0} disabled={busy} aria-busy={busy} style={{ flex: 1 }} onClick={simpan}>{busy ? 'Menyimpan…' : baru ? 'Simpan Outlet Baru' : 'Simpan Perubahan'}</button>
        </div>
      </div>
    </div></div>)
}
