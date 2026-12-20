'use client'
import { useCallback, useEffect, useState } from 'react'

export type Posisi = { lat: number; lng: number }

// Lokasi perangkat saat ini untuk menghitung jarak ke outlet. Diambil saat izin lokasi sudah pernah diberikan; selain itu menunggu tombol ditekan.
export function useLokasi() {
  const [pos, setPos] = useState<Posisi | null>(null)
  const [pesan, setPesan] = useState('')
  const [muat, setMuat] = useState(false)
  const ambil = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return setPesan('Peramban ini tidak mendukung lokasi.')
    setMuat(true); setPesan('')
    navigator.geolocation.getCurrentPosition(
      p => { setPos({ lat: p.coords.latitude, lng: p.coords.longitude }); setMuat(false) },
      e => { setMuat(false); setPesan(e.code === 1 ? 'Izin lokasi ditolak. Izinkan lokasi di pengaturan peramban.' : 'Lokasi tidak bisa diambil. Coba lagi.') },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 })
  }, [])
  useEffect(() => {
    try { navigator.permissions?.query({ name: 'geolocation' as PermissionName }).then(r => { if (r.state === 'granted') ambil() }).catch(() => { /* abaikan */ }) } catch { /* abaikan */ }
  }, [ambil])
  return { pos, pesan, muat, ambil }
}
export type Lokasi = ReturnType<typeof useLokasi>
