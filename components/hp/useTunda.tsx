'use client'
import { useEffect, useRef, useState } from 'react'

export type Tunda = { key: string; id: number; jenis: 'hapus' | 'sisir' | 'rayon'; rayon?: number }

// Aksi tertunda: tampilan langsung berubah, database baru diubah setelah popup "Urungkan" habis (8 detik).
// Urungkan cukup membatalkan, jadi selalu berhasil. Aksi berikutnya atau pindah halaman langsung menjalankannya.
export function useTunda(rows: unknown, onReload: () => void, onToast: (t: string) => void) {
  const [daftar, setDaftar] = useState<(Tunda & { selesai?: boolean })[]>([])
  const [pesan, setPesan] = useState('')
  const antre = useRef<{ key: string; jalan: () => void; timer: ReturnType<typeof setTimeout> } | null>(null)
  const ref = useRef({ onReload, onToast }); ref.current = { onReload, onToast }
  const jalankan = () => { const a = antre.current; if (!a) return; antre.current = null; clearTimeout(a.timer); setPesan(''); a.jalan() }
  const jalankanRef = useRef(jalankan); jalankanRef.current = jalankan
  useEffect(() => () => jalankanRef.current(), [])
  useEffect(() => { setDaftar(d => d.filter(x => !x.selesai)) }, [rows])   // data baru sudah masuk: penyaring sementara tidak diperlukan lagi
  // `commit` mengembalikan pesan gagal, atau null jika berhasil.
  function jadwalkan(t: Tunda, teks: string, commit: () => Promise<string | null>) {
    jalankan()
    setDaftar(d => [...d.filter(x => x.key !== t.key), t]); setPesan(teks)
    const jalan = async () => {
      const gagal = await commit().catch(() => 'Aksi gagal. Periksa sinyal lalu coba lagi.')
      setDaftar(d => gagal ? d.filter(x => x.key !== t.key) : d.map(x => x.key === t.key ? { ...x, selesai: true } : x))
      if (gagal) ref.current.onToast(gagal)
      ref.current.onReload()
    }
    antre.current = { key: t.key, jalan, timer: setTimeout(() => jalankanRef.current(), 8000) }
  }
  function urungkan() {
    const a = antre.current; if (!a) return
    antre.current = null; clearTimeout(a.timer); setPesan('')
    setDaftar(d => d.filter(x => x.key !== a.key))
  }
  const node = pesan ? <div className="undo-toast" role="status"><span>{pesan}</span>
    <button type="button" className="undo-btn" onClick={urungkan}>Urungkan</button>
    <button type="button" className="undo-x" aria-label="Tutup pesan" onClick={jalankan}>×</button></div> : null
  return { daftar, jadwalkan, node }
}
