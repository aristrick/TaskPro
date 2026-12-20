'use client'
import { useCallback, useEffect, useState } from 'react'
import { tahanMin } from './hp'

export type Posisi = { lat: number; lng: number }

// Lokasi perangkat saat ini untuk menghitung jarak ke outlet. Diambil saat izin lokasi sudah pernah diberikan; selain itu menunggu tombol ditekan.
export function useLokasi() {
  const [pos, setPos] = useState<Posisi | null>(null)
  const [pesan, setPesan] = useState('')
  const [muat, setMuat] = useState(false)
  const ambil = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return setPesan('Peramban ini tidak mendukung lokasi.')
    setMuat(true); setPesan('')
    const mulai = Date.now()
    navigator.geolocation.getCurrentPosition(
      async p => { await tahanMin(mulai); setPos({ lat: p.coords.latitude, lng: p.coords.longitude }); setMuat(false) },
      async e => { await tahanMin(mulai); setMuat(false); setPesan(e.code === 1 ? 'Izin lokasi ditolak. Izinkan lokasi di pengaturan peramban.' : 'Lokasi tidak bisa diambil. Coba lagi.') },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 })
  }, [])
  useEffect(() => {
    try { navigator.permissions?.query({ name: 'geolocation' as PermissionName }).then(r => { if (r.state === 'granted') ambil() }).catch(() => { /* abaikan */ }) } catch { /* abaikan */ }
  }, [ambil])
  return { pos, pesan, muat, ambil }
}
export type Lokasi = ReturnType<typeof useLokasi>
