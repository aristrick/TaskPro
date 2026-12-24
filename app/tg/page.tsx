'use client'
import Script from 'next/script'
import { useState } from 'react'

// Mini App Telegram: dibuka dari tombol Menu di bot. Menu berupa tombol, pengganti mengetik perintah.
type Akun = { nama: string; id: string; role: string; notif: Record<string, boolean> }
type TG = { initData: string; ready: () => void; expand: () => void }
const MENU = [['rekap', 'Rekap hari ini'], ['kemarin', 'Rekap kemarin'], ['tanggal', 'Rekap pilih tanggal'], ['belum', 'Belum check-in'], ['notif', 'Notifikasi'], ['daftar', 'Daftarkan ID Telegram'], ['bantuan', 'Bantuan']]
const tg = () => (window as unknown as { Telegram?: { WebApp: TG } }).Telegram?.WebApp

export default function MiniApp() {
  const [id, setId] = useState(''), [siap, setSiap] = useState(false)
  const [akun, setAkun] = useState<Akun | null>(null)
  const [buka, setBuka] = useState(''), [teks, setTeks] = useState('')
  const [galat, setGalat] = useState(''), [muat, setMuat] = useState(true)

  async function minta(body: Record<string, unknown>) {
    setMuat(true); setGalat('')
    try {
      const r = await fetch('/api/telegram/app', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...body, initData: tg()?.initData }) })
      const j = await r.json()
      if (!r.ok) throw new Error(j.error || 'Gagal memuat.')
      if (j.teks) setTeks(j.teks); else { setSiap(true); if (!j.belum) setAkun(j) }
    } catch (e) { setGalat(e instanceof Error ? e.message : 'Gagal memuat.') }
    setMuat(false)
  }
  const pilih = (m: string) => { setBuka(m); setTeks(''); setGalat(''); if (['rekap', 'kemarin', 'belum', 'bantuan'].includes(m)) void minta({ menu: m }) }

  return <main className="tma">
    <Script src="https://telegram.org/js/telegram-web-app.js" onReady={() => { tg()?.ready(); tg()?.expand(); void minta({}) }} onError={() => { setGalat('Tidak bisa memuat Telegram. Coba buka ulang.'); setMuat(false) }} />
    <h1>TaskPro</h1>
    {akun && <p className="muted">{akun.nama} ({akun.id})</p>}
    {!buka && siap && <div className="tma-menu">{MENU.filter(([k]) => akun ? k !== 'daftar' : k === 'daftar' || k === 'bantuan').map(([k, l]) => <button key={k} type="button" onClick={() => pilih(k)}>{l}</button>)}</div>}
    {buka && <button type="button" className="ghost" onClick={() => pilih('')}>Kembali</button>}
    {buka === 'tanggal' && <input type="date" aria-label="Pilih tanggal" onChange={e => { if (e.target.value) void minta({ menu: 'tanggal', tanggal: e.target.value }) }} />}
    {buka === 'daftar' && <section className="card"><input aria-label="ID TaskPro" placeholder="0300-TMTB01" value={id} onChange={e => setId(e.target.value)} /> <button type="button" disabled={!id.trim() || muat} onClick={() => void minta({ menu: 'daftar', id: id.trim() })}>Minta kode</button></section>}
    {buka === 'notif' && akun && <section className="card">
      {[['report', 'Belum input penjualan'], ['backtrack', 'Temuan Back Tracking'], ...(akun.role === 'mdm' ? [['audit', 'Perubahan data penting']] : [])].map(([k, l]) =>
        <label key={k} className="tma-baris"><span>{l}</span><input type="checkbox" disabled={muat} checked={k === 'report' ? akun.notif[k] === true : akun.notif[k] !== false} onChange={e => void minta({ menu: 'notif', jenis: k, aktif: e.target.checked })} /></label>)}
    </section>}
    {/* teks dibuat server; nama dan isian pengguna sudah di-escape oleh formatRekap/formatBelum */}
    {buka && teks && <section className="card tma-teks" dangerouslySetInnerHTML={{ __html: teks }} />}
    {muat && <p className="muted" role="status">Memuat…</p>}
    {galat && <p className="err" role="alert">{galat}</p>}
  </main>
}
