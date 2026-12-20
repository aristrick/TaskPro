'use client'
import Icon from '../Icon'
import RayonTag from './RayonTag'
import { fmt as fmtJarak } from '../../lib/hp'
import { ringkasRayon, semuaRayon, tambahanDiHari, type OutletJadwal } from '../../lib/jadwal'

// Daftar outlet satu hari sebagai tabel: No, Outlet (nama + alamat), Outlet ID, dan semua Rayon outlet itu.
// Dibuat tabel (bukan kisi tiga kolom) supaya mata bergerak lurus ke bawah dan tiap informasi punya kolomnya sendiri.
// Outlet ganda (ada di lebih dari satu rayon) diberi tanda "Ganda", garis oranye di sisi kiri, dan chip warna untuk tiap rayonnya.
// Chip yang terisi penuh = rayon yang sedang dibuka pada hari ini; chip pucat = rayon lain tempat outlet yang sama juga dikunjungi.
export default function OutletTabel({ baris, rayonHari, mulai = 0, bisaUbah, onLepas, jarak }: {
  baris: OutletJadwal[]; rayonHari: number[]; mulai?: number; bisaUbah: boolean; onLepas: (o: OutletJadwal, rayons: number[]) => void
  jarak?: (o: OutletJadwal) => number | null }) {   // jarak diisi bila lokasi perangkat aktif: kolom Jarak tampil
  return (
    <div className="sc-tblwrap">
      <table className="sc-tbl">
        <caption className="sr-only">Daftar outlet pada hari ini beserta rayon masing-masing</caption>
        <thead><tr>
          <th scope="col" className="no">No</th><th scope="col">Outlet</th><th scope="col">Outlet ID</th><th scope="col">Rayon</th>{jarak && <th scope="col" className="jr">Jarak</th>}
          {bisaUbah && <th scope="col" className="ak"><span className="sr-only">Aksi</span></th>}
        </tr></thead>
        <tbody>{baris.map((o, i) => {
          const rs = semuaRayon(o), ganda = rs.length > 1, lepas = tambahanDiHari(o, rayonHari)
          return <tr key={o.id} className={ganda ? 'gd' : ''}>
            <td className="no">{mulai + i + 1}</td>
            <td className="nm">
              <div className="nm-t"><b>{o.name}</b>{ganda && <span className="sc-gd" title={`Outlet ini ada di rayon ${ringkasRayon(rs)}`}>Ganda<span className="sr-only"> di rayon {ringkasRayon(rs)}</span></span>}</div>
              {o.address && <small title={o.address}>{o.address}</small>}
            </td>
            <td className="oid">{o.ext_id ? <span className="sc-oid" title="Outlet ID">{o.ext_id}</span> : <span className="muted">—</span>}</td>
            <td className="ry"><span className="sc-rtags">{rs.map(r => <RayonTag key={r} r={r} aktif={rayonHari.includes(r)} />)}</span></td>
            {jarak && <td className="jr">{(() => { const d = jarak(o); return d == null ? <span className="muted" title="Outlet ini belum punya koordinat">—</span> : <b>{fmtJarak(d)}</b> })()}</td>}
            {bisaUbah && <td className="ak">{lepas.length > 0 &&
              <button type="button" className="ghost small sc-lepas" title={`Keluarkan dari ${ringkasRayon(lepas)} (outlet tetap ada di rayon lainnya)`}
                aria-label={`Lepas ${o.name} dari ${ringkasRayon(lepas)}`} onClick={() => onLepas(o, lepas)}><Icon name="close" size={14} /> Lepas</button>}</td>}
          </tr>
        })}</tbody>
      </table>
    </div>)
}
