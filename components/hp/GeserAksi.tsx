'use client'
import { useEffect, useRef, useState, type ReactNode, type PointerEvent as PE } from 'react'
import Icon from '../Icon'

const LEBAR = 72   // lebar satu tombol aksi
export type AksiGeser = { label: string; icon: 'edit' | 'trash' | 'minus'; warna: 'biru' | 'jingga' | 'merah'; jalan: () => void }

// Baris yang bisa digeser ke kiri: di belakangnya muncul tombol aksi (Edit, Lepas, Hapus).
// `contoh`: baris mengintip sekali saat tampil, sebagai petunjuk bahwa baris bisa digeser.
export default function GeserAksi({ aksi, nama, contoh, children }: { aksi: AksiGeser[]; nama: string; contoh?: boolean; children: ReactNode }) {
  const maks = aksi.length * LEBAR
  const [x, setX] = useState(0)
  const [tarik, setTarik] = useState(false)
  const awal = useRef<{ x: number; y: number; dari: number; mendatar: boolean } | null>(null)
  const baruGeser = useRef(false), kotak = useRef<HTMLDivElement>(null)
  useEffect(() => {   // ketuk di luar baris menutupnya kembali
    if (!x || tarik) return
    const tutup = (e: Event) => { if (!kotak.current?.contains(e.target as Node)) setX(0) }
    document.addEventListener('pointerdown', tutup); return () => document.removeEventListener('pointerdown', tutup)
  }, [x, tarik])
  const mulai = (e: PE) => { baruGeser.current = false; awal.current = { x: e.clientX, y: e.clientY, dari: x, mendatar: false } }
  const gerak = (e: PE) => {
    const a = awal.current
    if (!a) return
    const dx = e.clientX - a.x, dy = e.clientY - a.y
    if (!a.mendatar) {
      if (Math.abs(dy) > 8 && Math.abs(dy) > Math.abs(dx)) { awal.current = null; return }   // gulir biasa
      if (Math.abs(dx) < 8) return
      a.mendatar = true; setTarik(true); e.currentTarget.setPointerCapture(e.pointerId)
    }
    baruGeser.current = true
    const g = a.dari + dx   // lewat batas: tertahan elastis, hanya sebagian gerakan jari yang diteruskan
    setX(g > 0 ? g * 0.2 : g < -maks ? -maks + (g + maks) * 0.25 : g)
  }
  const selesai = () => {
    const a = awal.current
    awal.current = null; setTarik(false)
    if (a?.mendatar) setX(v => (v < a.dari ? v < -32 : v < -maks + 32) ? -maks : 0)
  }
  return <div ref={kotak} className={`sw-lepas ${x ? 'buka' : ''} ${tarik ? 'tarik' : ''} ${contoh ? 'contoh' : ''}`}>
    <div className="sw-lepas-aksi" onFocus={() => setX(-maks)}>{aksi.map(a =>
      <button key={a.label} type="button" className={a.warna} aria-label={`${a.label} ${nama}`} onClick={() => { setX(0); a.jalan() }}><Icon name={a.icon} size={18} /><span>{a.label}</span></button>)}</div>
    <div className="sw-lepas-isi" style={{ transform: x ? `translateX(${x}px)` : undefined }} onPointerDown={mulai} onPointerMove={gerak} onPointerUp={selesai} onPointerCancel={selesai} onDragStart={e => e.preventDefault()}
      onClickCapture={e => { if (baruGeser.current || x) { e.preventDefault(); e.stopPropagation(); if (!baruGeser.current) setX(0); baruGeser.current = false } }}>{children}</div>
  </div>
}
