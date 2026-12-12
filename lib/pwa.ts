'use client'
// Pemasangan aplikasi ke layar utama HP (PWA).
// Chrome/Edge/Samsung Internet (Android) mengirim event "beforeinstallprompt" SEKALI saja saat halaman dibuka, sering sebelum tab Profile tampil.
// Karena itu event ditangkap di sini (di luar komponen) lewat pwaInit() yang dipanggil dari SwRegister, lalu dibaca oleh hook usePasangApp().
import { useSyncExternalStore } from 'react'

type PromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }
export type CaraPasang = 'prompt' | 'ios' | 'manual' | 'terpasang'

let evt: PromptEvent | null = null
let terpasang = false
let siap = false
const sub = new Set<() => void>()
const kabari = () => sub.forEach(f => f())

// Dibuka dari ikon layar utama (bukan tab browser)?
export const modeStandalone = () => typeof window !== 'undefined' &&
  (window.matchMedia?.('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true)

export const isIOS = () => typeof navigator !== 'undefined' &&
  (/iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1))

export function pwaInit() {
  if (siap || typeof window === 'undefined') return
  siap = true
  terpasang = modeStandalone()
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); evt = e as PromptEvent; kabari() })
  window.addEventListener('appinstalled', () => { terpasang = true; evt = null; kabari() })
  window.matchMedia?.('(display-mode: standalone)').addEventListener?.('change', () => { terpasang = modeStandalone(); kabari() })
}

// Jalankan dialog pemasangan bawaan browser. true = pengguna setuju.
export async function pasangSekarang(): Promise<boolean> {
  if (!evt) return false
  const e = evt; evt = null; kabari()   // event hanya bisa dipakai sekali
  try { await e.prompt(); const { outcome } = await e.userChoice; return outcome === 'accepted' } catch { return false }
}

const snapshot = (): CaraPasang => terpasang ? 'terpasang' : evt ? 'prompt' : isIOS() ? 'ios' : 'manual'
const subscribe = (f: () => void) => { sub.add(f); return () => { sub.delete(f) } }
export const usePasangApp = (): CaraPasang => useSyncExternalStore(subscribe, snapshot, () => 'manual' as CaraPasang)
