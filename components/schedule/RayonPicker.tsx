'use client'
import { useEffect, useMemo, useRef, useState } from 'react'
import Icon from '../Icon'
import { RAYON, kodeRayon, labelHari, letakRayon, namaHari, outletHari, type Baris, type OutletJadwal } from '../../lib/jadwal'

// Atur rayon satu hari: 24 kartu R01–R24, ketuk untuk memilih atau membatalkan (boleh lebih dari satu), lalu Simpan.
// Rayon yang juga dipakai di hari lain diberi titik dan keterangan di tooltip. Esc menutup, fokus tidak keluar dari kotak.
export default function RayonPicker({ minggu, hari, rows, per, onSimpan, onTutup }: {
  minggu: number; hari: number; rows: Baris[]; per: Map<number, OutletJadwal[]>; onSimpan: (rayon: number[]) => void; onTutup: () => void }) {
  const box = useRef<HTMLDivElement>(null)
  const awal = useMemo(() => rows.filter(x => x.minggu === minggu && x.hari === hari).map(x => x.rayon).sort((a, b) => a - b), [rows, minggu, hari])
  const [pilih, setPilih] = useState<number[]>(awal)
  const berubah = pilih.length !== awal.length || pilih.some(r => !awal.includes(r))
  const total = useMemo(() => outletHari(pilih, per).total, [pilih, per])
  const ganti = (r: number) => setPilih(p => (p.includes(r) ? p.filter(x => x !== r) : [...p, r].sort((a, b) => a - b)))

  useEffect(() => {
    const kembali = document.activeElement as HTMLElement | null
    box.current?.querySelector<HTMLElement>('button.rp')?.focus()
    return () => { kembali?.focus?.() }
  }, [])
  function tombol(e: React.KeyboardEvent) {
    if (e.key === 'Escape') { e.stopPropagation(); onTutup() }
    else if (e.key === 'Tab') {
      const f = Array.from(box.current!.querySelectorAll<HTMLElement>('button')).filter(x => !(x as HTMLButtonElement).disabled)
      if (!f.length) return
      const a = f[0], z = f[f.length - 1]
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus() }
      else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus() }
    }
  }
  return (
    <div className="overlay" onMouseDown={e => e.target === e.currentTarget && onTutup()} onKeyDown={tombol}>
      <div className="dialog left rpbox" role="dialog" aria-modal="true" aria-labelledby="rp-judul" ref={box}>
        <header className="rp-head">
          <div><h3 id="rp-judul">Atur rayon · {namaHari(hari)}</h3><p className="muted">Minggu ke {minggu}</p></div>
          <button type="button" className="ghost iconbtn" aria-label="Tutup" onClick={onTutup}><Icon name="close" size={18} /></button>
        </header>
        <div className="rp-sum" aria-live="polite">
          {pilih.length === 0 ? <span className="muted">Belum ada rayon dipilih</span>
            : <><b>{pilih.length}</b> rayon dipilih · <b>{total}</b> outlet</>}
          {pilih.length > 0 && <button type="button" className="pm-link" onClick={() => setPilih([])}>Kosongkan</button>}
        </div>
        <div className="rpgrid" role="group" aria-label="Daftar rayon">
          {RAYON.map(r => {
            const on = pilih.includes(r), lain = letakRayon(rows, r).filter(x => !(x.minggu === minggu && x.hari === hari))
            const n = per.get(r)?.length || 0
            const ket = lain.length ? `Juga dijadwalkan di ${lain.map(x => labelHari(x.minggu, x.hari)).join(', ')}` : ''
            return <button type="button" key={r} className={`rp ${on ? 'on' : ''} ${lain.length ? 'dipakai' : ''}`} aria-pressed={on} title={ket || undefined}
              aria-label={`${kodeRayon(r)}, ${n} outlet${ket ? `, ${ket}` : ''}`} onClick={() => ganti(r)}>
              <b>{kodeRayon(r)}</b><small>{n} outlet</small>{on && <span className="rp-ck" aria-hidden="true"><Icon name="check" size={12} /></span>}</button>
          })}
        </div>
        <div className="dbtns">
          <button type="button" className="ghost" onClick={onTutup}>Batal</button>
          <button type="button" disabled={!berubah} onClick={() => onSimpan(pilih)}>Simpan</button>
        </div>
      </div>
    </div>)
}
