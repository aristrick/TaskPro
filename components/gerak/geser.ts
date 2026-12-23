'use client'
// Penanda menu aktif yang meluncur. Memakai offset* supaya tidak terpengaruh transform/animasi.
import { useLayoutEffect, useRef } from 'react'
type Kotak = { x: number; y: number; w: number; h: number }
const ingat: Record<string, Kotak> = {}
export function useGeser<T extends HTMLElement>(nama: string, path: string, siap: boolean) {
  const ref = useRef<T>(null)
  useLayoutEffect(() => {
    const wadah = ref.current; if (!wadah || !siap) return
    const tanda = wadah.querySelector<HTMLElement>(':scope > .geser'); if (!tanda) return
    const pasang = (k: Kotak) => { tanda.style.width = `${k.w}px`; tanda.style.height = `${k.h}px`; tanda.style.translate = `${k.x}px ${k.y}px`; tanda.style.opacity = '1' }
    const ukur = () => {
      const a = wadah.querySelector<HTMLElement>('.active,.on')
      if (!a || !a.offsetWidth) { tanda.style.opacity = '0'; return }
      const k = { x: a.offsetLeft, y: a.offsetTop, w: a.offsetWidth, h: a.offsetHeight }
      ingat[nama] = k; pasang(k)
    }
    if (ingat[nama]) { tanda.style.transition = 'none'; pasang(ingat[nama]); void tanda.offsetWidth; tanda.style.transition = '' }
    // menu aktif yang berada di luar area gulir sidebar digulirkan agar terlihat utuh
    const raf = requestAnimationFrame(() => { if (nama === 'samping') wadah.querySelector<HTMLElement>('.active')?.scrollIntoView({ block: 'nearest' }); ukur() })
    const ro = new ResizeObserver(ukur); ro.observe(wadah)
    wadah.querySelectorAll('a,button').forEach(x => ro.observe(x))   // tab aktif melebar pelan-pelan
    wadah.addEventListener('transitionend', ukur)
    return () => { cancelAnimationFrame(raf); ro.disconnect(); wadah.removeEventListener('transitionend', ukur) }
  }, [nama, path, siap])
  return ref
}
