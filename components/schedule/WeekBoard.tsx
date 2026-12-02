'use client'
import { useMemo, useState } from 'react'
import Icon from '../Icon'
import OutletTabel from './OutletTabel'
import { HARI, adalahGanda, kodeRayon, outletHari, ringkasRayon, type Baris, type OutletJadwal } from '../../lib/jadwal'

const HALAMAN = 30   // jumlah outlet yang tampil sekaligus; sisanya lewat tombol "Tampilkan lebih banyak"

// Satu minggu: enam ubin hari di atas (ringkas: rayon, jumlah outlet, jumlah outlet ganda), lalu rincian outlet HANYA untuk hari yang dipilih.
// Dengan begitu halaman tidak panjang, kolom cari hanya satu, dan alamat panjang punya ruang yang cukup.
export default function WeekBoard({ minggu, rows, per, posisi, hari, onHari, bisaUbah, onTambah, onLepas, onTambahOutlet, onLepasOutlet }: {
  minggu: number; rows: Baris[]; per: Map<number, OutletJadwal[]>; posisi: { minggu: number; hari: number } | null
  hari: number; onHari: (h: number) => void; bisaUbah: boolean; onTambah: (h: number) => void; onLepas: (b: Baris) => void
  onTambahOutlet: (h: number) => void; onLepasOutlet: (o: OutletJadwal, rayons: number[]) => void }) {
  const dayRows = (h: number) => rows.filter(x => x.minggu === minggu && x.hari === h).sort((a, b) => a.rayon - b.rayon)
  return (<>
    <div className="sc-tiles" role="group" aria-label={`Hari pada Minggu ke ${minggu}`}>
      {HARI.map((nama, i) => {
        const h = i + 1, rs = dayRows(h), sel = h === hari, ini = posisi?.minggu === minggu && posisi.hari === h
        const { total: n, ganda: g } = outletHari(rs.map(x => x.rayon), per)
        return (
          <article key={h} className={`sc-tile ${sel ? 'sel' : ''} ${ini ? 'today' : ''} ${rs.length ? '' : 'kosong'}`} aria-label={`${nama}, Minggu ke ${minggu}`}>
            <button type="button" className="sc-tile-main" aria-pressed={sel} onClick={() => onHari(h)}
              aria-label={`${nama}: ${rs.length ? ringkasRayon(rs.map(x => x.rayon)) : 'belum ada rayon'}, ${n} outlet${g ? `, ${g} ganda` : ''}. Lihat outlet`}>
              <span className="sc-tile-day">{nama}{ini && <span className="sc-now">Hari ini</span>}</span>
              <span className="sc-tile-n"><b>{n}</b> outlet</span>
              {g > 0 && <span className="sc-tile-g">{g} ganda</span>}
            </button>
            {rs.length > 0
              ? <ul className="sc-chips" aria-label="Rayon terjadwal">{rs.map(b => <li key={b.id} className="sc-chip"><b>{kodeRayon(b.rayon)}</b>
                  {bisaUbah && <button type="button" aria-label={`Lepas ${kodeRayon(b.rayon)} dari ${nama} Minggu ke ${minggu}`} title="Lepas rayon" onClick={() => onLepas(b)}><Icon name="close" size={14} /></button>}</li>)}</ul>
              : <p className="sc-tile-empty">Belum ada rayon</p>}
            {bisaUbah && <button type="button" className="sc-tile-add" aria-label={`Tambah rayon untuk ${nama} Minggu ke ${minggu}`} onClick={() => onTambah(h)}><Icon name="plus" size={16} /> Rayon</button>}
          </article>)
      })}
    </div>
    <DayDetail key={`${minggu}-${hari}`} minggu={minggu} hari={hari} rs={dayRows(hari)} per={per} ini={posisi?.minggu === minggu && posisi.hari === hari} bisaUbah={bisaUbah}
      onTambah={() => onTambah(hari)} onTambahOutlet={() => onTambahOutlet(hari)} onLepasOutlet={onLepasOutlet} />
  </>)
}

function DayDetail({ minggu, hari, rs, per, ini, bisaUbah, onTambah, onTambahOutlet, onLepasOutlet }: {
  minggu: number; hari: number; rs: Baris[]; per: Map<number, OutletJadwal[]>; ini: boolean; bisaUbah: boolean
  onTambah: () => void; onTambahOutlet: () => void; onLepasOutlet: (o: OutletJadwal, rayons: number[]) => void }) {
  const [q, setQ] = useState(''), [maks, setMaks] = useState(HALAMAN), [gandaSaja, setGandaSaja] = useState(false)
  const rayons = useMemo(() => rs.map(x => x.rayon), [rs])
  const { total, ganda, tampil: cocok } = useMemo(() => outletHari(rayons, per, q), [rayons, per, q])
  const tampil = useMemo(() => (gandaSaja ? cocok.filter(adalahGanda) : cocok), [cocok, gandaSaja])
  const nama = HARI[hari - 1]
  return (
    <section className="sc-detail" aria-label={`Outlet ${nama} Minggu ke ${minggu}`}>
      <header className="sc-detail-h">
        <div className="sc-detail-t">
          <h3>{nama}<span className="sc-sub">Minggu ke {minggu}</span>{ini && <span className="sc-now">Hari ini</span>}</h3>
          <p>{rayons.length ? <>Rayon <b>{ringkasRayon(rayons)}</b> · {total} outlet{ganda > 0 && <> · <b className="sc-gdn">{ganda} ganda</b></>}</> : 'Belum ada rayon pada hari ini'}</p>
        </div>
        <div className="sc-tools">
          {total > 0 && <label className="sc-q"><span className="sr-only">Cari outlet hari {nama}</span><Icon name="search" size={16} />
            <input type="search" placeholder="Cari nama, ID, atau alamat" value={q} onChange={e => { setQ(e.target.value); setMaks(HALAMAN) }} /></label>}
          {ganda > 0 && <div className="sc-seg" role="group" aria-label="Saring outlet">
            <button type="button" aria-pressed={!gandaSaja} onClick={() => { setGandaSaja(false); setMaks(HALAMAN) }}>Semua</button>
            <button type="button" aria-pressed={gandaSaja} onClick={() => { setGandaSaja(true); setMaks(HALAMAN) }}>Ganda ({ganda})</button></div>}
          {bisaUbah && rayons.length > 0 && <button type="button" className="ghost sc-addout" onClick={onTambahOutlet}><Icon name="plus" size={16} /> Outlet dari rayon lain</button>}
        </div>
      </header>
      {ganda > 0 && <p className="sc-legend">Outlet bertanda <span className="sc-gd">Ganda</span> ada di lebih dari satu rayon. Kolom Rayon menampilkan semuanya; warna yang terisi penuh adalah rayon hari ini.</p>}
      {rayons.length === 0 && <div className="sc-blank"><Icon name="calendar" size={28} /><b>Hari ini belum punya jadwal rayon</b>
        <p>{bisaUbah ? 'Pilih rayon yang dikunjungi frontliner pada hari ini.' : 'Jadwal belum diisi.'}</p>
        {bisaUbah && <button type="button" onClick={onTambah}><Icon name="plus" size={16} /> Pilih rayon</button>}</div>}
      {rayons.length > 0 && total === 0 && <div className="sc-blank"><Icon name="store" size={28} /><b>Rayon ini belum punya outlet</b><p>Belum ada outlet aktif untuk frontliner ini di rayon yang dipilih.{bisaUbah ? ' Anda bisa menambahkan outlet dari rayon lain dengan tombol di atas.' : ''}</p></div>}
      {total > 0 && tampil.length === 0 && <div className="sc-blank"><Icon name="search" size={28} /><b>Tidak ada outlet yang cocok</b><p>Coba kata kunci lain atau hapus pencarian.</p></div>}
      {tampil.length > 0 && <>
        <OutletTabel baris={tampil.slice(0, maks)} rayonHari={rayons} bisaUbah={bisaUbah} onLepas={onLepasOutlet} />
        <div className="sc-more"><span>Menampilkan {Math.min(maks, tampil.length)} dari {tampil.length}{q.trim() || gandaSaja ? ' hasil' : ' outlet'}</span>
          {tampil.length > maks && <button type="button" className="ghost small" onClick={() => setMaks(m => m + HALAMAN)}>Tampilkan lebih banyak</button>}</div></>}
    </section>)
}
