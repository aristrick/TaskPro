'use client'
import Hakcipta from './Hakcipta'
import { useEffect, useState } from 'react'
import { PageLoader } from './Loaders'
import { useRouter, usePathname } from 'next/navigation'
import Link from 'next/link'
import { loadMe, cachedMe } from '../lib/auth'
import { logout, keluarLokal, useHeartbeat } from '../lib/sesi'
import { useDialog } from './Dialog'
import Icon from './Icon'
import InaktifGuard from './InaktifGuard'
import { Logo } from './Logo'
import { useGeser } from './gerak/geser'
import { bukaSaatSiap, tutupSapuan } from './gerak/Sapuan'
import BottomSheet from './ui/BottomSheet'
import { KUNCI_INFO, perluInaktif } from '../lib/inaktif'

const ALL = ['mds', 'mdm', 'rmdm', 'tl', 'kormot'], ADM = ['mds', 'mdm', 'rmdm']
type Item = [string, string, string[], string]
// Menu dikelompokkan: Operasional (kerja harian), Tracking, Data (master), Pengaturan. Urutan di sini = urutan tampil di sidebar dan Menu HP.
const GRUP: { judul: string; item: Item[] }[] = [
  { judul: 'Operasional', item: [['/', 'Home', ALL, 'home'], ['/frontliner', 'Frontliner', ADM, 'users'], ['/project', 'Project', ADM, 'folder'], ['/schedule', 'Schedule', ADM, 'calendar'], ['/program', 'Program', ['mdm', 'rmdm', 'mds', 'tl', 'kormot'], 'receipt'], ['/report', 'Report', ALL, 'chart']] },
  { judul: 'Tracking', item: [['/tracking/backtrack', 'Back Tracking', ALL, 'locate'], ['/tracking/otj', 'OTJ', ALL, 'list'], ['/tracking/riwayat', 'Riwayat', ALL, 'receipt']] },
  { judul: 'Data', item: [['/stok', 'Stok', ALL, 'basket'], ['/produk', 'Produk', ADM, 'box'], ['/outlet', 'Outlet', ALL, 'store'], ['/pantau', 'Pantau', ALL, 'alert']] },
  { judul: 'Pengaturan', item: [['/cabang', 'Cabang', ['mdm', 'rmdm'], 'building'], ['/mds', 'MDS & RMDM', ['mdm', 'rmdm'], 'shield'], ['/penjualan', 'Edit Penjualan', ['mdm'], 'edit'], ['/pengaturan', 'Aturan & Sistem', ALL, 'settings']] },
]

// Menu bawah di HP: empat pintasan utama (urutan prioritas, diambil yang boleh diakses role ini) + tombol Menu untuk sisanya.
let urutSebelum = 0
const KUNCI_CIUT = 'sidebar_ciut'
let ciutTerakhir = false   // diingat antar halaman supaya sidebar tidak berkedip
const PRIMER = ['/', '/schedule', '/report', '/outlet', '/pantau']
// MDS, TL, dan Kormot bekerja di lapangan: tiga menu Tracking Go tampil duluan, sisanya lewat Menu.
const PRIMER_LAPANGAN = ['/tracking/backtrack', '/tracking/otj', '/tracking/riwayat']

// Tabel bertanda class "rc" tampil sebagai kartu di layar HP. Judul kolom disalin ke tiap sel (data-l) supaya setiap nilai tetap berlabel.
function useLabelTabel() {
  useEffect(() => {
    let raf = 0
    const beri = () => {
      document.querySelectorAll('table.rc').forEach(t => {
        const h = Array.from(t.querySelectorAll('thead th')).map(x => (x.querySelector('.sr-only') ? '' : (x.textContent || '').trim()))
        t.querySelectorAll('tbody tr').forEach(tr => {
          if ((tr as HTMLElement).classList.contains('pk-grp')) return
          Array.from(tr.children).forEach((td, i) => { if (h[i] && td.getAttribute('data-l') !== h[i]) td.setAttribute('data-l', h[i]); else if (!h[i] && td.hasAttribute('data-l')) td.removeAttribute('data-l') })
        })
      })
    }
    const jadwal = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(beri) }
    beri()
    const mo = new MutationObserver(jadwal)
    mo.observe(document.body, { childList: true, subtree: true })
    return () => { mo.disconnect(); cancelAnimationFrame(raf) }
  }, [])
}

export default function Shell({ roles, children }: { roles: string[]; children: React.ReactNode }) {
  const router = useRouter(), path = usePathname(), dlg = useDialog()
  useLabelTabel()
  const [me, setMe] = useState<any>(cachedMe())
  const [gpsOff, setGpsOff] = useState(false)
  const [menu, setMenu] = useState(false), [akun, setAkun] = useState(false)
  const [fail, setFail] = useState(''); const [tries, setTries] = useState(0)
  const [ciut, setCiut] = useState(ciutTerakhir), [gerakCiut, setGerakCiut] = useState(false)
  useEffect(() => { try { ciutTerakhir = localStorage.getItem(KUNCI_CIUT) === '1'; setCiut(ciutTerakhir) } catch { /* abaikan */ } }, [])
  const lipat = () => {
    ciutTerakhir = !ciutTerakhir; setGerakCiut(true); setCiut(ciutTerakhir)
    try { localStorage.setItem(KUNCI_CIUT, ciutTerakhir ? '1' : '0') } catch { /* abaikan */ }
  }
  useEffect(() => {
    const tombol = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key === '.') { e.preventDefault(); lipat() } }
    window.addEventListener('keydown', tombol); return () => window.removeEventListener('keydown', tombol)
  }, [])   // eslint-disable-line react-hooks/exhaustive-deps
  const geserSamping = useGeser<HTMLDivElement>('samping', `${path}|${ciut}`, !!me), geserBawah = useGeser<HTMLDivElement>('bawah', path, !!me)
  useEffect(() => {
    const i = GRUP.flatMap(g => g.item).findIndex(x => x[0] === path)
    if (i >= 0 && i !== urutSebelum) { document.documentElement.dataset.arah = i > urutSebelum ? 'naik' : 'turun'; urutSebelum = i }
  }, [path])
  useEffect(() => {
    let off = false
    // Sesi dibaca dari penyimpanan lokal: refresh halaman tidak membuat logout. Ke halaman login hanya jika memang tidak ada sesi.
    loadMe().then(({ me: p, error }) => {
      if (off) return
      if (error) return setFail(error)
      if (!p) return router.replace('/login')
      if (p.role === 'frontliner') return router.replace('/m')
      if (!roles.includes(p.role) && p.role === 'mds') return router.replace('/')
      setFail(''); setMe(p)
      navigator.geolocation?.getCurrentPosition(() => setGpsOff(false), () => setGpsOff(true), { timeout: 8000 })
    })
    return () => { off = true }
  }, [router, tries])

  useHeartbeat(!!me, async () => {
    await dlg.alert({ title: 'Sesi berakhir', icon: 'logout', message: 'Akun Anda dikeluarkan karena sesinya diakhiri oleh admin atau login di perangkat lain.' })
    await keluarLokal(); router.replace('/login')
  })
  // Akun admin yang tidak beraktivitas 30 menit keluar otomatis; halaman login menjelaskan alasannya.
  async function habisInaktif() {
    try { localStorage.setItem(KUNCI_INFO, 'inaktif') } catch { /* abaikan */ }
    await tutupSapuan(); await logout(); router.replace('/login'); bukaSaatSiap('.lg-kartu')
  }
  async function keluar() {
    const ya = await dlg.confirm({ title: 'Keluar dari akun?', icon: 'logout', tone: 'danger', okText: 'Log out', message: 'Anda perlu login lagi untuk memakai TaskPro di perangkat ini.' })
    if (!ya) return
    await tutupSapuan(); await logout(); router.replace('/login'); bukaSaatSiap('.lg-kartu')
  }

  if (fail) return <div className="gate"><h2>Gagal memuat akun</h2><p className="muted">{fail}</p>
    <button onClick={() => setTries(t => t + 1)}>Coba lagi</button><button className="ghost" onClick={keluar}><Icon name="logout" size={18} /> Log out</button></div>
  if (!me) return <PageLoader text="Memuat TaskPro…" />
  if (!roles.includes(me.role)) return <p className="muted" style={{ padding: 24 }}>Halaman ini tidak tersedia untuk role {me.role}.</p>
  const on = (h: string) => (h === '/' ? path === '/' : path.startsWith(h) || (h === '/outlet' && path === '/import'))
  const link = ([h, t, , ic]: Item) => <Link key={h} href={h} className={on(h) ? 'active' : ''} aria-current={on(h) ? 'page' : undefined} title={ciut ? t : undefined}><Icon name={ic} size={20} />{t}</Link>
  const inisial = (me.nama || '?').trim().split(/\s+/).slice(0, 2).map((x: string) => x[0]).join('').toUpperCase()
  const semua = GRUP.flatMap(g => g.item).filter(x => x[2].includes(me.role))
  const utama = (['mds', 'tl', 'kormot'].includes(me.role) ? PRIMER_LAPANGAN : PRIMER).map(h => semua.find(x => x[0] === h)).filter((x): x is Item => !!x).slice(0, 4)
  const diMenu = !utama.some(x => on(x[0]))   // halaman aktif ada di dalam Menu → tombol Menu ikut menyala
  return (
    <div className={`shell ${ciut ? 'ciut' : ''} ${gerakCiut ? 'gerak-ciut' : ''}`}>
      {perluInaktif(me.role) && <InaktifGuard onHabis={habisInaktif} />}
      <header className="mtop">
        <h1><Logo /></h1>
        <button type="button" className="mtop-av" onClick={() => setAkun(v => !v)} aria-label="Akun saya" aria-expanded={akun} aria-haspopup="menu"><span className="avatar-i" aria-hidden="true">{inisial}</span></button>
      </header>
      <nav>
        <h1><Logo /></h1>
        <button type="button" className="tbl-ciut" onClick={lipat} aria-expanded={!ciut} aria-label={ciut ? 'Tampilkan menu' : 'Sembunyikan menu'} title={`${ciut ? 'Tampilkan' : 'Sembunyikan'} menu (Ctrl + .)`}>
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="3" /><path d="M9 4v16" /></svg>
        </button>
        <div className="navscroll" ref={geserSamping}>
          <span className="geser" aria-hidden="true" />
          {GRUP.map(g => { const it = g.item.filter(x => x[2].includes(me.role)); return it.length ? <div className="navgrup" key={g.judul}><small className="sep">{g.judul}</small>{it.map(link)}</div> : null })}
        </div>
        <div className="navuser">
          <span className="avatar-i" aria-hidden="true">{(me.nama || '?').trim().split(/\s+/).slice(0, 2).map((x: string) => x[0]).join('').toUpperCase()}</span>
          <span className="navuser-t"><b>{me.nama}</b><small>{me.role.toUpperCase()}<span className="onl"><i />Aktif</span></small></span>
          <button className="ghost iconbtn" onClick={keluar} aria-label="Log out" title="Log out"><Icon name="logout" size={18} /></button>
        </div>
      </nav>
      {akun && <>
        <div className="mpop-bg" onClick={() => setAkun(false)} />
        <div className="mpop" role="menu" aria-label="Akun saya">
          <div className="mpop-user"><span className="avatar-i" aria-hidden="true">{inisial}</span>
            <span className="mpop-t"><b>{me.nama}</b><small>{me.role.toUpperCase()}<span className="onl"><i />Aktif</span></small></span></div>
          <button type="button" role="menuitem" className="mpop-out" onClick={() => { setAkun(false); keluar() }}><Icon name="logout" size={20} /> Log out</button>
        </div>
      </>}
      <main><div className="page" key={path}>
        {gpsOff && <p className="notice">Lokasi belum aktif. Aplikasi tetap bisa dipakai, tetapi mengaktifkan lokasi membuat akun Anda lebih aman.</p>}
        {children}</div><Hakcipta /></main>
      <div className="mtab" role="navigation" aria-label="Menu utama" ref={geserBawah}>
        <span className="geser" aria-hidden="true" />
        {utama.map(([h, t, , ic]) => <Link key={h} href={h} className={on(h) ? 'on' : ''} aria-current={on(h) ? 'page' : undefined}><span className="pill"><Icon name={ic} size={22} /></span>{t}</Link>)}
        <button type="button" className={diMenu ? 'on' : ''} onClick={() => setMenu(true)} aria-haspopup="dialog"><span className="pill"><Icon name="list" size={22} /></span>Menu</button>
      </div>
      {menu && <BottomSheet judul="Menu" onClose={() => setMenu(false)}>
        {GRUP.map(g => { const it = g.item.filter(x => x[2].includes(me.role)); return it.length ? <section className="mmenu-grup" key={g.judul}><h4>{g.judul}</h4>
          <div className="mmenu-grid">{it.map(([h, t, , ic]) => <Link key={h} href={h} onClick={() => setMenu(false)} className={on(h) ? 'on' : ''} aria-current={on(h) ? 'page' : undefined}><span className="mico"><Icon name={ic} size={22} /></span>{t}</Link>)}</div></section> : null })}
      </BottomSheet>}
    </div>
  )
}
