'use client'
import { useEffect, useRef, useState } from 'react'
import Icon from '../Icon'
import { buzz } from '../../lib/hp'

const BATAS = 72, MAKS = 130   // px: jarak untuk memicu, dan tarikan terjauh
const KELILING = 2 * Math.PI * 17
type Fase = 'diam' | 'tarik' | 'muat' | 'selesai'

// Tarik-untuk-muat-ulang: panel biru menyatu dengan header dan mendorong halaman ke bawah. Cincin terisi mengikuti jari,
// membal saat cukup jauh, berputar saat memuat, lalu berubah jadi centang. onRefresh mengembalikan false jika gagal.
export default function PullRefresh({ onRefresh, aktif = true }: { onRefresh: () => unknown; aktif?: boolean }) {
  const [tinggi, setTinggi] = useState(0)
  const [fase, setFase] = useState<Fase>('diam')
  const ref = useRef(onRefresh); ref.current = onRefresh
  const sibuk = useRef(false)
  useEffect(() => {
    if (!aktif) return
    // Matikan pantulan bawaan browser agar tidak muncul celah kosong di atas header
    const akar = document.documentElement, lama = akar.style.overscrollBehaviorY
    akar.style.overscrollBehaviorY = 'none'
    let awal: { x: number; y: number } | null = null, jarak = 0
    const mulai = (e: TouchEvent) => { jarak = 0; awal = !sibuk.current && e.touches.length === 1 && window.scrollY <= 0 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null }
    const gerak = (e: TouchEvent) => {
      if (!awal) return
      const dx = e.touches[0].clientX - awal.x, dy = e.touches[0].clientY - awal.y
      if (!jarak && (dy <= 0 || Math.abs(dx) > dy)) { if (Math.abs(dx) > 8 || dy < -8) awal = null; return }   // geser samping atau gulir biasa
      if (e.cancelable) e.preventDefault()
      const baru = Math.max(0, Math.min(MAKS, dy * 0.55))
      if (jarak < BATAS && baru >= BATAS) buzz(15)
      jarak = baru; setTinggi(baru); setFase('tarik')
    }
    const akhir = async () => {
      if (!awal) return
      awal = null
      const cukup = jarak >= BATAS; jarak = 0
      if (!cukup) { setTinggi(0); setFase('diam'); return }
      sibuk.current = true; setTinggi(BATAS); setFase('muat')
      const mulaiMuat = Date.now()
      let hasil: unknown
      try { hasil = await Promise.race([ref.current(), new Promise(r => setTimeout(() => r(false), 10000))]) } catch { hasil = false }
      await new Promise(r => setTimeout(r, Math.max(0, 600 - (Date.now() - mulaiMuat))))   // cukup lama agar animasinya terbaca
      if (hasil !== false) { setFase('selesai'); buzz(20); await new Promise(r => setTimeout(r, 750)) }
      setTinggi(0); setFase('diam'); sibuk.current = false
    }
    window.addEventListener('touchstart', mulai, { passive: true }); window.addEventListener('touchmove', gerak, { passive: false })
    window.addEventListener('touchend', akhir); window.addEventListener('touchcancel', akhir)
    return () => {
      akar.style.overscrollBehaviorY = lama
      window.removeEventListener('touchstart', mulai); window.removeEventListener('touchmove', gerak); window.removeEventListener('touchend', akhir); window.removeEventListener('touchcancel', akhir)
    }
  }, [aktif])
  const isi = Math.min(1, tinggi / BATAS), siap = isi >= 1
  const teks = fase === 'muat' ? 'Memuat lokasi dan data…' : fase === 'selesai' ? 'Data diperbarui' : siap ? 'Lepas untuk muat ulang' : 'Tarik untuk muat ulang'
  return <div className={`muatulang f-${fase} ${siap ? 'siap' : ''}`} style={{ ['--t' as string]: `${tinggi}px` }} role="status" aria-live="polite">
    {fase !== 'diam' && <div className="muatulang-isi" style={{ opacity: Math.min(1, isi * 1.4) }}>
      <span className="muatulang-bulat" style={{ scale: String(0.6 + 0.4 * isi) }}>
        <svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="17" style={{ strokeDasharray: KELILING, strokeDashoffset: fase === 'muat' ? KELILING * 0.7 : KELILING * (1 - isi) }} /></svg>
        <i style={{ rotate: fase === 'tarik' ? `${isi * 300}deg` : '0deg' }}><Icon name={fase === 'selesai' ? 'check' : 'refresh'} size={18} /></i>
      </span>
      <b>{teks}</b>
    </div>}
  </div>
}
