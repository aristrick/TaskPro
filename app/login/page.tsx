'use client'
import { useEffect, useRef, useState } from 'react'
import { PageLoader } from '../../components/Loaders'
import { useRouter } from 'next/navigation'
import { supabase, toEmail } from '../../lib/supabase'
import { klaim } from '../../lib/sesi'
import { clearMe } from '../../lib/auth'
import { Logo } from '../../components/Logo'
import { useTema, HiasanLogin, LencanaTema, SapaanTema } from '../../components/TemaProvider'
import { BATAS_MENIT, KUNCI_AKTIF, KUNCI_INFO } from '../../lib/inaktif'
import { Bola, Gelombang, type Sisi } from '../../components/login/Panggung'
import { bukaSaatSiap, tutupSapuan } from '../../components/gerak/Sapuan'
import './login.css'
import Hakcipta from '../../components/Hakcipta'

const KUNCI_INGAT = 'taskpro-ingat-user'
const IKON = {
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 8c0-3.3 3.1-5.5 7-5.5s7 2.2 7 5.5',
  kunci: 'M6 10.5h12V20H6zM8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.500',
}
const Ikon = ({ n }: { n: keyof typeof IKON }) => <svg className="lg-ikon" viewBox="0 0 24 24" aria-hidden="true"><path d={IKON[n]} /></svg>

function Kolom({ ikon, label, aksi, ...p }: { ikon: keyof typeof IKON; label: string; aksi?: React.ReactNode } & React.InputHTMLAttributes<HTMLInputElement>) {
  // Tidak ada fokus otomatis, jadi keyboard HP hanya muncul saat kolom disentuh. Jangan pakai readOnly sebagai kunci:
  // di HP, kolom yang readOnly saat difokus tidak memunculkan keyboard (mis. mengetuk User ID setelah logout).
  const kotak = useRef<HTMLDivElement>(null)
  useEffect(() => { const i = kotak.current?.querySelector('input'); if (i && document.activeElement === i) i.blur() }, [])
  return (
    <div className="lg-kolom" ref={kotak}>
      <Ikon n={ikon} />
      <label><span>{label}</span><input {...p} placeholder=" " /></label>
      {aksi}
    </div>)
}

// Urutan muncul tiap baris (dipakai CSS untuk jeda bertahap)
const u = (i: number) => ({ ['--i' as string]: i })
export default function Login() {
  const router = useRouter(), tema = useTema()
  const [userId, setUserId] = useState('')
  const [password, setPassword] = useState('')
  const [lihat, setLihat] = useState(false)
  const [ingat, setIngat] = useState(true)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [checking, setChecking] = useState(true)
  const [info, setInfo] = useState('')   // alasan dikeluarkan otomatis (tidak ada aktivitas)
  const [sisi, setSisi] = useState<Sisi>('masuk')     // posisi gelombang
  const [isi, setIsi] = useState<Sisi>('masuk')       // isi yang sedang tampil
  const [pergi, setPergi] = useState(false)
  const [hp, setHp] = useState(false)
  const [riak, setRiak] = useState<{ x: number; y: number; k: number }[]>([])
  const jeda = useRef<number[]>([])

  useEffect(() => { try { if (localStorage.getItem(KUNCI_INFO)) { setInfo(`Anda keluar otomatis karena tidak ada aktivitas selama ${BATAS_MENIT} menit. Silakan masuk lagi.`); localStorage.removeItem(KUNCI_INFO) } setUserId(localStorage.getItem(KUNCI_INGAT) ?? '') } catch { /* abaikan */ } }, [])
  // Sudah punya sesi (mis. setelah refresh): langsung masuk, tidak perlu login ulang.
  useEffect(() => { supabase.auth.getSession().then(({ data }) => { if (data.session) router.replace('/'); else setChecking(false) }) }, [router])
  useEffect(() => {
    const m = window.matchMedia('(max-width: 860px)'), f = () => setHp(m.matches)
    f(); m.addEventListener('change', f); return () => m.removeEventListener('change', f)
  }, [])
  useEffect(() => () => jeda.current.forEach(clearTimeout), [])

  // Urutan seperti video: isi memudar, gelombang menyapu, lalu isi baru muncul.
  function pindah(ke: Sisi) {
    if (pergi || ke === sisi) return
    const cepat = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    setPergi(true); setErr('')
    jeda.current = [
      window.setTimeout(() => { setSisi(ke) }, cepat ? 0 : 300),
      window.setTimeout(() => { setIsi(ke); setPergi(false) }, cepat ? 0 : 1000),
    ]
  }

  async function submit() {
    if (busy || !userId || !password) return
    setBusy(true); setErr('')
    const { error } = await supabase.auth.signInWithPassword({ email: toEmail(userId), password })
    if (error) { setBusy(false); return setErr(error.message.includes('Invalid') ? 'User ID atau password salah.' : error.message) }
    const m = await klaim()   // frontliner ditolak jika akunnya aktif di perangkat lain
    if (m) { await supabase.auth.signOut({ scope: 'local' }); clearMe(); setBusy(false); return setErr(m) }
    try {
      localStorage.setItem(KUNCI_AKTIF, String(Date.now()))   // sesi baru dimulai: hitungan tidak aktif mulai dari nol
      if (ingat) localStorage.setItem(KUNCI_INGAT, userId); else localStorage.removeItem(KUNCI_INGAT)
    } catch { /* abaikan */ }
    await tutupSapuan()
    router.replace('/')
    bukaSaatSiap('.shell,.phone,.gate')
  }
  function klik(e: React.PointerEvent<HTMLDivElement>) {
    const r = e.currentTarget.getBoundingClientRect(), k = Date.now()
    setRiak(a => [...a.slice(-2), { x: e.clientX - r.left, y: e.clientY - r.top, k }])
  }

  if (checking) return <PageLoader text="Memuat…" />
  return (
    <div className="login-bg">
      <HiasanLogin id={tema} />
      <Hakcipta kelas="layar terang" />
      <div className={`lg-kartu di-${sisi} isi-${isi} ${pergi ? 'pergi' : ''}`} onPointerDown={klik}>
        <Gelombang sisi={sisi} hp={hp} />
        <Bola kelas="besar" /><Bola kelas="sedang" /><Bola kelas="kecil" />

        <section className="lg-sapa" key={`s-${isi}`}>
          <div className="lg-logo lg-muncul" style={u(0)}><Logo animated /></div>
          <h2 className="lg-muncul" style={u(1)}>{isi === 'masuk' ? 'Selamat datang' : 'Tenang saja'}</h2>
          <p className="lg-moto lg-muncul" style={u(2)}>{isi === 'masuk' ? 'Ringkasan jadwal, lokasi, dan status kunjungan tim' : 'Akunmu tetap aman'}</p>
          <p className="lg-ket lg-muncul" style={u(3)}>{isi === 'masuk'
            ? 'Seluruh data operasional, kunjungan, dan penjualan Anda tersimpan dengan aman. Silakan masuk untuk melanjutkan aktivitas.'
            : 'Setelah password diatur ulang, kamu bisa melanjutkan tugas seperti biasa.'}</p>
        </section>

        {isi === 'masuk' ? (
          <section className="lg-form" key="masuk">
            <LencanaTema id={tema} />
            <h1 className="lg-muncul" style={u(1)}>Masuk</h1>
            <p className="lg-sub lg-muncul" style={u(2)}>Pakai User ID kerjamu untuk membuka TaskPro.</p>
            <SapaanTema id={tema} />
            <div className="lg-muncul" style={u(3)}><Kolom ikon="user" label="User ID" value={userId} autoComplete="username" autoCapitalize="none" autoCorrect="off"
              onChange={e => setUserId(e.target.value)} onKeyDown={e => e.key === 'Enter' && submit()} /></div>
            <div className="lg-muncul" style={u(4)}><Kolom ikon="kunci" label="Password" type={lihat ? 'text' : 'password'} value={password} autoComplete="current-password"
              onChange={e => setPassword(e.target.value)} onKeyDown={e => e.key === 'Enter' && submit()}
              aksi={<button type="button" className="lg-teks lg-lihat" aria-pressed={lihat} onClick={() => setLihat(!lihat)}>{lihat ? 'Tutup' : 'Lihat'}</button>} /></div>
            <div className="lg-baris lg-muncul" style={u(5)}>
              <label className="lg-cek"><input type="checkbox" checked={ingat} onChange={e => setIngat(e.target.checked)} />Ingat saya</label>
              <button type="button" className="lg-teks" onClick={() => pindah('akses')}>Lupa password?</button>
            </div>
            {info && !err && <p className="lg-pesan" role="status">{info}</p>}
            {err && <p className="lg-pesan salah" role="alert">{err}</p>}
            <div className="lg-muncul" style={u(6)}><button className="lg-utama" onClick={submit} aria-busy={busy} disabled={busy}>{busy ? 'Memproses…' : 'Masuk'}</button></div>
          </section>
        ) : (
          <section className="lg-form" key="akses">
            <h1 className="lg-muncul" style={u(1)}>Lupa password</h1>
            <p className="lg-sub lg-muncul" style={u(2)}>Password hanya bisa diatur ulang oleh admin. Sampaikan User ID-mu ke admin atau atasan, lalu masuk dengan password baru.</p>
            <div className="lg-muncul" style={u(3)}><button type="button" className="lg-utama" onClick={() => pindah('masuk')}>Kembali ke Masuk</button></div>
          </section>
        )}
        {riak.map(r => <span key={r.k} className="lg-riak" style={{ left: r.x, top: r.y }} aria-hidden="true" />)}
      </div>
    </div>
  )
}
