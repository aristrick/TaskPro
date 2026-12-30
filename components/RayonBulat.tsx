'use client'
import { useState } from 'react'
import { kodeRayon } from '../lib/jadwal'

const MAKS = 3   // jumlah rayon yang tampil sebelum diringkas jadi +N

// Nomor rayon berbentuk lingkaran bertumpuk di samping nama outlet (daftar Input dan sheet "Outlet dari rayon lain").
// Hanya rayon tambahan; rayon asal (utama) punya lingkaran biru sendiri. Tiap lingkaran sisi kanannya tertutup 25% oleh lingkaran berikutnya.
export default function RayonBulat({ rayons, utama }: { rayons: number[]; utama?: number | null }) {
  const [buka, setBuka] = useState(false)
  const urut = rayons.filter(x => x !== utama).sort((a, b) => a - b)
  const sisa = urut.length - MAKS
  if (!urut.length) return null
  return <span className="rbulat">
    <span className="rbulat-tumpuk">{(buka ? urut : urut.slice(0, MAKS)).map(r =>
      <span key={r} className="rbulat-i" role="img" aria-label={`Juga di rayon ${kodeRayon(r)}`}>{kodeRayon(r).slice(1)}</span>)}</span>
    {sisa > 0 && <button type="button" className="rbulat-lagi" aria-expanded={buka} aria-label={buka ? 'Ringkas daftar rayon' : `Tampilkan ${sisa} rayon lainnya`}
      onClick={e => { e.stopPropagation(); setBuka(b => !b) }}>{buka ? '−' : `+${sisa}`}</button>}
  </span>
}
