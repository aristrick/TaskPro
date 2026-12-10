'use client'
import { createContext, useContext, useEffect, useId, useState } from 'react'
import { EVENT_TEMA, bacaLokal, infoTema, muatTemaServer, simpanLokal, temaValid, terapkanDom, type TemaId } from '../lib/tema'

// Tema aktif untuk seluruh aplikasi. Warna berubah lewat data-tema di <html> (diset lebih awal oleh skrip di layout agar tidak berkedip);
// komponen ini menyegarkan tema dari server (saat dibuka, saat kembali ke layar, tiap 5 menit) dan menggambar lapisan hiasan di atas halaman.
const Ctx = createContext<TemaId>('default')
export const useTema = () => useContext(Ctx)

export default function TemaProvider({ children }: { children: React.ReactNode }) {
  const [id, setId] = useState<TemaId>('default')
  useEffect(() => {
    const lokal = bacaLokal(); if (lokal) setId(lokal)
    let off = false
    const segar = async () => { const t = await muatTemaServer().catch(() => null); if (!off && t) { setId(t); simpanLokal(t) } }
    segar()
    const lihat = () => { if (document.visibilityState === 'visible') segar() }
    const ganti = (e: Event) => setId(temaValid((e as CustomEvent).detail))
    document.addEventListener('visibilitychange', lihat); window.addEventListener(EVENT_TEMA, ganti)
    const t = setInterval(segar, 5 * 60_000)
    return () => { off = true; clearInterval(t); document.removeEventListener('visibilitychange', lihat); window.removeEventListener(EVENT_TEMA, ganti) }
  }, [])
  useEffect(() => { terapkanDom(id) }, [id])
  return <Ctx.Provider value={id}>{children}{id !== 'default' && <LapisanTema id={id} />}</Ctx.Provider>
}

// ===== Pola latar (garis tipis, sangat samar agar teks tetap terbaca) =====
export function Pola({ id }: { id: TemaId }) {
  const uid = useId().replace(/:/g, '')
  const pola = (w: number, isi: React.ReactNode) => (
    <svg className="tl-pola" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><defs>
      <pattern id={`p${uid}`} width={w} height={w} patternUnits="userSpaceOnUse"><g stroke="currentColor" strokeWidth="1.1" fill="none">{isi}</g></pattern></defs>
      <rect width="100%" height="100%" fill={`url(#p${uid})`} /></svg>)
  switch (id) {
    case 'batik': return pola(80, <>
      <ellipse cx="40" cy="20" rx="10" ry="18" /><ellipse cx="40" cy="60" rx="10" ry="18" /><ellipse cx="20" cy="40" rx="18" ry="10" /><ellipse cx="60" cy="40" rx="18" ry="10" />
      <circle cx="40" cy="40" r="4" /><circle cx="0" cy="0" r="3" /><circle cx="80" cy="0" r="3" /><circle cx="0" cy="80" r="3" /><circle cx="80" cy="80" r="3" /></>)
    case 'islami': return pola(90, <>
      <rect x="22" y="22" width="46" height="46" /><rect x="22" y="22" width="46" height="46" transform="rotate(45 45 45)" /><circle cx="45" cy="45" r="14" /><circle cx="45" cy="45" r="4" /></>)
    case 'imlek': return pola(84, <>
      <circle cx="42" cy="42" r="36" /><circle cx="42" cy="42" r="24" /><rect x="26" y="26" width="32" height="32" /><path d="M42 6V78M6 42H78" /></>)
    case 'nyepi': return pola(64, <>
      <path d="M32 6 58 32 32 58 6 32Z" /><circle cx="32" cy="32" r="7" /><path d="M32 0V6M32 58V64M0 32H6M58 32H64" /></>)
    case 'pahlawan': return (
      <svg className="tl-pola tl-sinar" viewBox="0 0 800 800" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><g transform="translate(400,400)" fill="currentColor">
        {Array.from({ length: 16 }, (_, i) => <polygon key={i} points="0,0 -18,-600 18,-600" transform={`rotate(${i * 22.5})`} />)}</g></svg>)
    default: return null
  }
}

// ===== Partikel jatuh (hanya transform, dihentikan bila perangkat meminta gerak dikurangi) =====
function Partikel({ id }: { id: TemaId }) {
  if (id !== 'natal' && id !== 'imlek') return null
  const n = 10
  return <>{Array.from({ length: n }, (_, i) => (
    <span key={i} className={`tl-p ${id === 'natal' ? 'salju' : 'kelopak'}`} aria-hidden="true"
      style={{ left: `${(i * 9.7 + 4) % 100}%`, fontSize: id === 'natal' ? 10 + (i % 4) * 4 : undefined, ['--d' as string]: `${9 + (i % 5) * 2}s`, ['--w' as string]: `${-(i * 1.1)}s` }}>{id === 'natal' ? '❄' : ''}</span>))}</>
}

// Lapisan di atas halaman, tidak menghalangi klik. Disembunyikan di halaman login (login memakai hiasan sendiri yang lebih besar).
function LapisanTema({ id }: { id: TemaId }) {
  return <div className="tema-layer" aria-hidden="true"><div className="tema-strip" /><Pola id={id} /><Partikel id={id} /></div>
}

// ===== Hiasan halaman login =====
const Lampion = ({ tinggi = 165, cls = '' }: { tinggi?: number; cls?: string }) => (
  <svg className={`tl-lampion ${cls}`} width={tinggi * 0.39} height={tinggi} viewBox="0 0 70 180" fill="none" aria-hidden="true">
    <line x1="35" y1="0" x2="35" y2="35" stroke="#fbbf24" strokeWidth="2" /><rect x="23" y="35" width="24" height="7" rx="2" fill="#f59e0b" />
    <ellipse cx="35" cy="72" rx="26" ry="32" fill="#dc2626" stroke="#fbbf24" strokeWidth="2" /><ellipse cx="35" cy="72" rx="14" ry="32" stroke="#fbbf24" strokeWidth="1.2" />
    <rect x="23" y="102" width="24" height="7" rx="2" fill="#f59e0b" /><line x1="35" y1="109" x2="35" y2="148" stroke="#fbbf24" strokeWidth="2.5" /></svg>)
const Fanoos = ({ tinggi = 140, cls = '' }: { tinggi?: number; cls?: string }) => (
  <svg className={`tl-lampion ${cls}`} width={tinggi * 0.33} height={tinggi} viewBox="0 0 50 150" fill="none" aria-hidden="true">
    <line x1="25" y1="0" x2="25" y2="55" stroke="#e6c35c" strokeWidth="1.5" /><path d="M17 55H33L38 68H12Z" fill="#d4af37" />
    <rect x="14" y="68" width="22" height="36" rx="4" fill="#fef08a" fillOpacity=".3" stroke="#e6c35c" strokeWidth="1.8" /><circle cx="25" cy="86" r="6" fill="#fde047" />
    <path d="M12 104H38L25 122Z" fill="#d4af37" /><circle cx="25" cy="127" r="2.5" fill="#e6c35c" /></svg>)

export function HiasanLogin({ id }: { id: TemaId }) {
  if (id === 'default') return null
  const bintang = id === 'nyepi' ? Array.from({ length: 30 }, (_, i) => ({ l: (i * 3.3) % 100, t: (i * 3.7) % 70, s: i % 3 === 0 ? 3 : 2, d: (i * 0.4) % 4 })) : []
  return (
    <div className="tl-login" aria-hidden="true">
      <Pola id={id} /><Partikel id={id} />
      {id === 'islami' && <><Fanoos cls="kiri" /><Fanoos tinggi={115} cls="kanan tunda" /></>}
      {id === 'imlek' && <><Lampion cls="kiri" /><Lampion tinggi={140} cls="kanan tunda" /></>}
      {bintang.map((b, i) => <i key={i} className="tl-bintang" style={{ left: `${b.l}%`, top: `${b.t}%`, width: b.s, height: b.s, animationDelay: `${b.d}s` }} />)}
      {id === 'natal' && <svg className="tl-siluet" viewBox="0 0 1440 160" preserveAspectRatio="none"><path fill="#04150d" d="M0,160V110L40,70L80,110L110,60L150,115L200,50L250,120L310,75L360,125L430,65L490,120L560,80L630,130L720,60L800,125L880,70L950,120L1030,55L1100,115L1180,75L1250,120L1330,65L1400,115L1440,90V160Z" /></svg>}
      {id === 'pahlawan' && <svg className="tl-siluet" viewBox="0 0 1440 140" preserveAspectRatio="none"><path fill="#fff" fillOpacity=".9" d="M0,90Q360,30 720,90T1440,80V140H0Z" /><path fill="#dc2626" d="M0,115Q360,65 720,115T1440,105V140H0Z" /></svg>}
      {id === 'nyepi' && <svg className="tl-siluet tinggi" viewBox="0 0 1440 180" preserveAspectRatio="none"><path fill="#05040d" d="M0,180V135Q280,120 520,65Q720,15 920,65Q1180,125 1440,130V180Z" />
        <g fill="#030208" transform="translate(180,52)"><polygon points="40,0 24,18 56,18" /><polygon points="40,14 20,34 60,34" /><polygon points="40,30 16,52 64,52" /><polygon points="40,48 12,72 68,72" /><rect x="26" y="72" width="28" height="56" /></g>
        <g fill="#030208" transform="translate(1160,68)"><polygon points="15,0 32,0 32,112 0,112 0,70 15,40" /><polygon points="65,0 48,0 48,112 80,112 80,70 65,40" /></g></svg>}
    </div>)
}

// Lencana kecil di atas kartu login dan sapaan musiman di bawah subjudul.
export function LencanaTema({ id }: { id: TemaId }) {
  const t = infoTema(id); if (!t.lencana) return null
  return <span className="tl-lencana"><span aria-hidden="true">{t.ikon}</span>{t.lencana}</span>
}
export function SapaanTema({ id }: { id: TemaId }) {
  const t = infoTema(id); if (!t.sapaan) return null
  return <span className="tl-sapaan">{t.sapaan}</span>
}
export function CaptionTema({ id }: { id: TemaId }) {
  return id === 'default' ? null : <p className="tl-caption">{infoTema(id).caption}</p>
}
