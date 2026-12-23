'use client'
// Gelombang login untuk momen besar (masuk, keluar, check-in, check-out) dan riak tiap ketukan. Hidup di Providers agar bertahan antar halaman.
import { useEffect, useRef } from 'react'
import { antara, Bola, gambar, SAPU_BUKA, SAPU_TUTUP } from '../login/Panggung'
import { LogoMark } from '../Logo'

const LAMA = 430
let jalankan: ((tutup: boolean) => Promise<void>) | null = null
export const tutupSapuan = () => jalankan?.(true) ?? Promise.resolve()
export const bukaSapuan = () => { jalankan?.(false) }
export function bukaSaatSiap(tujuan: string) {
  const mulai = Date.now()
  const cek = () => {
    if (Date.now() - mulai > 4000 || (document.querySelector(tujuan) && !document.querySelector('.pageload'))) bukaSapuan()
    else setTimeout(cek, 60)
  }
  setTimeout(cek, 60)
}

export default function Sapuan() {
  const layar = useRef<HTMLDivElement>(null), garis = useRef<SVGPathElement>(null)
  useEffect(() => {
    const tenang = window.matchMedia('(prefers-reduced-motion: reduce)')
    let tertutup = false, raf = 0, aman = 0, cadangan = 0
    jalankan = tutup => new Promise<void>(selesai => {
      const el = layar.current, p = garis.current
      if (!el || !p || tenang.matches || document.hidden || (!tutup && !tertutup)) { selesai(); return }
      cancelAnimationFrame(raf); clearTimeout(aman); clearTimeout(cadangan)
      tertutup = tutup
      const hp = window.innerWidth <= 860, bingkai = tutup ? SAPU_TUTUP : SAPU_BUKA
      el.querySelector('svg')!.setAttribute('viewBox', hp ? '0 0 620 1000' : '0 0 1000 620')
      p.setAttribute('d', gambar(bingkai[0], !tutup, hp, false))
      el.style.display = 'block'; el.classList.remove('penuh')
      let t0 = 0, beres = false
      const akhir = () => {
        if (beres) return; beres = true
        if (tutup) { el.classList.add('penuh'); aman = window.setTimeout(() => jalankan?.(false), 5000) }
        else el.style.display = 'none'
        selesai()
      }
      const langkah = (now: number) => {
        t0 ||= now
        const x = Math.min(1, (now - t0) / LAMA), e = x < .5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2
        p.setAttribute('d', gambar(antara(bingkai, e), !tutup, hp, false))
        if (x < 1) raf = requestAnimationFrame(langkah); else akhir()
      }
      raf = requestAnimationFrame(langkah)
      cadangan = window.setTimeout(akhir, LAMA + 300)
    })
    const riak = (e: PointerEvent) => {
      const t = (e.target as Element).closest?.('button:not(:disabled),a[href],.item,summary')
      if (!t || t.closest('.lg-kartu') || tenang.matches) return
      const r = document.createElement('span'); r.className = 'riak'; r.setAttribute('aria-hidden', 'true')
      r.style.left = `${e.clientX}px`; r.style.top = `${e.clientY}px`
      document.body.appendChild(r); setTimeout(() => r.remove(), 600)
    }
    document.addEventListener('pointerdown', riak)
    return () => { jalankan = null; document.removeEventListener('pointerdown', riak) }
  }, [])
  return (
    <div ref={layar} className="sapuan" style={{ display: 'none' }} aria-hidden="true">
      <svg viewBox="0 0 1000 620" preserveAspectRatio="none"><path ref={garis} /></svg>
      <div className="sapuan-isi"><Bola kelas="satu" /><Bola kelas="dua" /><LogoMark animated label="" /><span className="sapuan-titik"><i /><i /><i /></span></div>
    </div>)
}
