'use client'
import { useMemo, useState } from 'react'
import Icon from '../Icon'
import OutletTabel from './OutletTabel'
import RayonTag from './RayonTag'
import { meters } from '../../lib/hp'
import type { Lokasi } from '../../lib/use-lokasi'
import { HARI, adalahGanda, outletHari, ringkasRayon, type Baris, type OutletJadwal } from '../../lib/jadwal'

const HALAMAN = 30   // jumlah outlet yang tampil sekaligus; sisanya lewat tombol "Tampilkan lebih banyak"

// Satu minggu: enam kartu hari di atas, lalu rincian outlet untuk hari yang dipilih.
// Klik kartu = membuka hari itu; hari yang masih kosong langsung membuka pilihan rayon. Ikon pensil di kartu dan tombol "Atur rayon" membuka pilihan rayon kapan saja.
export default function WeekBoard({ minggu, rows, per, posisi, hari, onHari, bisaUbah, onAtur, onTambahOutlet, onLepasOutlet, lokasi }: {
  minggu: number; rows: Baris[]; per: Map<number, OutletJadwal[]>; posisi: { minggu: number; hari: number } | null
  hari: number; onHari: (h: number) => void; bisaUbah: boolean; onAtur: (h: number) => void
  onTambahOutlet: (h: number) => void; onLepasOutlet: (o: OutletJadwal, rayons: number[]) => void; lokasi: Lokasi }) {
  const dayRows = (h: number) => rows.filter(x => x.minggu === minggu && x.hari === h).sort((a, b) => a.rayon - b.rayon)
  return (<>
    <div className="sc-tiles" role="group" aria-label={`Hari pada Minggu ke ${minggu}`}>
      {HARI.map((nama, i) => {
        const h = i + 1, rs = dayRows(h), sel = h === hari, ini = posisi?.minggu === minggu && posisi.hari === h
        const { total: n, ganda: g } = outletHari(rs.map(x => x.rayon), per)
        return (
          <article key={h} className={`sc-tile ${sel ? 'sel' : ''} ${ini ? 'today' : ''} ${rs.length ? '' : 'kosong'}`} aria-label={`${nama}, Minggu ke ${minggu}`}>
            <button type="button" className="sc-tile-main" aria-pressed={sel} onClick={() => { onHari(h); if (!rs.length && bisaUbah) onAtur(h) }}
              aria-label={`${nama}: ${rs.length ? ringkasRayon(rs.map(x => x.rayon)) : 'belum ada rayon'}, ${n} outlet${g ? `, ${g} ganda` : ''}. ${rs.length || !bisaUbah ? 'Lihat outlet' : 'Pilih rayon'}`}>
              <span className="sc-tile-day">{nama}{ini && <span className="sc-now">Hari ini</span>}</span>
              <span className="sc-tile-n"><b>{n}</b> outlet</span>
              {rs.length > 0
                ? <span className="sc-tile-r" aria-hidden="true">{rs.map(b => <RayonTag key={b.id} r={b.rayon} />)}</span>
                : <span className="sc-tile-empty">{bisaUbah ? 'Pilih rayon' : 'Belum ada rayon'}</span>}
              {g > 0 && <span className="sc-tile-g">{g} ganda</span>}
            </button>
            {bisaUbah && rs.length > 0 && <button type="button" className="sc-tile-edit" title="Atur rayon" aria-label={`Atur rayon ${nama} Minggu ke ${minggu}`} onClick={() => { onHari(h); onAtur(h) }}><Icon name="edit" size={16} /></button>}
          </article>)
      })}
    </div>
    <DayDetail key={`${minggu}-${hari}`} minggu={minggu} hari={hari} rs={dayRows(hari)} per={per} ini={posisi?.minggu === minggu && posisi.hari === hari} bisaUbah={bisaUbah}
      onAtur={() => onAtur(hari)} onTambahOutlet={() => onTambahOutlet(hari)} onLepasOutlet={onLepasOutlet} lokasi={lokasi} />
  </>)
}

function DayDetail({ minggu, hari, rs, per, ini, bisaUbah, onAtur, onTambahOutlet, onLepasOutlet, lokasi }: {
  minggu: number; hari: number; rs: Baris[]; per: Map<number, OutletJadwal[]>; ini: boolean; bisaUbah: boolean
  onAtur: () => void; onTambahOutlet: () => void; onLepasOutlet: (o: OutletJadwal, rayons: number[]) => void; lokasi: Lokasi }) {
  const [q, setQ] = useState(''), [maks, setMaks] = useState(HALAMAN), [gandaSaja, setGandaSaja] = useState(false), [urut, setUrut] = useState<'nama' | 'dekat'>('nama')
  const rayons = useMemo(() => rs.map(x => x.rayon), [rs])
  const { total, ganda, tampil: cocok } = useMemo(() => outletHari(rayons, per, q), [rayons, per, q])
  const { pos } = lokasi
  const jarak = useMemo(() => (pos ? (o: OutletJadwal) => (o.lat != null && o.long != null ? meters(pos.lat, pos.lng, o.lat, o.long) : null) : undefined), [pos])
  const tampil = useMemo(() => {
    const l = gandaSaja ? cocok.filter(adalahGanda) : cocok
    if (urut !== 'dekat' || !jarak) return l
    return [...l].sort((a, b) => (jarak(a) ?? Infinity) - (jarak(b) ?? Infinity))
  }, [cocok, gandaSaja, urut, jarak])
  const nama = HARI[hari - 1]
  return (
    <section className="sc-detail" aria-label={`Outlet ${nama} Minggu ke ${minggu}`}>
      <header className="sc-detail-h">
        <div className="sc-detail-t">
          <h3>{nama}<span className="sc-sub">Minggu ke {minggu}</span>{ini && <span className="sc-now">Hari ini</span>}</h3>
          <p>{rayons.length ? <>Rayon <b>{ringkasRayon(rayons)}</b> · {total} outlet{ganda > 0 && <> · <b className="sc-gdn">{ganda} ganda</b></>}</> : 'Belum ada rayon'}</p>
        </div>
        <div className="sc-tools">
          {bisaUbah && rayons.length > 0 && <button type="button" className="sc-addout primary-soft" onClick={onAtur}><Icon name="edit" size={16} /> Atur rayon</button>}
          {bisaUbah && rayons.length > 0 && <button type="button" className="ghost sc-addout" onClick={onTambahOutlet}><Icon name="plus" size={16} /> Outlet dari rayon lain</button>}
        </div>
      </header>
      {total > 0 && <div className="sc-bar">
        <label className="sc-q"><span className="sr-only">Cari outlet hari {nama}</span><Icon name="search" size={16} />
          <input type="search" placeholder="Cari nama, ID, atau alamat" value={q} onChange={e => { setQ(e.target.value); setMaks(HALAMAN) }} /></label>
        <button type="button" className={`ghost sc-loc ${pos ? 'on' : ''}`} onClick={lokasi.ambil} aria-busy={lokasi.muat} disabled={lokasi.muat} aria-label="Hitung jarak dari lokasi saya">{!lokasi.muat && <Icon name="pin" size={16} />} {lokasi.muat ? 'Mencari lokasi…' : pos ? 'Perbarui jarak' : 'Hitung jarak'}</button>
        {pos && <div className="sc-seg" role="group" aria-label="Urutkan outlet">
          <button type="button" aria-pressed={urut === 'nama'} onClick={() => setUrut('nama')}>Nama</button>
          <button type="button" aria-pressed={urut === 'dekat'} onClick={() => setUrut('dekat')}>Terdekat</button></div>}
        {ganda > 0 && <div className="sc-seg" role="group" aria-label="Saring outlet">
          <button type="button" aria-pressed={!gandaSaja} onClick={() => { setGandaSaja(false); setMaks(HALAMAN) }}>Semua</button>
          <button type="button" aria-pressed={gandaSaja} onClick={() => { setGandaSaja(true); setMaks(HALAMAN) }}>Ganda ({ganda})</button></div>}
      </div>}
      {lokasi.pesan && <p className="err sc-locmsg" role="status">{lokasi.pesan}</p>}
      {rayons.length === 0 && <div className="sc-blank"><Icon name="calendar" size={28} /><b>Belum ada rayon</b>
        {bisaUbah && <button type="button" onClick={onAtur}><Icon name="plus" size={16} /> Pilih rayon</button>}</div>}
      {rayons.length > 0 && total === 0 && <div className="sc-blank"><Icon name="store" size={28} /><b>Rayon ini belum punya outlet</b></div>}
      {total > 0 && tampil.length === 0 && <div className="sc-blank"><Icon name="search" size={28} /><b>Tidak ada outlet yang cocok</b></div>}
      {tampil.length > 0 && <>
        <OutletTabel baris={tampil.slice(0, maks)} rayonHari={rayons} bisaUbah={bisaUbah} onLepas={onLepasOutlet} jarak={jarak} />
        <div className="sc-more"><span>Menampilkan {Math.min(maks, tampil.length)} dari {tampil.length}{q.trim() || gandaSaja ? ' hasil' : ' outlet'}</span>
          {tampil.length > maks && <button type="button" className="ghost small" onClick={() => setMaks(m => m + HALAMAN)}>Tampilkan lebih banyak</button>}</div></>}
    </section>)
}
