'use client'
// Gelombang biru dan bola di halaman login. Satu geometri dipakai dua arah:
// layar lebar memakai sumbu u = mendatar, HP memakai u = tegak (biru di atas, pindah ke bawah).
import { useEffect, useRef } from 'react'

export type Sisi = 'masuk' | 'akses'
type Tepi = number[]   // 10 titik bezier [u,v, u,v, ...]
const V = [0, 60, 110, 170, 340, 480, 535, 575, 575, 620]
const tepi = (u: number[]): Tepi => u.flatMap((x, i) => [x, V[i]])
const cermin = (t: Tepi) => t.map((n, i) => i % 2 ? n : 1000 - n)

const MASUK = tepi([491, 515, 525, 525, 525, 440, 290, 190, 80, -10])
const AKSES = cermin(MASUK)
// Bingkai antara, diambil dari video
const A1 = tepi([495, 485, 470, 450, 420, 450, 500, 520, 540, 570])
const A2 = tepi([690, 660, 610, 600, 610, 720, 820, 880, 940, 1010])
const PENUH_KANAN = tepi([1250, 1250, 1250, 1250, 1250, 1250, 1250, 1250, 1250, 1250])
const PENUH_KIRI = tepi([-250, -250, -250, -250, -250, -250, -250, -250, -250, -250])
const B1 = tepi([-220, -200, -180, -140, -60, 40, 130, 190, 220, 250])
const B2 = tepi([330, 230, 160, 160, 190, 360, 500, 570, 630, 690])
const C1 = tepi([700, 740, 790, 840, 950, 1060, 1130, 1170, 1200, 1230])
const C2 = tepi([430, 450, 470, 480, 500, 510, 480, 470, 460, 440])

export const SAPU_TUTUP = [PENUH_KIRI, A1, A2, PENUH_KANAN], SAPU_BUKA = [PENUH_KIRI, B1, B2, PENUH_KANAN]

// phase 0: blok biru menempel di sisi asal (tepi = sisi kanan bentuk); phase 1: menempel di sisi tujuan
type Fase = { bingkai: Tepi[]; kanan: boolean }
const RUTE: Record<Sisi, Fase[]> = {
  akses: [{ bingkai: [MASUK, A1, A2, PENUH_KANAN], kanan: false }, { bingkai: [PENUH_KIRI, B1, B2, AKSES], kanan: true }],
  masuk: [{ bingkai: [AKSES, B2, B1, PENUH_KIRI], kanan: true }, { bingkai: [PENUH_KANAN, C1, C2, MASUK], kanan: false }],
}
export const LAMA_SAPU = 950

export function gambar(t: Tepi, kanan: boolean, hp: boolean, pendek = hp) {
  // Di HP area biru dipendekkan supaya formulir muat; hanya berlaku untuk titik di dalam layar.
  const p = (i: number) => {
    let u = t[i]; const v = t[i + 1]
    if (pendek && u >= -10 && u <= 1010) u = kanan ? 1000 - (1000 - u) * .6 : u * .66
    return hp ? `${v.toFixed(1)},${u.toFixed(1)}` : `${u.toFixed(1)},${v.toFixed(1)}`
  }
  const s = kanan ? 1300 : -300
  const ujung = hp ? [`700,${s}`, `-60,${s}`] : [`${s},700`, `${s},-60`]
  return `M${p(0)} C${p(2)} ${p(4)} ${p(6)} C${p(8)} ${p(10)} ${p(12)} C${p(14)} ${p(16)} ${p(18)} L${ujung[0]} L${ujung[1]} Z`
}

// Kurva Catmull-Rom melewati semua bingkai agar gerakannya mengalir tanpa patah.
export function antara(k: Tepi[], x: number): Tepi {
  const n = k.length - 1, i = Math.min(n - 1, Math.floor(x * n)), f = x * n - i
  const p0 = k[Math.max(0, i - 1)], p1 = k[i], p2 = k[i + 1], p3 = k[Math.min(n, i + 2)]
  return p1.map((_, j) => .5 * (2 * p1[j] + (p2[j] - p0[j]) * f + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * f * f + (3 * p1[j] - p0[j] - 3 * p2[j] + p3[j]) * f * f * f))
}

export function Gelombang({ sisi, hp }: { sisi: Sisi; hp: boolean }) {
  const ref = useRef<SVGPathElement>(null)
  const lama = useRef<Sisi | null>(null)
  useEffect(() => {
    const el = ref.current; if (!el) return
    const diam = sisi === 'masuk' ? MASUK : AKSES
    const awal = lama.current === null, ganti = !awal && lama.current !== sisi
    lama.current = sisi
    const tenang = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (tenang || (!awal && !ganti)) { el.setAttribute('d', gambar(diam, sisi === 'akses', hp)); return }
    let raf = 0, t0 = 0
    const dur = awal ? 900 : LAMA_SAPU
    const langkah = (now: number) => {
      t0 ||= now
      const x = Math.min(1, (now - t0) / dur)
      if (awal) {   // pembukaan: busur mengembang ke bentuk akhirnya
        const e = 1 - Math.pow(1 - x, 3)
        const mula = tepi([330, 360, 380, 380, 350, 270, 190, 130, 60, -10])
        el.setAttribute('d', gambar(diam.map((n, i) => mula[i] + (n - mula[i]) * e), false, hp))
      } else {
        const e = x < .5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2
        const [a, b] = RUTE[sisi], fase = e < .5 ? a : b
        el.setAttribute('d', gambar(antara(fase.bingkai, e < .5 ? e * 2 : (e - .5) * 2), fase.kanan, hp))
      }
      if (x < 1) raf = requestAnimationFrame(langkah)
    }
    raf = requestAnimationFrame(langkah)
    return () => cancelAnimationFrame(raf)
  }, [sisi, hp])
  return (
    <svg className="lg-gelombang" viewBox={hp ? '0 0 620 1000' : '0 0 1000 620'} preserveAspectRatio="none" aria-hidden="true">
      <defs><linearGradient id="lg-biru" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" style={{ stopColor: 'var(--lg-a)' }} /><stop offset="1" style={{ stopColor: 'var(--lg-b)' }} />
      </linearGradient></defs>
      <path ref={ref} fill="url(#lg-biru)" />
    </svg>)
}

export function Bola({ kelas }: { kelas: string }) {
  return (
    <div className={`lg-bola ${kelas}`} aria-hidden="true">
      <i><svg viewBox="0 0 100 100"><path d="M50 2C27 28 27 72 50 98M50 2C73 28 73 72 50 98M2 49Q50 36 98 49" /></svg></i>
    </div>)
}
