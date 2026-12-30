'use client'
import { useState } from 'react'
import RayonTag from './schedule/RayonTag'

const MAKS = 3   // jumlah rayon yang tampil sebelum diringkas jadi +N

// Label rayon di kartu outlet HP. Urutan: rayon yang sedang dibuka, rayon utama outlet, lalu sisanya.
// Tombol +N membuka semua rayon; klik tidak boleh ikut membuka outlet di belakangnya.
export default function RayonRingkas({ rayons, utama, aktif }: { rayons: number[]; utama?: number | null; aktif?: (r: number) => boolean }) {
  const [buka, setBuka] = useState(false)
  const bobot = (r: number) => (aktif?.(r) ? 0 : r === utama ? 1 : 2)
  const urut = [...rayons].sort((a, b) => bobot(a) - bobot(b) || a - b)
  const sisa = urut.length - MAKS
  return <>
    {(buka ? urut : urut.slice(0, MAKS)).map(r => <RayonTag key={r} r={r} aktif={aktif?.(r)} />)}
    {sisa > 0 && <button type="button" className="rtag-lagi" aria-expanded={buka} aria-label={buka ? 'Ringkas daftar rayon' : `Tampilkan ${sisa} rayon lainnya`}
      onClick={e => { e.stopPropagation(); setBuka(b => !b) }}>{buka ? 'Tutup' : `+${sisa}`}</button>}
  </>
}
