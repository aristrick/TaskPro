'use client'
import { useCallback, useEffect, useMemo, useState } from 'react'
import Shell from '../../../components/Shell'
import PageHead from '../../../components/PageHead'
import Empty from '../../../components/Empty'
import Icon from '../../../components/Icon'
import { useDialog } from '../../../components/Dialog'
import { ringkasAlamat } from '../../../lib/hp'
import { SkelRows } from '../../../components/Loaders'
import KonfirmasiPanel from '../../../components/tracking/KonfirmasiPanel'
import { supabase } from '../../../lib/supabase'
import { friendly } from '../../../lib/friendly'
import { n } from '../../../lib/angka'
import { unduhBuffer } from '../../../lib/excel'
import { day, jam, fetchAll, OFFSET, TZ, rp } from '../../../lib/rekap'
import { ambilPosisi, batasWaktu, formatDurasi, namaFile, susunRute, tglIndo, tglIndoDari, urlNavigasi, formatJarak, jarakM, RADIUS_M, type Stop, type KonfirmasiRow, type KunjunganRow, type Titik } from '../../../lib/trackinggo'
import { buatXlsxBacktrack, type BarisBacktrack, type InfoLaporan } from '../../../lib/trackinggo-excel'
import { belumMigrasi22, useTrackingData } from '../../../lib/use-tracking'

const SEL = 'id,outlet_id,checkin_at,checkout_at,cabang_id,cabang(tz),outlets(code,name,address,lat,long,created_at),sales(qty,price,value,products(product))'

function BackTracking() {
  const { me, cabs, fls, siap, galat: galatAwal } = useTrackingData()
  const hariIni = day(new Date()), kemarin = day(new Date(Date.now() - 864e5))
  const [cab, setCab] = useState(''), [fl, setFl] = useState('')
  const [tgl, setTgl] = useState(hariIni)   // satu tanggal saja
  const [visits, setVisits] = useState<KunjunganRow[]>([]), [konf, setKonf] = useState<KonfirmasiRow[]>([])
  const [muat, setMuat] = useState(false), [galat, setGalat] = useState(''), [migrasi, setMigrasi] = useState(false)
  const [pos, setPos] = useState<Titik | null>(null), [lokMuat, setLokMuat] = useState(false), [lokGalat, setLokGalat] = useState('')
  const [info, setInfo] = useState<InfoLaporan>({ namaPelaksana: '', tanggalPelaksanaan: tglIndo(hariIni), namaSalesman: '', tanggalDKS: '', tindaklanjut: '' })
  const [unduh, setUnduh] = useState(false)

  const pilihanFl = useMemo(() => fls.filter(f => !cab || f.cabang_id === cab), [fls, cab])
  const flObj = fls.find(f => f.id === fl)
  const tz = cabs.find(c => c.id === flObj?.cabang_id)?.tz || TZ
  const stops = useMemo(() => susunRute(visits, konf), [visits, konf])
  const dlg = useDialog()
  const [q, setQ] = useState(''), [aktif, setAktif] = useState('')
  const [dibuka, setDibuka] = useState<string[]>([])   // detail yang pernah dibuka tetap terpasang agar isian tidak hilang saat ditutup
  useEffect(() => { setQ(''); setAktif(''); setDibuka([]) }, [fl, tgl])
  const sudah = stops.filter(s => s.konfirmasi).length
  // Urutan mengikuti kunjungan/penginputan frontliner (check-in paling awal di atas). Jarak hanya informasi.
  const daftar = stops.map((s, i) => ({ s, i, d: pos && s.lat != null && s.lng != null ? jarakM(pos.lat, pos.lng, s.lat, s.lng) : null }))
    .filter(({ s }) => !q.trim() || `${s.nama} ${s.alamat}`.toLowerCase().includes(q.trim().toLowerCase()))

  async function pilih(s: Stop, d: number | null) {
    if (!s.konfirmasi && !dibuka.includes(s.visitId)) {
      const ya = await dlg.confirm({ title: 'Back Tracking outlet ini?', icon: 'locate', okText: 'Mulai isi',
        message: `${s.nama}. ${d == null ? 'Jarak Anda belum diketahui.' : `Jarak Anda ${formatJarak(d)}.`}${d != null && d > RADIUS_M ? ` Hasil baru bisa disimpan jika Anda berada maksimal ${RADIUS_M} m dari outlet.` : ''}` })
      if (!ya) return
    }
    setDibuka(x => x.includes(s.visitId) ? x : [...x, s.visitId]); setAktif(s.visitId)
  }

  useEffect(() => { if (cabs.length === 1) setCab(cabs[0].id) }, [cabs])
  useEffect(() => { if (fl && !pilihanFl.some(f => f.id === fl)) setFl('') }, [pilihanFl, fl])
  useEffect(() => { setInfo(i => ({ ...i, namaPelaksana: i.namaPelaksana || me?.nama || '' })) }, [me?.nama])
  useEffect(() => { setInfo(i => ({ ...i, namaSalesman: flObj?.nama || '', tanggalDKS: tglIndo(tgl) })) }, [flObj?.nama, tgl])

  const muatKonfirmasi = useCallback(async () => {
    if (!fl) return
    const { data, error } = await supabase.from('backtrack_konfirmasi').select('*').eq('frontliner_id', fl).eq('visit_date', tgl)
    if (error) { if (belumMigrasi22(error.message)) setMigrasi(true); else setGalat(friendly(error)); return }
    setKonf((data ?? []) as KonfirmasiRow[])
  }, [fl, tgl])

  useEffect(() => {
    setGalat('')
    if (!fl) { setVisits([]); setKonf([]); return }
    let batal = false
    setMuat(true)
    ;(async () => {
      try {
        const { a, b } = batasWaktu(tgl, tgl, OFFSET[tz] || '+07:00')
        const v = await fetchAll((x, y) => supabase.from('visits').select(SEL).eq('frontliner_id', fl).gte('checkin_at', a).lt('checkin_at', b).order('checkin_at').range(x, y))
        if (!batal) { setVisits(v as KunjunganRow[]); await muatKonfirmasi() }
      } catch (e) { if (!batal) setGalat(friendly(e, 'Gagal memuat data kunjungan.')) } finally { if (!batal) setMuat(false) }
    })()
    return () => { batal = true }
  }, [fl, tgl, tz, muatKonfirmasi])

  const perbaruiLokasi = useCallback(() => {
    setLokMuat(true); setLokGalat('')
    ambilPosisi().then(setPos).catch((e: Error) => setLokGalat(e.message)).finally(() => setLokMuat(false))
  }, [])
  useEffect(() => { if (fl && stops.length > 0 && !pos && !lokGalat) perbaruiLokasi() }, [fl, stops.length, pos, lokGalat, perbaruiLokasi])

  async function unduhFormat() {
    setUnduh(true)
    try {
      const kosong = { status: '' as const, keterangan: '' }
      const rows: BarisBacktrack[] = stops.map(s => ({ kodePelanggan: s.kode, namaPelanggan: s.nama, temuanLain: s.konfirmasi?.temuan_lain || '', hasilDiskusi: s.konfirmasi?.hasil_diskusi || '',
        jam_kunjungan: s.konfirmasi?.jam_kunjungan ?? kosong, on_rayon: s.konfirmasi?.on_rayon ?? kosong, kunjungan_manual: s.konfirmasi?.kunjungan_manual ?? kosong, pv_satu: s.konfirmasi?.pv_satu ?? kosong }))
      unduhBuffer(`BACK_TRACKING_${namaFile(info.namaSalesman || 'unknown')}_${namaFile(info.tanggalDKS)}.xlsx`, await buatXlsxBacktrack(info, rows))
    } catch (e) { setGalat(friendly(e, 'Gagal membuat file Back Tracking.')) } finally { setUnduh(false) }
  }
  const ubah = (k: keyof InfoLaporan) => (e: { target: { value: string } }) => setInfo(i => ({ ...i, [k]: e.target.value }))

  if (siap && cabs.length === 0) return <><PageHead title="Back Tracking" /><Empty icon="alert" title="Belum ada cabang untuk akun ini">{galatAwal || 'Minta MDM mengatur cabang akun Anda.'}</Empty></>
  return (<>
    <PageHead title="Back Tracking" desc="Pilih frontliner dan tanggal, lalu ketuk outlet untuk mengisi Back Tracking. Urutan outlet mengikuti kunjungan frontliner." />
    {migrasi && <Empty icon="alert" title="Database belum siap untuk Tracking Go">Jalankan <b>22_migration.sql</b> sekali di Supabase &gt; SQL Editor, lalu muat ulang halaman ini.</Empty>}
    <section className="tg-filter" aria-label="Pilih frontliner dan tanggal">
      {cabs.length > 1 && <label><span className="tg-lbl">Cabang</span><select value={cab} onChange={e => setCab(e.target.value)}><option value="">Semua cabang</option>{cabs.map(c => <option key={c.id} value={c.id}>{c.kode} · {c.nama}</option>)}</select></label>}
      <label><span className="tg-lbl">Frontliner</span><select value={fl} onChange={e => setFl(e.target.value)} disabled={!siap}><option value="">{siap ? 'Pilih frontliner' : 'Memuat…'}</option>{pilihanFl.map(f => <option key={f.id} value={f.id}>{f.user_id} · {f.nama}</option>)}</select></label>
      <div><span className="tg-lbl">Tanggal</span>
        <div className="tg-tgl">
          <input type="date" aria-label="Tanggal kunjungan" value={tgl} max={hariIni} onChange={e => e.target.value && setTgl(e.target.value)} />
          <button type="button" className="ghost" aria-pressed={tgl === hariIni} onClick={() => setTgl(hariIni)}>Hari ini</button>
          <button type="button" className="ghost" aria-pressed={tgl === kemarin} onClick={() => setTgl(kemarin)}>Kemarin</button>
        </div></div>
    </section>
    {galat && <div className="notice bad" role="alert">{galat}</div>}
    {!fl && siap && <Empty icon="users" title="Pilih frontliner dulu">Rute kunjungan dan ringkasan muncul setelah frontliner dipilih.</Empty>}
    {fl && muat && <SkelRows n={4} />}

    {fl && !muat && !galat && (stops.length === 0
      ? <Empty icon="calendar" title="Tidak ada kunjungan">Tidak ada kunjungan {flObj?.nama} pada {tglIndo(tgl)}.</Empty>
      : <>
        <div className="row">
          {lokMuat && <span className="muted">Mengambil lokasi Anda…</span>}
          {!lokMuat && pos && <span className="muted">Lokasi Anda terdeteksi.</span>}
          {!lokMuat && lokGalat && <span className="err">{lokGalat}</span>}
          <button type="button" className="ghost" onClick={perbaruiLokasi} disabled={lokMuat}><Icon name="locate" size={16} /> {pos ? 'Perbarui lokasi' : 'Aktifkan lokasi'}</button>
        </div>
        <div className="bt-cari">
          <label className="searchfield"><Icon name="search" size={18} /><input type="search" aria-label="Cari outlet" placeholder="Cari outlet…" value={q} onChange={e => setQ(e.target.value)} /></label>
          <span className={`countbadge ${sudah === stops.length ? 'done' : ''}`} aria-label={`${sudah} dari ${stops.length} outlet sudah dicek`}>{sudah}/{stops.length}</span>
        </div>
        <div className="bt-list">
          {daftar.length === 0 && <p className="muted">Tidak ada outlet yang cocok dengan pencarian.</p>}
          {daftar.map(({ s, i, d }) => {
            const dekat = d != null && d <= RADIUS_M
            return <div className={`item ${s.konfirmasi ? 'terisi' : s.lat == null ? 'nolat-row' : ''}`} key={s.visitId} onClick={() => pilih(s, d)}>
              <div className={`dist ${s.konfirmasi ? 'near' : s.lat == null ? 'nolat' : dekat ? 'near' : ''}`}>{s.konfirmasi ? <Icon name="check" size={26} /> : s.lat == null ? <Icon name="alert" size={24} /> : d == null ? '?' : formatJarak(d)}</div>
              <div className="grow">
                <button type="button" className="bt-nama" onClick={e => { e.stopPropagation(); pilih(s, d) }}>{s.nama}</button>
                <div className="addr" title={s.alamat}>{ringkasAlamat(s.alamat)}</div>
                <div className="bt-info">Kunjungan ke-{i + 1} · {jam(s.checkinAt, s.tz)}{s.konfirmasi && <span className="badge ok"><Icon name="check" size={12} /> SUDAH DIISI</span>}</div>
              </div>
              {!s.konfirmasi && dekat ? <button type="button" className="masuk" onClick={e => { e.stopPropagation(); pilih(s, d) }}>Cek</button>
                : s.lat != null && s.lng != null && <a className="rute" aria-label={`Rute ke ${s.nama}`} href={urlNavigasi(s.lat, s.lng)} target="_blank" rel="noreferrer" onClick={e => e.stopPropagation()}><Icon name="nav" size={16} /> Rute</a>}
            </div>
          })}
        </div>
        {dibuka.map(id => {
          const i = stops.findIndex(x => x.visitId === id), s = stops[i]
          if (!s) return null
          return <div className="bt-layar" key={id} hidden={aktif !== id} onClick={e => e.target === e.currentTarget && setAktif('')} onKeyDown={e => e.key === 'Escape' && setAktif('')}>
            <div className="bt-isi" role="dialog" aria-modal="true" aria-label={`Back Tracking ${s.nama}`}>
              <div className="bt-kepala">
                <button type="button" className="ghost bt-kembali" autoFocus aria-label="Kembali ke daftar outlet" onClick={() => setAktif('')}><Icon name="back" size={20} /></button>
                <div><h3>{s.nama}</h3><p>{s.alamat}</p></div>
              </div>
              <KonfirmasiPanel stop={s} indeks={i} onBatal={() => setAktif('')} onTersimpan={() => { setAktif(''); muatKonfirmasi() }}
                detail={<>
                  <section className="bt-ringkas" aria-label="Ringkasan kunjungan">
                    <div className="bt-chips">
                      <span className="tg-pill">Kunjungan ke-{i + 1}</span>
                      {s.lat == null || s.lng == null ? <span className="tg-pill warn">Lokasi outlet tidak ada</span>
                        : pos && <span className={`tg-pill ${jarakM(pos.lat, pos.lng, s.lat, s.lng) <= RADIUS_M ? 'ok' : 'warn'}`}>{formatJarak(jarakM(pos.lat, pos.lng, s.lat, s.lng))} dari Anda</span>}
                      {s.checkoutBedaHari && <span className="tg-pill warn" title="Check-out tercatat di tanggal berbeda dari check-in, kemungkinan lupa check-out">Check-out beda hari</span>}
                    </div>
                    <div className="bt-waktu">
                      <div><small>Check-in</small><b>{jam(s.checkinAt, s.tz)}</b></div>
                      <div className="bt-dur" aria-label={`Durasi kunjungan ${formatDurasi(s.durasiDtk)}`}><span>{formatDurasi(s.durasiDtk)}</span></div>
                      <div><small>Check-out</small><b>{s.checkoutAt ? jam(s.checkoutAt, s.tz) : '-'}</b></div>
                    </div>
                    <dl>
                      <div className="bt-baris"><dt>Selisih dari outlet sebelumnya</dt><dd>{s.pertama ? 'Outlet pertama' : s.tumpangTindih ? `Tumpang tindih ${formatDurasi(s.jedaDtk)}` : formatDurasi(s.jedaDtk)}</dd></div>
                      <div className="bt-baris"><dt>Outlet dibuat</dt><dd>{s.outletDibuat ? tglIndoDari(s.outletDibuat, s.tz) : '-'}</dd></div>
                    </dl>
                  </section>
                  {s.items.length > 0 && <section className="bt-ringkas" aria-label="Penjualan">
                    <div className="bt-jual-kepala"><h4>Penjualan</h4><span>{s.items.length} produk</span></div>
                    <ul className="bt-jual-list">{s.items.map((it, j) => <li key={j}><span className="nm">{it.produk}</span><span className="qt">{n(it.qty)} pcs</span><span className="rp">{rp(it.value)}</span></li>)}</ul>
                    <div className="bt-total"><span>Total</span><b>{rp(s.total)}</b></div>
                  </section>}
                </>} />
            </div>
          </div>
        })}
        <details className="card bt-laporan">
          <summary>Info laporan dan unduh Excel</summary>
          <div className="tg-grid">
            <label><span className="tg-lbl">Nama Pelaksana</span><input style={{ width: '100%' }} value={info.namaPelaksana} onChange={ubah('namaPelaksana')} /></label>
            <label><span className="tg-lbl">Tanggal Pelaksanaan</span><input style={{ width: '100%' }} value={info.tanggalPelaksanaan} onChange={ubah('tanggalPelaksanaan')} /></label>
            <label><span className="tg-lbl">Nama Salesman</span><input style={{ width: '100%' }} value={info.namaSalesman} onChange={ubah('namaSalesman')} /></label>
            <label><span className="tg-lbl">Tanggal DKS</span><input style={{ width: '100%' }} value={info.tanggalDKS} onChange={ubah('tanggalDKS')} /></label>
          </div>
          <label style={{ display: 'block', marginTop: 12 }}><span className="tg-lbl">Tindak lanjut ketidaksesuaian (kesimpulan seluruh laporan)</span><textarea className="tg-ta" rows={2} placeholder="Opsional" value={info.tindaklanjut} onChange={ubah('tindaklanjut')} /></label>
          <div className="tg-aksi" style={{ marginTop: 12 }}><button type="button" onClick={unduhFormat} disabled={unduh} aria-busy={unduh}><Icon name="download" size={18} /> Unduh format Back Track (.xlsx)</button></div>
          <p className="fhint" style={{ marginTop: 8 }}>Outlet yang belum dikonfirmasi diekspor dengan kolom indikator kosong.</p>
        </details>
      </>)}

  </>)
}
export default function Page() { return <Shell roles={['mds', 'mdm', 'rmdm', 'tl', 'kormot']}><BackTracking /></Shell> }
