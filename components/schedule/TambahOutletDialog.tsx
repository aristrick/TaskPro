'use client'
import { useEffect, useMemo, useRef, useState } from 'react'
import Icon from '../Icon'
import RayonTag from './RayonTag'
import { kodeRayon, semuaRayon, type OutletJadwal } from '../../lib/jadwal'

const HALAMAN = 40, MAKS_PILIH = 200   // 200 = batas satu panggilan di database (outlet_rayon_tambah)

// Memasukkan outlet milik frontliner ini yang berada di rayon lain ke rayon hari yang sedang dibuka, supaya bisa dikunjungi lagi
// (mis. karena ada pesanan). Outlet tetap SATU outlet: Outlet ID dan riwayat penjualannya sama, hanya ikut tampil di rayon tujuan.
// Memakai gaya dialog aplikasi: Esc menutup, fokus tidak keluar dari kotak.
export default function TambahOutletDialog({ rayons, outlets, onTambah, onTutup }: {
  rayons: number[]; outlets: OutletJadwal[]; onTambah: (ids: number[], rayon: number) => void; onTutup: () => void }) {
  const box = useRef<HTMLDivElement>(null), cari = useRef<HTMLInputElement>(null), kembali = useRef<Element | null>(null)
  const [target, setTarget] = useState(rayons[0] ?? 1)
  const [sumber, setSumber] = useState(0)
  const [q, setQ] = useState('')
  const [pilih, setPilih] = useState<Set<number>>(new Set())
  const [maks, setMaks] = useState(HALAMAN)
  useEffect(() => { kembali.current = document.activeElement; cari.current?.focus(); return () => { (kembali.current as HTMLElement | null)?.focus?.() } }, [])

  const sumberRayon = useMemo(() => [...new Set(outlets.flatMap(semuaRayon))].sort((a, b) => a - b), [outlets])
  const kandidat = useMemo(() => {
    const k = q.trim().toLowerCase()
    return outlets
      .filter(o => !semuaRayon(o).includes(target) && (!sumber || semuaRayon(o).includes(sumber)) && (!k || `${o.name} ${o.ext_id || ''} ${o.address}`.toLowerCase().includes(k)))
      .sort((a, b) => a.name.localeCompare(b.name))
  }, [outlets, target, sumber, q])

  const ganti = (id: number) => setPilih(s => { const n = new Set(s); if (n.has(id)) n.delete(id); else if (n.size < MAKS_PILIH) n.add(id); return n })
  function tombol(e: React.KeyboardEvent) {
    if (e.key === 'Escape') { e.stopPropagation(); onTutup() }
    else if (e.key === 'Tab') {
      const f = Array.from(box.current!.querySelectorAll<HTMLElement>('button, input, select')).filter(x => !(x as HTMLButtonElement).disabled)
      if (!f.length) return
      const a = f[0], z = f[f.length - 1]
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus() }
      else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus() }
    }
  }
  return (
    <div className="overlay" onMouseDown={e => e.target === e.currentTarget && onTutup()} onKeyDown={tombol}>
      <div className="dialog left tdbox" role="dialog" aria-modal="true" aria-labelledby="td-judul" ref={box}>
        <h3 id="td-judul">Tambah outlet dari rayon lain</h3>
        <p className="rpsub">Outlet yang dipilih tetap satu outlet (Outlet ID dan riwayat penjualannya sama). Ia hanya ikut tampil di rayon tujuan, dan di kedua rayon diberi tanda <b>Ganda</b>.</p>
        <div className="td-filter">
          {rayons.length > 1
            ? <label className="td-f">Masukkan ke rayon<select value={target} onChange={e => { setTarget(Number(e.target.value)); setPilih(new Set()); setMaks(HALAMAN) }}>
                {rayons.map(r => <option key={r} value={r}>{kodeRayon(r)}</option>)}</select></label>
            : <p className="td-target">Masuk ke rayon <RayonTag r={target} aktif /></p>}
          <label className="td-f">Ambil dari<select value={sumber} onChange={e => { setSumber(Number(e.target.value)); setMaks(HALAMAN) }}>
            <option value={0}>Semua rayon</option>{sumberRayon.filter(r => r !== target).map(r => <option key={r} value={r}>{kodeRayon(r)}</option>)}</select></label>
          <label className="sc-q td-q"><span className="sr-only">Cari outlet</span><Icon name="search" size={16} />
            <input ref={cari} type="search" placeholder="Cari nama, ID, atau alamat" value={q} onChange={e => { setQ(e.target.value); setMaks(HALAMAN) }} /></label>
        </div>
        {kandidat.length === 0
          ? <div className="sc-blank"><Icon name="search" size={28} /><b>Tidak ada outlet yang bisa ditambahkan</b><p>{q.trim() || sumber ? 'Coba kata kunci atau rayon lain.' : `Semua outlet frontliner ini sudah ada di ${kodeRayon(target)}.`}</p></div>
          : <ul className="td-list" aria-label="Outlet yang bisa ditambahkan">{kandidat.slice(0, maks).map(o => {
              const on = pilih.has(o.id)
              return <li key={o.id}><label className={`td-row ${on ? 'on' : ''}`}>
                <input type="checkbox" checked={on} onChange={() => ganti(o.id)} />
                <span className="td-nm"><b>{o.name}</b>{o.ext_id && <span className="sc-oid">{o.ext_id}</span>}<small>{o.address}</small></span>
                <span className="sc-rtags" aria-label="Rayon outlet ini">{semuaRayon(o).map(r => <RayonTag key={r} r={r} />)}</span>
              </label></li>
            })}</ul>}
        {kandidat.length > 0 && <div className="sc-more"><span>Menampilkan {Math.min(maks, kandidat.length)} dari {kandidat.length} outlet</span>
          {kandidat.length > maks && <button type="button" className="ghost small" onClick={() => setMaks(m => m + HALAMAN)}>Tampilkan lebih banyak</button>}</div>}
        <div className="dbtns">
          <button type="button" className="ghost" onClick={onTutup}>Batal</button>
          <button type="button" className="primary" disabled={pilih.size === 0} onClick={() => onTambah([...pilih], target)}>
            {pilih.size ? `Tambahkan ${pilih.size} outlet ke ${kodeRayon(target)}` : 'Pilih outlet dulu'}</button>
        </div>
      </div>
    </div>)
}
