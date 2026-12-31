'use client'
import { useEffect, useLayoutEffect, type ReactNode } from 'react'
import Icon from '../Icon'

// Panel samping untuk formulir tambah/ubah. Daftar tetap jadi fokus halaman; formulir muncul hanya saat dibutuhkan.
export default function SidePanel({ judul, onClose, children, kaki }: { judul: string; onClose: () => void; children: ReactNode; kaki?: ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('.dialog') && onClose()
    document.addEventListener('keydown', k); return () => document.removeEventListener('keydown', k)
  }, [onClose])
  // Selama panel terbuka, halaman di belakangnya (daftar) dikunci: hanya isi panel yang bisa di-scroll
  useLayoutEffect(() => {
    const h = document.documentElement, lama = { o: h.style.overflow, p: h.style.paddingRight }
    const lebar = window.innerWidth - h.clientWidth
    h.style.overflow = 'hidden'; if (lebar > 0) h.style.paddingRight = lebar + 'px'
    return () => { h.style.overflow = lama.o; h.style.paddingRight = lama.p }
  }, [])
  return <div className="sidepanel-wrap" onClick={onClose}>
    <aside className="sidepanel" role="dialog" aria-modal="true" aria-label={judul} onClick={e => e.stopPropagation()}>
      <header><h3>{judul}</h3><button type="button" className="ghost iconbtn" aria-label="Tutup panel" onClick={onClose}><Icon name="close" size={18} /></button></header>
      <div className="sidepanel-body">{children}</div>
      {kaki && <footer className="sidepanel-kaki">{kaki}</footer>}
    </aside>
  </div>
}
