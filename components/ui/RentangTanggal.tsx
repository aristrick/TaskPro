'use client'
import { useEffect, useMemo, useRef, useState } from 'react'
import Icon from '../Icon'

// Satu kolom untuk memilih tanggal atau rentang tanggal. Klik pertama = tanggal awal, klik kedua = tanggal akhir (klik dua kali pada tanggal yang sama = satu hari).
// Nilai berupa teks YYYY-MM-DD, dihitung tanpa zona waktu supaya tidak bergeser.
const pad = (n: number) => String(n).padStart(2, '0')
const kunci = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`
const dariKunci = (t: string) => ({ y: +t.slice(0, 4), m: +t.slice(5, 7) - 1, d: +t.slice(8, 10) })
const geser = (t: string, n: number) => { const { y, m, d } = dariKunci(t); const x = new Date(Date.UTC(y, m, d + n)); return kunci(x.getUTCFullYear(), x.getUTCMonth(), x.getUTCDate()) }
const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']
const SINGKAT = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']
const HARI = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min']
const pendek = (t: string, tahun = true) => { const { y, m, d } = dariKunci(t); return `${d} ${SINGKAT[m]}${tahun ? ` ${y}` : ''}` }

export function labelRentang(dari: string, sampai: string, hariIni: string): string {
  if (dari === sampai) return dari === hariIni ? `Hari ini · ${pendek(dari)}` : pendek(dari)
  const a = dariKunci(dari), b = dariKunci(sampai)
  return a.y === b.y ? `${pendek(dari, false)} – ${pendek(sampai)}` : `${pendek(dari)} – ${pendek(sampai)}`
}

export default function RentangTanggal({ dari, sampai, hariIni, onPilih, label = 'Tanggal' }: {
  dari: string; sampai: string; hariIni: string; onPilih: (dari: string, sampai: string) => void; label?: string }) {
  const [buka, setBuka] = useState(false)
  const [bulan, setBulan] = useState(() => { const { y, m } = dariKunci(sampai); return { y, m } })
  const [awal, setAwal] = useState<string | null>(null)       // klik pertama sudah dilakukan, menunggu tanggal akhir
  const [intip, setIntip] = useState<string | null>(null)     // tanggal yang sedang disorot saat memilih tanggal akhir
  const wadah = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!buka) return
    const tutup = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent) { if (e.key === 'Escape') { setBuka(false); setAwal(null) } }
      else if (!wadah.current?.contains(e.target as Node)) { setBuka(false); setAwal(null) }
    }
    document.addEventListener('mousedown', tutup); document.addEventListener('keydown', tutup)
    return () => { document.removeEventListener('mousedown', tutup); document.removeEventListener('keydown', tutup) }
  }, [buka])

  const pintasan = useMemo(() => {
    const { y, m } = dariKunci(hariIni), bulanIni = kunci(y, m, 1)
    const akhirLalu = geser(bulanIni, -1), awalLalu = kunci(dariKunci(akhirLalu).y, dariKunci(akhirLalu).m, 1)
    return [
      { t: 'Hari ini', a: hariIni, b: hariIni }, { t: 'Kemarin', a: geser(hariIni, -1), b: geser(hariIni, -1) },
      { t: '7 hari', a: geser(hariIni, -6), b: hariIni }, { t: '30 hari', a: geser(hariIni, -29), b: hariIni },
      { t: 'Bulan ini', a: bulanIni, b: hariIni }, { t: 'Bulan lalu', a: awalLalu, b: akhirLalu },
    ]
  }, [hariIni])

  function bukaPopover() {
    if (buka) { setBuka(false); setAwal(null); return }
    const { y, m } = dariKunci(sampai); setBulan({ y, m }); setAwal(null); setIntip(null); setBuka(true)
  }
  function pakai(a: string, b: string) { onPilih(a <= b ? a : b, a <= b ? b : a); setBuka(false); setAwal(null) }
  function klikTanggal(t: string) { if (awal == null) setAwal(t); else pakai(awal, t) }
  const pindahBulan = (n: number) => setBulan(({ y, m }) => { const x = new Date(Date.UTC(y, m + n, 1)); return { y: x.getUTCFullYear(), m: x.getUTCMonth() } })

  // Sel kalender: kosong di awal supaya tanggal 1 jatuh di hari yang benar (Senin = kolom pertama).
  const sel = useMemo(() => {
    const jml = new Date(Date.UTC(bulan.y, bulan.m + 1, 0)).getUTCDate(), geserAwal = (new Date(Date.UTC(bulan.y, bulan.m, 1)).getUTCDay() + 6) % 7
    return [...Array(geserAwal).fill(null), ...Array.from({ length: jml }, (_, i) => kunci(bulan.y, bulan.m, i + 1))] as (string | null)[]
  }, [bulan])
  const a = awal ?? dari, b = awal != null ? (intip ?? awal) : sampai
  const [lo, hi] = a <= b ? [a, b] : [b, a]

  return (
    <div className="rt" ref={wadah}>
      <button type="button" className={`rt-btn ${buka ? 'on' : ''}`} aria-haspopup="dialog" aria-expanded={buka} aria-label={`${label}: ${labelRentang(dari, sampai, hariIni)}`} onClick={bukaPopover}>
        <Icon name="calendar" size={18} /><span>{labelRentang(dari, sampai, hariIni)}</span><Icon name="chevron" size={16} />
      </button>
      {buka && <div className="rt-pop" role="dialog" aria-label="Pilih tanggal">
        <div className="rt-pin" role="group" aria-label="Pintasan tanggal">
          {pintasan.map(p => <button type="button" key={p.t} className={p.a === dari && p.b === sampai && awal == null ? 'on' : ''} onClick={() => pakai(p.a, p.b)}>{p.t}</button>)}
        </div>
        <div className="rt-kal">
          <div className="rt-nav">
            <button type="button" className="ghost iconbtn" aria-label="Bulan sebelumnya" onClick={() => pindahBulan(-1)}><Icon name="back" size={16} /></button>
            <b aria-live="polite">{BULAN[bulan.m]} {bulan.y}</b>
            <button type="button" className="ghost iconbtn" aria-label="Bulan berikutnya" onClick={() => pindahBulan(1)}><Icon name="chevron" size={16} /></button>
          </div>
          <div className="rt-grid" role="grid" aria-label={`${BULAN[bulan.m]} ${bulan.y}`}>
            {HARI.map(h => <span key={h} className="rt-h" role="columnheader">{h}</span>)}
            {sel.map((t, i) => t == null ? <span key={`k${i}`} /> :
              <button type="button" key={t} role="gridcell" className={`rt-d ${t >= lo && t <= hi ? 'in' : ''} ${t === lo ? 'awal' : ''} ${t === hi ? 'akhir' : ''} ${t === hariIni ? 'ini' : ''}`}
                aria-pressed={t >= lo && t <= hi} aria-label={pendek(t)} onClick={() => klikTanggal(t)} onMouseEnter={() => awal != null && setIntip(t)} onFocus={() => awal != null && setIntip(t)}>{+t.slice(8)}</button>)}
          </div>
          <p className="rt-ket" aria-live="polite">{awal == null ? labelRentang(dari, sampai, hariIni) : `${pendek(awal)} – pilih tanggal akhir`}</p>
        </div>
      </div>}
    </div>)
}
