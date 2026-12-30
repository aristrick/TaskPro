'use client'
import { Children, Fragment, isValidElement, useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type CSSProperties, type KeyboardEvent, type ReactNode, type SyntheticEvent } from 'react'
import { createPortal } from 'react-dom'
import Icon from '../Icon'
import { letakDaftar } from '../../lib/letak'

// Pengganti <select> bawaan browser, senada dengan pemilih tanggal. Pemakaiannya sama: value, onChange(e.target.value), dan anak <option>.
// Daftar selebar kolomnya, bisa dicari bila pilihannya lebih dari 8, dan menempel di bawah layar pada HP.
type Item = { value: string; label: string }
type Props = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'value' | 'onChange' | 'children'> & {
  value: string | number; onChange: (e: { target: { value: string } }) => void; children: ReactNode
  selaluCari?: boolean; cariPlaceholder?: string; kosong?: string; tampil?: ReactNode }   // tampil = isi tombol bila berbeda dari label pilihan

const teks = (n: ReactNode): string => Children.toArray(n).map(x => typeof x === 'string' || typeof x === 'number' ? String(x) : '').join('')
function bacaOpsi(n: ReactNode): Item[] {
  return Children.toArray(n).flatMap(x => {
    if (!isValidElement<{ value?: string | number; children?: ReactNode }>(x)) return []
    if (x.type === Fragment || x.type === 'optgroup') return bacaOpsi(x.props.children)
    const label = teks(x.props.children)
    return [{ value: String(x.props.value ?? label), label }]
  })
}
// "4100-TMTB07 · T FAHRUL AMRI" ditampilkan dua baris (nama di atas, kode di bawah) supaya daftar tidak melebar
const pecah = (label: string) => { const [a, ...b] = label.split(' · '); return b.length ? { judul: b.join(' · '), sub: a } : { judul: label, sub: '' } }
const tahan = (e: SyntheticEvent) => e.stopPropagation()   // klik di daftar tidak boleh sampai ke dialog atau baris tabel di belakangnya

export default function Pilih({ value, onChange, children, className = '', onClick, onKeyDown, selaluCari = false, cariPlaceholder = 'Cari…', kosong = 'Tidak ada hasil', tampil, ...rest }: Props) {
  const opsi = bacaOpsi(children), nilai = String(value)
  const terpilih = opsi.find(o => o.value === nilai) ?? opsi[0]
  const [buka, setBuka] = useState(false), [q, setQ] = useState(''), [aktif, setAktif] = useState(0)
  const [gaya, setGaya] = useState<CSSProperties>({ visibility: 'hidden' })
  const tombol = useRef<HTMLButtonElement>(null), pop = useRef<HTMLDivElement>(null), cari = useRef<HTMLInputElement>(null), daftar = useRef<HTMLUListElement>(null)
  const id = useId()
  const bisaCari = selaluCari || opsi.length > 8
  const k = q.trim().toLowerCase()
  const hasil = k ? opsi.filter(o => o.label.toLowerCase().includes(k)) : opsi

  function bukaDaftar() {
    setQ(''); setAktif(Math.max(0, opsi.findIndex(o => o.value === nilai))); setGaya({ visibility: 'hidden' }); setBuka(true)
  }
  const tutup = (kembali = true) => { setBuka(false); if (kembali) tombol.current?.focus({ preventScroll: true }) }
  function pilih(o: Item) { tutup(); if (o.value !== nilai) onChange({ target: { value: o.value } }) }

  const letakkan = useCallback(() => {
    const r = tombol.current?.getBoundingClientRect(); if (!r) return
    if (window.innerWidth <= 600) {
      // HP: kotak tetap menempel di bawah layar (diatur CSS). Untuk daftar yang bisa dicari, tingginya dibuat tetap supaya kotak tidak
      // menyusut saat hasil tinggal sedikit: kotak cari dan hasil ada di bagian atas kotak, di atas papan ketik.
      if (!bisaCari) { setGaya({}); return }
      const vv = window.visualViewport, layar = window.innerHeight
      const tertutup = vv ? Math.max(0, layar - vv.offsetTop - vv.height) : 0   // bagian layar yang tertutup papan ketik
      const tinggi = Math.min(layar - 20 - (vv?.offsetTop ?? 0), Math.max(Math.min(520, layar * 0.7), tertutup + 250))
      setGaya({ height: tinggi, maxHeight: tinggi, ['--tertutup' as string]: `${tertutup}px` })
      return
    }
    const l = letakDaftar(r.top, window.innerHeight - r.bottom, 360)
    const lebar = Math.min(Math.max(r.width, 240), window.innerWidth - 16)
    setGaya({ width: lebar, maxHeight: l.tinggi, left: Math.max(8, Math.min(r.left, window.innerWidth - lebar - 8)),
      ...(l.naik ? { bottom: window.innerHeight - r.top + 6 } : { top: r.bottom + 6 }) })
  }, [bisaCari])

  useLayoutEffect(() => { if (buka) letakkan() }, [buka, letakkan])
  useEffect(() => {
    if (!buka) return
    const luar = (e: MouseEvent) => { const t = e.target as Node; if (!pop.current?.contains(t) && !tombol.current?.contains(t)) setBuka(false) }
    document.addEventListener('mousedown', luar); window.addEventListener('resize', letakkan); window.addEventListener('scroll', letakkan, true)
    const vv = window.visualViewport   // papan ketik di HP mengecilkan visualViewport, bukan window
    vv?.addEventListener('resize', letakkan); vv?.addEventListener('scroll', letakkan)
    return () => { document.removeEventListener('mousedown', luar); window.removeEventListener('resize', letakkan); window.removeEventListener('scroll', letakkan, true); vv?.removeEventListener('resize', letakkan); vv?.removeEventListener('scroll', letakkan) }
  }, [buka, letakkan])
  // Fokus ke kotak cari; di layar sentuh ke daftar saja agar papan ketik tidak langsung menutupi pilihan
  const siap = buka && gaya.visibility !== 'hidden'
  useEffect(() => {
    if (!siap) return
    const sentuh = window.matchMedia('(pointer: coarse)').matches
    ;(cari.current && !sentuh ? cari.current : daftar.current)?.focus({ preventScroll: true })
  }, [siap])
  useEffect(() => {
    if (!siap) return
    const d = daftar.current, el = d?.children[aktif] as HTMLElement | undefined
    if (!d || !el) return
    if (el.offsetTop < d.scrollTop) d.scrollTop = el.offsetTop
    else if (el.offsetTop + el.offsetHeight > d.scrollTop + d.clientHeight) d.scrollTop = el.offsetTop + el.offsetHeight - d.clientHeight
  }, [siap, aktif])

  function tekan(e: KeyboardEvent) {
    e.stopPropagation()
    if (e.key === 'ArrowDown') { e.preventDefault(); setAktif(i => Math.min(hasil.length - 1, i + 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setAktif(i => Math.max(0, i - 1)) }
    else if (e.key === 'Home' && e.target !== cari.current) { e.preventDefault(); setAktif(0) }
    else if (e.key === 'End' && e.target !== cari.current) { e.preventDefault(); setAktif(hasil.length - 1) }
    else if (e.key === 'Enter') { e.preventDefault(); if (hasil[aktif]) pilih(hasil[aktif]) }
    else if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); tutup() }
  }

  return <>
    <button {...rest} type="button" ref={tombol} role="combobox" aria-haspopup="listbox" aria-expanded={buka} aria-controls={buka ? `${id}-daftar` : undefined}
      className={`pl-btn ${buka ? 'buka' : ''} ${className}`}
      onClick={e => { onClick?.(e); if (buka) tutup(); else bukaDaftar() }}
      onKeyDown={e => { onKeyDown?.(e); if (!buka && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); bukaDaftar() } }}>
      <span>{tampil ?? terpilih?.label}</span><Icon name="chevron" size={16} />
    </button>
    {buka && createPortal(<div className="pl-pop" ref={pop} style={gaya} onClick={tahan} onMouseDown={tahan} onKeyDown={tekan}>
      {bisaCari && <div className="pl-cari"><Icon name="search" size={16} />
        <input ref={cari} placeholder={cariPlaceholder} aria-label="Cari pilihan" aria-controls={`${id}-daftar`} aria-activedescendant={hasil[aktif] ? `${id}-${aktif}` : undefined} autoComplete="off"
          value={q} onChange={e => { setQ(e.target.value); setAktif(0) }} /></div>}
      <ul id={`${id}-daftar`} ref={daftar} role="listbox" tabIndex={-1} aria-label={rest['aria-label'] || 'Pilihan'} aria-activedescendant={hasil[aktif] ? `${id}-${aktif}` : undefined}>
        {hasil.map((o, i) => { const p = pecah(o.label), dipilih = o.value === nilai
          return <li key={o.value} id={`${id}-${i}`} role="option" aria-selected={dipilih} className={`${i === aktif ? 'on' : ''} ${dipilih ? 'dipilih' : ''}`}
            onClick={() => pilih(o)} onMouseMove={() => i !== aktif && setAktif(i)}>
            <span><b>{p.judul}</b>{p.sub && <small>{p.sub}</small>}</span>{dipilih && <Icon name="check" size={16} />}</li> })}
      </ul>
      {hasil.length === 0 && <p className="pl-kosong" role="status">{kosong}</p>}
    </div>, document.body)}
  </>
}
