'use client'
// Kepala bergelombang; bentuk dan posisi bola diingat antar halaman sehingga terlihat mengalir.
import { useEffect, useId, useRef, useState } from 'react'

type Arah = 'samping' | 'bawah' | 'tepi'
const BENTUK: Record<Arah, number[][]> = {
  samping: [[62, 68, 70, 68, 64, 54, 46], [74, 66, 60, 63, 70, 74, 66], [56, 58, 66, 74, 76, 70, 58], [70, 76, 74, 66, 58, 56, 60]],
  tepi: [[96, 86, 86, 92, 100, 96, 88], [88, 92, 100, 96, 88, 86, 94], [94, 100, 92, 86, 90, 98, 96], [90, 86, 92, 100, 96, 88, 90]],   // tipis di bawah: tombol tidak tertabrak
  bawah: [[96, 74, 66, 82, 100, 94, 74], [70, 80, 100, 94, 76, 70, 88], [90, 100, 84, 72, 80, 96, 92], [76, 68, 82, 100, 96, 80, 82]],
}
const BOLA: Record<Arah, number[][]> = {
  samping: [[66, 88, 96, 8], [58, 6, 88, 92], [72, 70, 99, 30], [54, 94, 82, 4]],
  tepi: [[50, 28, 40, 68], [44, 66, 52, 28], [52, 32, 42, 68], [46, 64, 50, 28]],   // di antara judul dan tombol
  bawah: [[88, 66, 8, 74], [76, 14, 8, 72], [94, 40, 28, 76], [62, 82, 97, 8]],
}
const ingat: Partial<Record<Arah, { t: number[]; i: number }>> = {}
const jalur = (t: number[], a: Arah) => a === 'samping'
  ? `M0,0 L${t[0]},0 C${t[1]},17 ${t[2]},34 ${t[3]},50 C${t[4]},67 ${t[5]},84 ${t[6]},100 L0,100 Z`
  : `M0,0 L100,0 L100,${t[0]} C83,${t[1]} 67,${t[2]} 50,${t[3]} C33,${t[4]} 17,${t[5]} 0,${t[6]} Z`

export default function Ombak({ kunci, arah = 'bawah' }: { kunci: string; arah?: Arah }) {
  const daftar = BENTUK[arah]
  const i = [...kunci].reduce((a, c) => a + c.charCodeAt(0), 0) % daftar.length
  const ref = useRef<SVGPathElement>(null)
  const klip = useRef<SVGPathElement>(null)
  const idKlip = `ombak-${useId().replace(/[^a-zA-Z0-9]/g, '')}`
  const [awal] = useState(() => ingat[arah])
  const [b, setB] = useState(awal?.i ?? i)
  useEffect(() => {
    const el = ref.current; if (!el) return
    const dari = ingat[arah]?.t ?? daftar[i].map(v => v * .7), ke = daftar[i]
    const tenang = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let raf = 0, t0 = 0
    const bola = requestAnimationFrame(() => setB(i))
    const langkah = (now: number) => {
      t0 ||= now
      const x = tenang ? 1 : Math.min(1, (now - t0) / 750), e = 1 - Math.pow(1 - x, 3)
      const t = dari.map((v, j) => v + (ke[j] - v) * e + Math.sin(x * Math.PI) * (j % 2 ? 7 : -7))
      el.setAttribute('d', jalur(t, arah)); klip.current?.setAttribute('d', jalur(t, arah)); ingat[arah] = { t, i }
      if (x < 1) raf = requestAnimationFrame(langkah)
    }
    raf = requestAnimationFrame(langkah)
    return () => { cancelAnimationFrame(raf); cancelAnimationFrame(bola) }
  }, [kunci, arah])   // eslint-disable-line react-hooks/exhaustive-deps
  const [x1, y1, x2, y2] = BOLA[arah][b]
  return (
    <span className={`ombak ${arah}`} aria-hidden="true">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none"><path ref={ref} d={jalur(awal?.t ?? daftar[i].map(v => v * .7), arah)} /></svg>
      {/* Di HP (arah bawah) bola dipotong mengikuti garis ombak, bukan tepi kotak yang lurus */}
      {arah === 'bawah' && <svg className="ombak-klip"><clipPath id={idKlip} clipPathUnits="objectBoundingBox"><path ref={klip} transform="scale(0.01)" d={jalur(awal?.t ?? daftar[i].map(v => v * .7), arah)} /></clipPath></svg>}
      <span className="ombak-bola" style={arah === 'bawah' ? { clipPath: `url(#${idKlip})` } : undefined}>
        <i className="ob satu" style={{ left: `${x1}%`, top: `${y1}%` }} /><i className="ob dua" style={{ left: `${x2}%`, top: `${y2}%` }} />
      </span>
    </span>)
}
