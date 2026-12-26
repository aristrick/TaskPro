'use client'
import { useEffect } from 'react'
import { Logo } from '../../components/Logo'
import './maintenance.css'
import Hakcipta from '../../components/Hakcipta'

// Roda gigi: lingkaran bergerigi dari garis putus-putus, tanpa gambar.
const Gigi = ({ x, y, r, kelas }: { x: number; y: number; r: number; kelas: string }) => (
  <g transform={`translate(${x} ${y})`}><g className={kelas}>
    <circle r={r} fill="none" strokeWidth={r * .34} strokeDasharray={`${r * .42} ${r * .365}`} className="mt-gerigi" />
    <circle r={r * .7} fill="none" strokeWidth={r * .34} />
    <circle r={r * .2} stroke="none" className="mt-poros" />
  </g></g>)

export default function Maintenance() {
  // Coba lagi tiap menit: begitu maintenance selesai, halaman kembali sendiri.
  useEffect(() => { const t = setInterval(() => location.reload(), 60000); return () => clearInterval(t) }, [])
  return (
    <main className="mt">
      <i className="mt-bola a" /><i className="mt-bola b" /><i className="mt-bola c" />
      <section className="mt-kartu">
        <div className="mt-logo"><Logo /></div>
        <svg className="mt-seni" viewBox="0 0 220 150" aria-hidden="true">
          <Gigi x={85} y={72} r={44} kelas="mt-putar" /><Gigi x={149} y={102} r={27} kelas="mt-balik" /><Gigi x={146} y={38} r={17} kelas="mt-balik" />
        </svg>
        <h1>Sedang dalam perbaikan</h1>
        <p>TaskPro sedang kami tingkatkan agar lebih baik. Data Anda tetap aman, silakan kembali beberapa saat lagi.</p>
        <div className="mt-jalan" role="progressbar" aria-label="Perbaikan sedang berlangsung"><i /></div>
        <button type="button" onClick={() => location.assign('/')}>Coba lagi</button>
        <small>Halaman ini memeriksa otomatis setiap 1 menit.</small>
      </section>
      <Hakcipta kelas="layar terang" />
    </main>)
}
