import { kodeRayon, ronaRayon } from '../../lib/jadwal'

// Penanda rayon berwarna (mis. R03). Tiap rayon punya warna tetap, jadi outlet ganda mudah dikenali sekilas.
// Warna tidak pernah berdiri sendiri: kode rayon selalu tertulis. `aktif` = rayon yang sedang dibuka (diisi penuh).
export default function RayonTag({ r, aktif, title }: { r: number; aktif?: boolean; title?: string }) {
  return <span className={`rtag ${aktif ? 'aktif' : ''}`} style={{ ['--rh' as string]: ronaRayon(r) }} title={title}>{kodeRayon(r)}</span>
}
