'use client'
import { useEffect, useRef, useState, type ReactNode, type PointerEvent as PE } from 'react'
import Icon from '../Icon'
import { kodeRayon } from '../../lib/jadwal'

const LEBAR = 84   // lebar satu tombol aksi

// Baris yang bisa digeser ke kiri: di belakangnya muncul tombol "Lepas" untuk tiap rayon tambahan.
// `contoh`: baris mengintip sekali saat tampil, sebagai petunjuk bahwa baris bisa digeser.
export default function GeserLepas({ rayons, nama, onLepas, contoh, children }: { rayons: number[]; nama: string; onLepas: (r: number) => void; contoh?: boolean; children: ReactNode }) {
  const maks = rayons.length * LEBAR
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
    setX(Math.max(-maks, Math.min(0, a.dari + dx)))
  }
  const selesai = () => {
    const a = awal.current
    awal.current = null; setTarik(false)
    if (a?.mendatar) setX(v => (v < a.dari ? v < -32 : v < -maks + 32) ? -maks : 0)
  }
  return <div ref={kotak} className={`sw-lepas ${tarik ? 'tarik' : ''} ${contoh ? 'contoh' : ''}`}>
    <div className="sw-lepas-aksi" onFocus={() => setX(-maks)}>{rayons.map(r =>
      <button key={r} type="button" aria-label={`Lepas ${nama} dari ${kodeRayon(r)}`} onClick={() => { setX(0); onLepas(r) }}><Icon name="minus" size={18} /><span>Lepas {kodeRayon(r)}</span></button>)}</div>
    <div className="sw-lepas-isi" style={{ transform: x ? `translateX(${x}px)` : undefined }} onPointerDown={mulai} onPointerMove={gerak} onPointerUp={selesai} onPointerCancel={selesai} onDragStart={e => e.preventDefault()}
      onClickCapture={e => { if (baruGeser.current || x) { e.preventDefault(); e.stopPropagation(); if (!baruGeser.current) setX(0); baruGeser.current = false } }}>{children}</div>
  </div>
}
