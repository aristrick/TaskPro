'use client'
// Layar frontliner (HP). Halaman ini hanya mengatur alur: login, GPS, check-in, check-out, antrean kirim, dan tab.
// Tampilannya ada di components/hp/*, pengambilan datanya di components/hp/hooks.ts, antrean sinyal lemah di lib/outbox.ts.
import PullRefresh from '../../components/hp/PullRefresh'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '../../lib/supabase'
import { loadMe } from '../../lib/auth'
import { logout, keluarLokal, useHeartbeat } from '../../lib/sesi'
import { useDialog } from '../../components/Dialog'
import { rekap, rapikanRekap, VSEL, startOfDay, fetchAll, day } from '../../lib/rekap'
import { hariIniDi, ringkasRayon } from '../../lib/jadwal'
import { friendly } from '../../lib/friendly'
import StokForm from '../../components/StokForm'
import RekapTab from '../../components/hp/RekapTab'
import ProfileTab from '../../components/hp/ProfileTab'
import ReceiptDialog from '../../components/ReceiptDialog'
import PrinterSettings from '../../components/PrinterSettings'
import SellScreen from '../../components/hp/SellScreen'
import OutletList from '../../components/hp/OutletList'
import FarDialog, { type Jauh } from '../../components/hp/FarDialog'
import CheckinDialog from '../../components/hp/CheckinDialog'
import { OfflineBar, OutboxBar } from '../../components/hp/Bars'
import { draftKey, useAntrean, useDraft, useGps, useJadwal, useKonteks, useOutlets, useStok, type Qty } from '../../components/hp/hooks'
import { muatPref, prefBawaan, simpanTerakhir, muatTerakhir, type Pref } from '../../lib/printer'
import type { Struk } from '../../lib/escpos'
import { OmbakLoader } from '../../components/Loaders'
import Ombak from '../../components/gerak/Ombak'
import { bukaSaatSiap, bukaSapuan, tutupSapuan } from '../../components/gerak/Sapuan'
import Icon from '../../components/Icon'
import { pasangSekarang, isIOS } from '../../lib/pwa'
import { fresh, payload, buzz, sisaDetik, mmss, meters } from '../../lib/hp'
import { susunStruk } from '../../lib/struk'
import { antre, adaUntuk, galatSementara, muat, type Hasil } from '../../lib/outbox'
import { hapusSnap, muatSnap, simpanSnap, type Snap } from '../../lib/snapshot'
import type { Kunjungan, Me, Outlet } from '../../lib/types'

const VISIT_SEL = 'id,outlet_id,checkin_at,project_id,no_faktur,outlets(name,address,code,lat,long)'

export default function Frontliner() {
  const router = useRouter(), dlg = useDialog()
  const [me, setMe] = useState<Me | null>(null)
  const [tab, setTab] = useState<'sell' | 'rekap' | 'profile'>('sell')
  const [visit, setVisit] = useState<Kunjungan | null>(null)
  const [visitSiap, setVisitSiap] = useState(false)       // true setelah status kunjungan berjalan diketahui (dari server atau salinan)
  const [qty, setQty] = useState<Qty>({})
  const [rk, setRk] = useState<Record<string, any> | null>(null)
  const [segarRekap, setSegarRekap] = useState(0)
  const [sel, setSel] = useState('')
  const [sub, setSub] = useState('')
  const [anim, setAnim] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [busyId, setBusyId] = useState<number | null>(null)
  const [toast, setToast] = useState('')
  const [toastAksi, setToastAksi] = useState<{ label: string; fn: () => void } | null>(null)   // mis. "Batalkan" setelah check-in satu ketukan
  const [far, setFar] = useState<Jauh | null>(null)
  const [konfirmasi, setKonfirmasi] = useState<Outlet | null>(null)   // outlet yang sedang dikonfirmasi untuk check-in (dialog dengan tombol salin)
  const [cetakOn, setCetakOn] = useState(true)                       // saklar MDM: false = semua fitur cetak struk frontliner dimatikan
  const [loadErr, setLoadErr] = useState('')
  const [cabangAlamat, setCabangAlamat] = useState('')          // alamat cabang frontliner, untuk kop struk
  const [tz, setTz] = useState('Asia/Jakarta')                // zona waktu cabang frontliner (WIB/WITA/WIT)
  const [pref, setPref] = useState<Pref>(prefBawaan())        // pengaturan printer (tersimpan di perangkat)
  const [struk, setStruk] = useState<Struk | null>(null)      // struk yang sedang ditawarkan untuk dicetak
  const [terakhir, setTerakhir] = useState<Struk | null>(null) // struk terakhir, untuk cetak ulang
  const [prefOpen, setPrefOpen] = useState(false)
  const [stokOpen, setStokOpen] = useState(false)
  const [snap, setSnap] = useState<Snap | null>(null)         // terisi jika aplikasi dibuka tanpa sinyal memakai salinan terakhir

  const { pos, setPos, gps, getPos, lokMuat } = useGps()
  const jd = useJadwal(me, !!snap)
  // Sistem Sisir: frontliner memilih daftar "Rayon hari ini" atau "Sisir" (diingat di HP ini)
  const [daftar, setDaftar] = useState<'rayon' | 'sisir'>(() => { try { return localStorage.getItem('daftar-kunjungan') === 'rayon' ? 'rayon' : 'sisir' } catch { return 'sisir' } })
  const pilihDaftar = (v: 'rayon' | 'sisir') => { setDaftar(v); try { localStorage.setItem('daftar-kunjungan', v) } catch {} }
  const modeSisir = !!jd.jadwal?.sisir, murni = !!jd.jadwal?.murni, lihatRayon = modeSisir && !murni && daftar === 'rayon'
  const o = useOutlets(me, visit?.id, tz, jd.siap ? (lihatRayon ? jd.jadwal!.rayon.join(',') : modeSisir ? `sisir${murni ? '-saja' : ''}:${hariIniDi(tz)}:${jd.jadwal!.rayon.join(',')}` : jd.jadwal?.locked ? jd.jadwal.rayon.join(',') : null) : undefined)
  const stokH = useStok(me, visit?.id, snap)
  const ctx = useKonteks(me, visit, snap)
  useDraft(visit?.id, qty, setQty)

  const say = (t: string, aksi?: { label: string; fn: () => void }) => { buzz(18); setTimeout(() => { setToast(t); setToastAksi(aksi || null); setTimeout(() => { setToast(''); setToastAksi(null) }, aksi ? 6000 : 2200) }, 350) }
  const loadVisit = async (uid: string, a = '') => {
    let { data, error } = await supabase.from('visits').select(VISIT_SEL).eq('frontliner_id', uid).is('checkout_at', null).maybeSingle()
    // Migrasi 25 belum dijalankan (kolom no_faktur belum ada): muat tanpa kolom itu, struk memakai nomor cadangan
    if (error && (error.code === '42703' || /no_faktur/.test(error.message || ''))) ({ data, error } = await supabase.from('visits').select(VISIT_SEL.replace('no_faktur,', '')).eq('frontliner_id', uid).is('checkout_at', null).maybeSingle())
    if (error) return false                                  // gangguan jaringan: jangan menghapus kunjungan yang sedang tampil
    setAnim(a); setVisit(data && !adaUntuk(data.id) ? (data as unknown as Kunjungan) : null); setVisitSiap(true); return true   // kunjungan yang check-out-nya sedang mengantre dianggap selesai
  }

  // ---- Antrean check-out (sinyal lemah) ----
  const hasilRef = useRef<(h: Hasil) => void>(() => {})
  hasilRef.current = async h => {
    for (const t of h.terkirim) { try { localStorage.removeItem(draftKey(t.visit_id)) } catch { /* abaikan */ } }
    if (h.terkirim.length) say(h.terkirim.length === 1 ? 'Check-out terkirim' : `${h.terkirim.length} check-out terkirim`)
    for (const t of h.terkirim) if (t.items.length) await cekDitutup(t.visit_id)   // antrean yang kalah cepat dari check-out atasan
    for (const d of h.ditolak) await dlg.alert({ title: 'Penjualan belum bisa dikirim', icon: 'alert', tone: 'danger', message: <>Kunjungan di <b>{d.item.outlet}</b> ditolak server: {d.pesan} Kunjungan dibuka kembali dengan isian terakhir Anda. Perbaiki lalu check-out lagi.</> })
    if (me && h.ditolak.length) await loadVisit(me.id)
    stokH.segarkan()
  }
  const onHasil = useCallback((h: Hasil) => hasilRef.current(h), [])
  const antrean = useAntrean(!!me, onHasil)

  useHeartbeat(!!me, async () => {
    await dlg.alert({ title: 'Sesi berakhir', icon: 'logout', message: 'Akun Anda keluar karena login di perangkat lain atau sesinya diakhiri admin.' })
    await keluarLokal(); router.replace('/login')
  })
  // Tombol "Pasang aplikasi": Android/Chrome memunculkan dialog pemasangan bawaan; iOS dan browser lain diberi panduan manual.
  async function pasangApp() {
    if (await pasangSekarang()) return
    await dlg.alert({ title: 'Pasang TaskPro di layar utama', icon: 'download', okText: 'Mengerti', message: isIOS()
      ? <>Buka halaman ini di <b>Safari</b>, lalu ketuk tombol <b>Bagikan</b> (kotak dengan panah ke atas), pilih <b>Tambah ke Layar Utama</b>, dan ketuk <b>Tambah</b>.</>
      : <>Buka menu browser (titik tiga di pojok kanan atas), lalu pilih <b>Instal aplikasi</b> atau <b>Tambahkan ke layar utama</b>. Jika pilihannya tidak ada, buka TaskPro lewat <b>Chrome</b>.</> })
  }
  async function keluarAkun() {
    if (!(await dlg.confirm({ title: 'Keluar dari akun?', icon: 'logout', tone: 'danger', okText: 'Log out', message: 'Anda perlu login lagi untuk memakai TaskPro di perangkat ini.' }))) return
    await tutupSapuan(); await logout(); router.replace('/login'); bukaSaatSiap('.lg-kartu')
  }

  // ---- Memuat akun. Tanpa sinyal: pakai salinan kunjungan terakhir bila ada ----
  // Supabase mencoba ulang permintaan yang gagal (jeda 1, 2, 4 detik), jadi loadMe tanpa sinyal baru menyerah setelah puluhan detik.
  // Karena itu salinan dipakai segera jika HP jelas offline, atau setelah 6 detik jika sinyal hanya lemah. Jika data asli tiba kemudian, itu yang dipakai.
  const dariSalinan = useRef(false)
  useEffect(() => {
    const pakaiSalinan = async () => {
      const { data: { session } } = await supabase.auth.getSession()
      const s = session ? muatSnap(session.user.id) : null
      if (!s || adaUntuk(s.visit.id) || dariSalinan.current) return !!s
      dariSalinan.current = true; setSnap(s); setMe(s.me); setVisit(s.visit); setTz(s.tz); setVisitSiap(true); return true
    }
    let selesai = false
    const t = setTimeout(() => { if (!selesai) pakaiSalinan() }, navigator.onLine ? 6000 : 0)
    loadMe().then(async ({ me: p, error }) => {
      selesai = true; clearTimeout(t)
      if (error) { if (!dariSalinan.current && !(await pakaiSalinan())) setLoadErr(error); return }
      if (!p) return router.replace('/login')
      if (p.role !== 'frontliner') return router.replace('/')
      dariSalinan.current = false; setSnap(null); setMe(p as Me); loadVisit(p.id)
    })
    o.setRayon(+(localStorage.getItem('rayon') || 1)); getPos()
    return () => clearTimeout(t)
  }, [router])   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setPref(muatPref()); setTerakhir(muatTerakhir()) }, [])
  // Saklar cetak dari MDM (settings.cetak_aktif, bawaan aktif). Nilai terakhir disimpan di HP agar tetap berlaku saat sinyal lemah, dan dibaca ulang tiap aplikasi dibuka kembali.
  useEffect(() => {
    if (!me) return
    try { if (localStorage.getItem('cetak_aktif') === '0') setCetakOn(false) } catch { /* abaikan */ }
    const baca = () => supabase.from('settings').select('value').eq('key', 'cetak_aktif').maybeSingle().then(({ data, error }) => {
      if (error) return                                    // gangguan jaringan: pertahankan nilai terakhir
      const on = data ? data.value !== false : true; setCetakOn(on)
      try { localStorage.setItem('cetak_aktif', on ? '1' : '0') } catch { /* abaikan */ }
    })
    baca()
    const lihat = () => { if (document.visibilityState === 'visible') baca() }
    document.addEventListener('visibilitychange', lihat); return () => document.removeEventListener('visibilitychange', lihat)
  }, [me?.id])   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (me?.cabang_id) supabase.from('cabang').select('tz,alamat').eq('id', me.cabang_id).maybeSingle().then(({ data }) => { if (data?.tz) setTz(data.tz); if (data?.alamat) setCabangAlamat(data.alamat) }) }, [me?.id])   // eslint-disable-line react-hooks/exhaustive-deps

  // Salinan kunjungan berjalan (untuk membuka aplikasi tanpa sinyal). Dihapus saat tidak ada kunjungan berjalan.
  useEffect(() => {
    if (!me || !visitSiap) return
    if (!visit) { hapusSnap(me.id); return }
    if (ctx.siap) simpanSnap({ t: Date.now(), me, visit, products: ctx.products, focus: [...ctx.focusIds], minCo: ctx.minCo, tz, stok: stokH.stok, stokOn: stokH.stokOn })
  }, [me, visitSiap, visit, ctx.siap, ctx.products, ctx.focusIds, ctx.minCo, tz, stokH.stok, stokH.stokOn])

  // Rekap 35 hari. Cara baru: ringkasan dihitung di database. Cadangan jika migrasi 15 belum dijalankan: unduh baris kunjungan (berhalaman) dan hitung di HP.
  useEffect(() => {
    if ((tab !== 'rekap' && tab !== 'profile') || !me) return   // Profile ikut memuat rekap untuk kartu "Hari ini"
    supabase.rpc('rekap_saya', { p_from: startOfDay(tz, 35) }).then(async ({ data, error }) => {
      if (!error && data) return setRk(rapikanRekap(data))
      try { setRk(rekap(await fetchAll((a, b) => supabase.from('visits').select(VSEL).eq('frontliner_id', me.id).gte('checkin_at', startOfDay(tz, 35)).order('checkin_at').range(a, b)))) } catch { setRk({}) }
    })
  }, [tab, me, tz, segarRekap])

  // Tarik ke bawah: lokasi dan seluruh data (jadwal/sistem kunjungan, outlet, kunjungan, stok, rekap) dimuat ulang.
  async function segarkanSemua() {
    buzz(10); getPos()
    if (snap || !navigator.onLine) { say('Tidak ada sinyal. Hanya lokasi yang diperbarui'); return false }
    o.load(true); o.segarkanKunjungan(); stokH.segarkan(); setSegarRekap(n => n + 1)
    await jd.muat()   // terakhir: bila jadwal berubah, daftar outlet otomatis dimuat lagi mengikuti jadwal baru
  }

  // ---- Check-out oleh atasan (34_migration.sql) ----
  const diberitahu = useRef('')
  const cekDitutup = async (id: string) => {
    const { data, error } = await supabase.from('visits').select('checkout_oleh').eq('id', id).maybeSingle()
    if (error || !data?.checkout_oleh || diberitahu.current === id) return false   // error: termasuk migrasi 34 belum dijalankan
    diberitahu.current = id
    setAnim('back'); setVisit(v => (v?.id === id ? null : v)); setQty({})
    await dlg.alert({ title: 'Kunjungan sudah di-check-out', icon: 'info', message: `Di-check-out oleh ${data.checkout_oleh}. Penjualan yang belum terkirim tidak tercatat. Jika tadi ada penjualan, laporkan ke atasan.` })
    return true
  }
  useEffect(() => {
    if (!visit) return
    const cek = () => { if (document.visibilityState === 'visible' && !adaUntuk(visit.id)) cekDitutup(visit.id) }
    cek()
    const t = setInterval(cek, 45000)
    document.addEventListener('visibilitychange', cek)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', cek) }
  }, [visit?.id])   // eslint-disable-line react-hooks/exhaustive-deps

  // ---- Check-in dan check-out ----
  // Frontliner yang dikecualikan MDM boleh tanpa GPS: posisi kosong dan server tidak menerapkan batas 50 m
  const geo = async () => { try { return await fresh() } catch (e) { if (me?.gps_required === false) return null; throw e } }
  const jauh = (e: any, name: string, lat: number | null | undefined, long: number | null | undefined) => {
    const m = /Anda (\d+) m dari outlet/.exec(e?.message || ''); if (!m) return false
    setFar({ name, d: +m[1], lat, long }); return true
  }
  // Check-in satu ketukan untuk outlet di dalam radius (<= 50 m). Dialog konfirmasi hanya untuk outlet yang jauh atau tanpa lokasi.
  // Salah ketuk bisa dibatalkan lewat toast "Batalkan" (kunjungan baru tanpa penjualan dihapus di server).
  async function batalCheckin(id: string) {
    const { error } = await supabase.rpc('batal_checkin', { p_visit: id })
    if (error) return void dlg.alert({ title: 'Check-in tidak bisa dibatalkan', icon: 'alert', tone: 'danger', message: friendly(error, 'Pembatalan hanya bisa beberapa saat setelah check-in dan sebelum ada penjualan.') })
    setToast(''); setToastAksi(null); setAnim('back'); setVisit(null); setQty({}); if (me) await loadVisit(me.id, 'back'); buzz(14); say('Check-in dibatalkan')
  }
  // Mengetuk outlet selalu membuka dialog konfirmasi (nama, alamat, kecamatan, kelurahan + tombol salin untuk aplikasi kantor). Check-in jalan setelah "Check-in" ditekan.
  const masuk = (r: Outlet) => { if (me && !busy) setKonfirmasi(r) }
  async function mulaiCheckin(r: Outlet) {
    if (!me) return
    setKonfirmasi(null)
    setBusy(true); setBusyId(r.id); setErr('')
    try {
      if (muat().length) {   // kunjungan sebelumnya masih mengantre: kirim dulu, karena server hanya mengizinkan satu kunjungan berjalan
        await antrean.kirim()
        if (muat().length) throw new Error('Masih ada kunjungan yang menunggu dikirim. Check-in baru bisa setelah terkirim. Pastikan ada sinyal, lalu coba lagi.')
      }
      const p = await geo(); if (p) setPos({ lat: p.coords.latitude, lng: p.coords.longitude })
      // "Dekat" dinilai dari posisi segar barusan (bukan posisi saat halaman dibuka, yang bisa sudah jauh tertinggal); tanpa posisi segar, pakai yang terakhir
      const ref = p ? { lat: p.coords.latitude, lng: p.coords.longitude } : pos
      const dekat = ref != null && r.lat != null && r.long != null && meters(ref.lat, ref.lng, r.lat, r.long) <= 50
      const { data: vid, error } = await supabase.rpc('checkin', { p_outlet: r.id, ...payload(p) }); if (error) throw error
      setQty({}); await tutupSapuan(); await loadVisit(me.id, 'fwd'); bukaSapuan(); buzz()
      if (dekat && typeof vid === 'string') say(`Check-in di ${r.name}`, { label: 'Batalkan', fn: () => batalCheckin(vid) })
    } catch (e: any) { if (!jauh(e, r.name, r.lat, r.long)) setErr(friendly(e, 'Gagal membaca lokasi')) }
    setBusy(false); setBusyId(null)
  }
  const selesai = (baru: Struk | null, pesan: string) => {
    if (baru && cetakOn) { simpanTerakhir(baru); setTerakhir(baru); if (pref.tanya) setStruk(baru) }   // cetak dimatikan MDM: struk tidak disimpan dan tidak ditawarkan
    say(pesan)
    tutupSapuan().then(() => { setAnim('back'); setVisit(null); setQty({}); bukaSapuan() })
  }
  async function keluar() {
    if (!visit || !me) return
    const sisa = sisaDetik(visit.checkin_at, ctx.minCo)
    if (sisa > 0) { setErr(`Check-out baru bisa dilakukan ${ctx.minCo} menit setelah check-in. Tunggu ${mmss(sisa)} lagi.`); return }
    // Struk disusun sekarang, selagi daftar produk dan jumlahnya masih ada (keadaan direset setelah check-out)
    const baru = susunStruk({ judul: pref.judul, footer: pref.footer, visit, me, produk: ctx.products, qty, tz, cabang: cabangAlamat })
    const items = ctx.products.filter(x => qty[x.id] > 0).map(x => ({ product_id: x.id, qty: qty[x.id] }))
    const at = new Date().toISOString()   // waktu check-out sebenarnya (dipakai jika harus diantrekan)
    setBusy(true); setErr('')
    let p: GeolocationPosition | null = null, tahap: 'gps' | 'kirim' = 'gps'
    try {
      if (items.length) p = await geo()
      tahap = 'kirim'
      if (items.length) { const { error } = await supabase.rpc('save_sales', { p_visit: visit.id, p_items: items, ...payload(p) }); if (error) throw error }
      const { error } = await supabase.rpc('checkout', { p_visit: visit.id }); if (error) throw error
      try { localStorage.removeItem(draftKey(visit.id)) } catch { /* abaikan */ }
      selesai(baru, 'Check-out berhasil')
    } catch (e: any) {
      if (/Kunjungan tidak aktif/i.test(e?.message || '') && await cekDitutup(visit.id)) { setBusy(false); return }
      if (tahap === 'kirim' && (galatSementara(e) || !navigator.onLine)) {
        // Sinyal hilang: simpan di HP dan kirim otomatis nanti. Draf tetap disimpan sampai terkirim (jika ditolak, isian bisa dipulihkan).
        antre({ visit_id: visit.id, items, lat: p?.coords.latitude ?? null, lng: p?.coords.longitude ?? null, acc: p?.coords.accuracy ?? null, at, outlet: visit.outlets?.name || '', dibuat: Date.now() })
        hapusSnap(me.id); antrean.segarkan(); selesai(baru, 'Tersimpan di HP. Dikirim otomatis saat sinyal kembali')
      } else if (!jauh(e, visit.outlets?.name || '', visit.outlets?.lat, visit.outlets?.long)) setErr(friendly(e, 'Gagal membaca lokasi'))
    }
    setBusy(false)
  }

  // ---- Tampilan ----
  const stokSum = Object.values(stokH.stok).reduce((a, x) => (x.dibawa > 0 ? { n: a.n + 1, pcs: a.pcs + x.dibawa, sisa: a.sisa + x.dibawa - x.terjual } : a), { n: 0, pcs: 0, sisa: 0 })
  const hariIni = rk ? Number((rk[day(new Date(), tz)] || {}).value || 0) : null   // penjualan hari ini (dari rekap bila sudah dimuat)
  const backRekap = () => { if (sel) { setSub('back'); setSel('') } else { setSub(''); setTab('sell') } }

  if (loadErr) return <div className="gate"><h2>Gagal memuat akun</h2><p className="muted">{loadErr}</p><button onClick={() => location.reload()}>Coba lagi</button></div>
  if (!me) return <OmbakLoader />
  if (gps !== 'ok' && me.gps_required !== false) return (
    <div className="lok">
      <div className="lok-atas"><i aria-hidden="true" /><span className="lok-ic"><Icon name="pin" size={40} /></span></div>
      <div className="lok-isi">
      <h2>Aktifkan Lokasi (GPS)</h2>
      <p className="muted">{gps === 'wait' ? 'Meminta izin lokasi…' : gps === 'nogeo' ? 'Perangkat ini tidak mendukung GPS.'
        : 'TaskPro butuh lokasi Anda untuk menghitung jarak ke outlet. Nyalakan GPS dan izinkan lokasi untuk situs ini di pengaturan browser, lalu coba lagi.'}</p>
      </div>
      <div className="lok-aksi">
      <button onClick={getPos} disabled={lokMuat} aria-busy={lokMuat}>{lokMuat ? 'Mengambil lokasi…' : 'Coba lagi'}</button>
      <button className="ghost" onClick={keluarAkun}><Icon name="logout" size={18} /> Logout</button>
      </div>
    </div>)

  const overlays = <>
    <FarDialog far={far} onClose={() => setFar(null)} />
    {stokOpen && <StokForm focusIds={ctx.focusIds} onClose={() => setStokOpen(false)} onSaved={() => { stokH.segarkan(); say('Stok tersimpan') }} />}
    {toast && <div className="toast" role="status"><Icon name="check" size={18} /> <span>{toast}</span>{toastAksi && <button type="button" className="toast-act" onClick={() => { const f = toastAksi.fn; setToast(''); setToastAksi(null); f() }}>{toastAksi.label}</button>}</div>}
  </>
  const barOffline = snap ? <OfflineBar onMuat={() => location.reload()} /> : null

  if (visit) return (
    <SellScreen visit={visit} tz={tz} anim={anim} produk={ctx.products} siap={ctx.siap} terakhir={ctx.last} fokus={ctx.focusIds} qty={qty} setQty={setQty}
      stok={stokH.stok} enforce={stokH.enforce} stokSiap={stokH.siap} sisaOf={stokH.sisaOf} minCo={ctx.minCo} busy={busy} err={err}
      onKeluar={keluar} onStok={() => setStokOpen(true)} atas={barOffline}>{overlays}</SellScreen>)

  return (
    <div className={`phone ${anim}`}>
      <CheckinDialog outlet={konfirmasi} onBatal={() => setKonfirmasi(null)} onLanjut={mulaiCheckin} />
      {cetakOn && struk && !prefOpen && <ReceiptDialog struk={struk} pref={pref} onClose={() => setStruk(null)} onDone={() => { if (struk) { simpanTerakhir(struk); setTerakhir(struk) } setStruk(null); say('Struk selesai') }} onSettings={() => setPrefOpen(true)} />}
      {cetakOn && prefOpen && <PrinterSettings pref={pref} onChange={setPref} onClose={() => setPrefOpen(false)} onToast={say} />}
      {overlays}
      {tab !== 'sell' && !stokOpen && !prefOpen && !struk && <PullRefresh onRefresh={segarkanSemua} />}
      {tab === 'sell'
        ? <OutletList tz={tz} me={me} rayon={o.rayon} setRayon={o.setRayon} rows={o.rows} loading={o.loading} visited={o.visited} perRayon={o.perRayon} pos={pos} getPos={getPos} lokMuat={lokMuat}
            busy={busy} busyId={busyId} err={err} onMasuk={masuk} onReload={o.load} onToast={say} luring={!!snap}
            jadwal={lihatRayon ? { ...jd.jadwal!, sisir: false, locked: true, minggu: null, hari: null } : jd.jadwal} dariSisir={lihatRayon} onSegarkan={segarkanSemua}
            pilihan={modeSisir && !murni ? <div className="seg pilih-daftar" role="group" aria-label="Pilih daftar outlet">
              <button type="button" className={lihatRayon ? 'on' : ''} aria-pressed={lihatRayon} onClick={() => pilihDaftar('rayon')}>Rayon hari ini</button>
              <button type="button" className={lihatRayon ? '' : 'on'} aria-pressed={!lihatRayon} onClick={() => pilihDaftar('sisir')}>Sisir</button></div> : null}
            bar={<>{barOffline}<OutboxBar n={antrean.n} mengirim={antrean.mengirim} onKirim={antrean.kirim} /></>} />
        : <>
            {tab === 'rekap' && sel && <div className="ph-head light"><Ombak kunci="detail" /><div className="hrow">
              <button className="back" aria-label="Kembali ke daftar tanggal" onClick={backRekap}><Icon name="back" /></button>
              <h3 className="htitle">Detail Harian</h3></div></div>}
            {tab === 'rekap' && !sel && <><div className="ph-head light sambung"><div className="hrow"><div className="ph-judul"><h1>Rekap</h1></div></div></div>
              <div className="bigtitle lengkung" aria-hidden="true"><Ombak kunci="rekap" /></div></>}
            {tab === 'profile' && <><div className="ph-head light sambung"><div className="hrow"><div className="ph-judul"><h1>Profile</h1></div></div></div>
              <div className="bigtitle lengkung" aria-hidden="true"><Ombak kunci="profile" /></div></>}
          </>}
      {tab === 'rekap' && <RekapTab rk={rk} sel={sel} sub={sub} tz={tz} onPick={x => { setSub('fwd'); setSel(x) }} />}
      {tab === 'profile' && <ProfileTab nama={me.nama} userId={me.user_id} stokSum={stokSum} rayonHariIni={jd.jadwal?.sisir ? 'Sisir' : jd.jadwal?.rayon?.length ? ringkasRayon(jd.jadwal.rayon) : null} kunjunganHariIni={o.visited.size} penjualanHariIni={hariIni} onStok={() => setStokOpen(true)} onLogout={keluarAkun} onPasang={pasangApp} cetak={cetakOn} onPrinter={() => setPrefOpen(true)}
        onReprint={() => { const s = muatTerakhir(); if (s) setStruk({ ...s, cabang: s.cabang || cabangAlamat || undefined, cetakan: (s.cetakan || 1) + 1 }) }}   // cetak ulang: "Cetakan ke 2", dst.
        printerInfo={`${pref.metode === 'bt' ? 'Printer Bluetooth' : pref.metode === 'rawbt' ? 'RawBT' : 'Dialog cetak sistem'} · ${pref.lebar === 32 ? '58' : '80'} mm`}
        strukInfo={terakhir ? `${terakhir.outlet} · ${terakhir.waktu}` : null} />}
      <div className="tabbar">
        <button className={tab === 'profile' ? 'on' : ''} onClick={() => setTab('profile')}><span className="pill"><Icon name="user" /></span>Profile</button>
        <button className={tab === 'sell' ? 'on' : ''} onClick={() => setTab('sell')}><span className="pill"><Icon name="basket" /></span>Input</button>
        <button className={tab === 'rekap' ? 'on' : ''} onClick={() => { setTab('rekap'); setSel('') }}><span className="pill"><Icon name="list" /></span>Rekap</button></div>
    </div>)
}
