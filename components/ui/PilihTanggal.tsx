'use client'
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type SyntheticEvent } from 'react'
import { createPortal } from 'react-dom'
import Icon from '../Icon'

// Pengganti <input type="date | month | datetime-local | time"> bawaan browser. Format nilainya sama persis:
// date "2026-12-21", month "2026-12", datetime "2026-12-21T08:30", time "08:30". Dihitung tanpa zona waktu.
type Jenis = 'date' | 'month' | 'datetime' | 'time'
const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']
const HARI = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min']
const pad = (n: number) => String(n).padStart(2, '0')
const iso = (x: Date) => x.toISOString().slice(0, 10)
const utc = (t: string) => new Date(`${t}T00:00:00Z`)
const geser = (t: string, n: number) => { const x = utc(t); x.setUTCDate(x.getUTCDate() + n); return iso(x) }
const hariIniLokal = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` }
const tulisTanggal = (t: string) => `${+t.slice(8, 10)} ${BULAN[+t.slice(5, 7) - 1].slice(0, 3)} ${t.slice(0, 4)}`
function tulis(jenis: Jenis, v: string) {
  if (!v) return ''
  if (jenis === 'time') return v.slice(0, 5)
  if (jenis === 'month') return `${BULAN[+v.slice(5, 7) - 1]} ${v.slice(0, 4)}`
  return jenis === 'datetime' ? `${tulisTanggal(v)}, ${v.slice(11, 16)}` : tulisTanggal(v)
}
const tahan = (e: SyntheticEvent) => e.stopPropagation()

export default function PilihTanggal({ jenis = 'date', value, onChange, min, max, kosong, disabled, 'aria-label': label }: {
  jenis?: Jenis; value: string; onChange: (e: { target: { value: string } }) => void; min?: string; max?: string
  kosong?: string; disabled?: boolean; 'aria-label'?: string }) {
  const [buka, setBuka] = useState(false)
  const [lihat, setLihat] = useState('')          // tanggal yang disorot; bulan yang tampil mengikutinya
  const [pilihBulan, setPilihBulan] = useState(false)
  const [gaya, setGaya] = useState<CSSProperties>({ visibility: 'hidden' })
  const tombol = useRef<HTMLButtonElement>(null), pop = useRef<HTMLDivElement>(null)

  const hariIni = hariIniLokal()
  const tgl = jenis === 'time' ? '' : value.slice(0, 10)
  const jam = jenis === 'time' ? value.slice(0, 5) : value.slice(11, 16)
  const boleh = (t: string) => (!min || t >= min.slice(0, t.length)) && (!max || t <= max.slice(0, t.length))
  const teks = tulis(jenis, value) || kosong || (jenis === 'time' ? 'Pilih jam' : jenis === 'month' ? 'Pilih bulan' : 'Pilih tanggal')

  const tutup = () => { setBuka(false); tombol.current?.focus({ preventScroll: true }) }
  const kirim = (v: string) => { if (v !== value) onChange({ target: { value: v } }) }
  function bukaPop() {
    if (buka) return tutup()
    const awal = jenis === 'month' ? (value ? `${value}-01` : hariIni) : tgl || (max && hariIni > max ? max.slice(0, 10) : hariIni)
    setLihat(awal); setPilihBulan(false); setGaya({ visibility: 'hidden' }); setBuka(true)
  }

  const letakkan = useCallback(() => {
    const r = tombol.current?.getBoundingClientRect(), p = pop.current; if (!r || !p) return
    if (window.innerWidth <= 600) { setGaya({}); return }
    const l = p.offsetWidth, t = p.offsetHeight, vh = window.innerHeight
    const atas = r.bottom + 6 + t <= vh - 8 ? r.bottom + 6 : r.top - 6 - t >= 8 ? r.top - 6 - t : Math.max(8, vh - t - 8)
    setGaya({ top: atas, left: Math.max(8, Math.min(r.left, window.innerWidth - l - 8)) })
  }, [])
  useLayoutEffect(() => { if (buka) letakkan() }, [buka, pilihBulan, lihat, letakkan])
  useEffect(() => {
    if (!buka) return
    const luar = (e: MouseEvent) => { const t = e.target as Node; if (!pop.current?.contains(t) && !tombol.current?.contains(t)) setBuka(false) }
    document.addEventListener('mousedown', luar); window.addEventListener('resize', letakkan); window.addEventListener('scroll', letakkan, true)
    return () => { document.removeEventListener('mousedown', luar); window.removeEventListener('resize', letakkan); window.removeEventListener('scroll', letakkan, true) }
  }, [buka, letakkan])

  // Saat dibuka: fokus ke pilihan aktif, dan gulir kolom jam/menit ke nilainya
  const siap = buka && gaya.visibility !== 'hidden'
  useEffect(() => {
    if (!siap) return
    pop.current?.querySelectorAll<HTMLElement>('.pt-jam>div').forEach(k => { const on = k.querySelector<HTMLElement>('.on'); if (on) k.scrollTop = on.offsetTop - k.clientHeight / 2 + on.offsetHeight / 2 })
    pop.current?.querySelector<HTMLElement>('[data-fokus]')?.focus({ preventScroll: true })
  }, [siap, pilihBulan])

  function tekan(e: KeyboardEvent) {
    e.stopPropagation()
    if (e.key === 'Escape') { e.preventDefault(); tutup() }
    else if (e.key === 'Tab') {   // fokus berputar di dalam kalender
      const f = Array.from(pop.current!.querySelectorAll<HTMLElement>('button:not(:disabled)')).filter(x => x.tabIndex >= 0)
      const i = f.indexOf(document.activeElement as HTMLElement)
      e.preventDefault(); f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length]?.focus()
    } else if ((e.target as HTMLElement).classList.contains('rt-d')) {
      const n = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key]
      if (!n) return
      e.preventDefault()
      const t = geser(lihat, n); if (!boleh(t)) return
      setLihat(t); requestAnimationFrame(() => pop.current?.querySelector<HTMLElement>(`[data-t="${t}"]`)?.focus())
    }
  }

  const y = +lihat.slice(0, 4), m = +lihat.slice(5, 7) - 1
  const pindah = (bln: number) => setLihat(iso(new Date(Date.UTC(y, m + bln, 1))))
  const nav = (judul: string, langkah: number, satuan: string, onJudul?: () => void) => <div className="rt-nav">
    <button type="button" className="ghost iconbtn" aria-label={`${satuan} sebelumnya`} onClick={() => pindah(-langkah)}><Icon name="back" size={16} /></button>
    {onJudul ? <button type="button" className="pt-judul" aria-label={`Pilih bulan, sekarang ${judul}`} onClick={onJudul}>{judul}</button> : <b aria-live="polite">{judul}</b>}
    <button type="button" className="ghost iconbtn" aria-label={`${satuan} berikutnya`} onClick={() => pindah(langkah)}><Icon name="chevron" size={16} /></button>
  </div>

  const kisiBulan = <div className="rt-kal">
    {nav(String(y), 12, 'Tahun')}
    <div className="pt-bulan">{BULAN.map((b, i) => { const k = `${y}-${pad(i + 1)}`, on = i === m
      return <button type="button" key={b} disabled={!boleh(k)} className={(jenis === 'month' ? value === k : on) ? 'on' : ''} data-fokus={on || undefined}
        onClick={() => { if (jenis === 'month') { kirim(k); tutup() } else { setLihat(`${k}-01`); setPilihBulan(false) } }}>{b.slice(0, 3)}</button> })}</div>
  </div>

  const kosongDepan = lihat ? (utc(`${y}-${pad(m + 1)}-01`).getUTCDay() + 6) % 7 : 0
  const jumlah = lihat ? new Date(Date.UTC(y, m + 1, 0)).getUTCDate() : 0
  const kalender = <div className="rt-kal">
    {nav(`${BULAN[m]} ${y}`, 1, 'Bulan', () => setPilihBulan(true))}
    <div className="rt-grid">
      {HARI.map(h => <span key={h} className="rt-h">{h}</span>)}
      {Array.from({ length: kosongDepan }, (_, i) => <span key={`k${i}`} />)}
      {Array.from({ length: jumlah }, (_, i) => { const t = `${y}-${pad(m + 1)}-${pad(i + 1)}`
        return <button type="button" key={t} data-t={t} data-fokus={t === lihat || undefined} tabIndex={t === lihat ? 0 : -1} disabled={!boleh(t)}
          className={`rt-d ${t === tgl ? 'in awal akhir' : ''} ${t === hariIni ? 'ini' : ''}`} aria-pressed={t === tgl} aria-label={tulisTanggal(t)}
          onClick={() => { setLihat(t); if (jenis === 'datetime') kirim(`${t}T${jam || '08:00'}`); else { kirim(t); tutup() } }}>{i + 1}</button> })}
    </div>
  </div>

  const ubahJam = (hh: string, mm: string) => kirim(jenis === 'time' ? `${hh}:${mm}` : `${tgl || lihat}T${hh}:${mm}`)
  const [hh, mm] = jam ? jam.split(':') : ['', '']
  const kolom = (nama: string, n: number, aktif: string, pilih: (v: string) => void) => <div role="group" aria-label={nama}>
    {Array.from({ length: n }, (_, i) => { const v = pad(i)
      return <button type="button" key={v} className={v === aktif ? 'on' : ''} aria-pressed={v === aktif} aria-label={`${nama} ${v}`} tabIndex={v === (aktif || '00') ? 0 : -1}
        data-fokus={(jenis === 'time' && nama === 'Jam' && v === (aktif || '00')) || undefined}
        onClick={e => { pilih(v); e.currentTarget.focus() }}
        onKeyDown={e => { const d = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0; if (!d) return; e.preventDefault()
          const s = (d > 0 ? e.currentTarget.nextElementSibling : e.currentTarget.previousElementSibling) as HTMLButtonElement | null; s?.focus(); s?.click() }}>{v}</button> })}
  </div>

  return <>
    <button type="button" ref={tombol} className={`pl-btn pt-btn ${buka ? 'buka' : ''}`} disabled={disabled} aria-haspopup="dialog" aria-expanded={buka}
      aria-label={label ? `${label}: ${teks}` : undefined} onClick={bukaPop}>
      <Icon name="calendar" size={18} /><span>{teks}</span>
    </button>
    {buka && createPortal(<div className={`pl-pop pt-pop pt-${jenis}`} ref={pop} style={gaya} role="dialog" aria-label={label || 'Pilih waktu'} onClick={tahan} onMouseDown={tahan} onKeyDown={tekan}>
      <div className="pt-isi">
        {jenis !== 'time' && (jenis === 'month' || pilihBulan ? kisiBulan : kalender)}
        {(jenis === 'time' || jenis === 'datetime') && <div className="pt-jam">
          {kolom('Jam', 24, hh, v => ubahJam(v, mm || '00'))}{kolom('Menit', 60, mm, v => ubahJam(hh || '00', v))}
        </div>}
      </div>
      {(jenis === 'time' || jenis === 'datetime') && <div className="pt-kaki">
        {jenis === 'datetime' && <button type="button" className="ghost" onClick={() => { kirim(''); tutup() }}>Kosongkan</button>}
        <button type="button" onClick={tutup}>Selesai</button>
      </div>}
    </div>, document.body)}
  </>
}
