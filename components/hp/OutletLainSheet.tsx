'use client'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import BottomSheet from '../ui/BottomSheet'
import Icon from '../Icon'
import RayonBulat from '../RayonBulat'
import { SkelRows, Spinner } from '../Loaders'
import { supabase } from '../../lib/supabase'
import { friendly } from '../../lib/friendly'
import { useDialog } from '../Dialog'
import { useUndo } from '../UndoToast'
import { buzz, ringkasAlamat } from '../../lib/hp'
import { gabungRayon, kodeRayon, ronaRayon } from '../../lib/jadwal'
import type { Me } from '../../lib/types'

type Baris = { id: number; name: string; address: string; code: string | null; rayon: number | null; outlet_rayon_tambahan?: { rayon: number }[] | null }
type Saya = { outlet_id: number; created_by: string | null; outlets: Baris | null }
const HAL = 40   // jumlah outlet per halaman. Halaman berikutnya dimuat otomatis saat daftar digulir ke bawah, jadi semua outlet rayon bisa dijangkau.

// Memasukkan outlet milik frontliner yang berada di rayon lain ke rayon yang sedang dibuka (mis. karena ada pesanan, perlu dikunjungi lagi).
// Outlet tetap SATU outlet (Outlet ID dan riwayatnya sama); ia hanya ikut tampil di rayon ini dan diberi tanda "Ganda" di daftar.
// Susunan: judul + tombol X dan kontrol (tab, cari, rayon asal) tetap di atas; hanya daftar yang menggulir, dan daftar dimuat bertahap tanpa batas jumlah.
// `targets`: rayon tujuan yang boleh dipilih (rayon yang dibuka, atau rayon jadwal hari ini jika jadwal dikunci). Aturannya dijaga juga di database.
export default function OutletLainSheet({ me, targets, onClose, onChanged, onToast }: {
  me: Me; targets: number[]; onClose: () => void; onChanged: () => void; onToast: (t: string) => void }) {
  const dlg = useDialog()
  const undo = useUndo()   // popup "Urungkan" setelah menambah, hilang sendiri setelah 8 detik
  const [target, setTarget] = useState(targets[0])
  const [tab, setTab] = useState<'cari' | 'sudah'>('cari')
  const [q, setQ] = useState('')
  const [sumber, setSumber] = useState(0)                      // 0 = semua rayon; selain itu = hanya outlet dari rayon utama ini
  const [bukaRayon, setBukaRayon] = useState(false)            // panel pilihan rayon asal (kisi) terbuka
  const [jumlah, setJumlah] = useState<Record<number, number>>({})   // jumlah outlet aktif per rayon utama, untuk kisi pilihan rayon
  const [hasil, setHasil] = useState<Baris[]>([])
  const [muat, setMuat] = useState(true)                        // memuat halaman pertama
  const [lagi, setLagi] = useState(false)                       // memuat halaman berikutnya
  const [habis, setHabis] = useState(false)                     // semua halaman sudah dimuat
  const [gagal, setGagal] = useState(false)                     // pemuatan terakhir gagal: berhenti otomatis, tawarkan "Coba lagi"
  const [sudah, setSudah] = useState<Saya[]>([])
  const [masuk, setMasuk] = useState<Set<number>>(new Set())   // outlet yang ditambahkan selama sheet ini terbuka
  const [lenyap, setLenyap] = useState<Set<number>>(new Set())   // baris yang sudah dilipat (hilang) setelah centang tampil
  const jeda = useRef(new Map<number, ReturnType<typeof setTimeout>>())
  const terbaru = useRef({ hasil: [] as Baris[], muatUlang: () => {} })   // dibaca popup Urungkan, yang bisa diketuk setelah daftar berubah
  const [sibuk, setSibuk] = useState<number | null>(null)
  const [err, setErr] = useState('')
  const nomor = useRef(0), geser = useRef(0), memuat = useRef(false)
  const gulir = useRef<HTMLDivElement>(null), ujung = useRef<HTMLDivElement>(null)

  // Jumlah outlet per rayon (satu kali, kolom ringan): rayon yang tidak punya outlet tidak ditampilkan sebagai pilihan.
  useEffect(() => {
    let batal = false
    ;(async () => {
      const c: Record<number, number> = {}
      for (let f = 0; ; f += 1000) {
        const { data, error } = await supabase.from('outlets').select('rayon').eq('kode_md', me.user_id).eq('status', 'AKTIF').order('id').range(f, f + 999)
        if (error) return
        for (const o of (data || []) as { rayon: number | null }[]) if (o.rayon) c[o.rayon] = (c[o.rayon] || 0) + 1
        if (!data || data.length < 1000) break
      }
      if (!batal) setJumlah(c)
    })()
    return () => { batal = true }
  }, [me.user_id])
  const rayonAda = useMemo(() => Object.entries(jumlah).map(([r, n]) => [Number(r), n] as const).filter(([r]) => r !== target).sort((a, b) => a[0] - b[0]), [jumlah, target])
  const totalSemua = useMemo(() => rayonAda.reduce((s, [, n]) => s + n, 0), [rayonAda])

  // Pencarian ke server per halaman (nama, kode outlet, atau Outlet ID, dan rayon asal bila dipilih). Urutan nama lalu id agar halaman tidak saling tumpang tindih.
  // Outlet yang sudah ada di rayon tujuan disembunyikan; posisi halaman dihitung dari baris mentah, bukan dari yang tampil.
  const ambil = useCallback(async (awal: boolean) => {
    const no = ++nomor.current
    memuat.current = true
    if (awal) { geser.current = 0; setMuat(true); setHabis(false); gulir.current?.scrollTo({ top: 0 }) } else setLagi(true)
    setGagal(false)
    const k = q.replace(/[,()%*\\]/g, ' ').trim()
    let req = supabase.from('outlets').select('id,name,address,code,rayon,outlet_rayon_tambahan(rayon)').eq('kode_md', me.user_id).eq('status', 'AKTIF').neq('rayon', target)
      .order('name').order('id').range(geser.current, geser.current + HAL - 1)
    if (sumber) req = req.eq('rayon', sumber)
    if (k) req = req.or(`name.ilike.%${k}%,code.ilike.%${k}%,ext_id.ilike.%${k}%`)
    const { data, error } = await req
    if (no !== nomor.current) return   // sudah digantikan permintaan yang lebih baru
    memuat.current = false
    if (error) { setErr(friendly(error, 'Pencarian gagal. Pastikan ada sinyal.')); setGagal(true); setMuat(false); setLagi(false); return }
    setErr('')
    const baris = (data || []) as unknown as Baris[]
    geser.current += baris.length
    setHabis(baris.length < HAL)
    const layak = baris.filter(o => !gabungRayon(o.rayon, o.outlet_rayon_tambahan).includes(target))
    setHasil(p => awal ? layak : [...p, ...layak.filter(o => !p.some(x => x.id === o.id))])
    setMuat(false); setLagi(false)
  }, [q, sumber, target, me.user_id])

  useEffect(() => {
    if (tab !== 'cari') return
    const t = setTimeout(() => ambil(true), q ? 300 : 0)
    return () => clearTimeout(t)
  }, [ambil, tab, q])

  // Gulir tak terbatas: saat ujung daftar mendekati layar, muat halaman berikutnya.
  useEffect(() => {
    const el = ujung.current, root = gulir.current
    if (!el || !root || tab !== 'cari' || muat || lagi || habis || gagal) return
    const io = new IntersectionObserver(e => { if (e[0].isIntersecting && !memuat.current) ambil(false) }, { root, rootMargin: '320px' })
    io.observe(el)
    return () => io.disconnect()
  }, [tab, muat, lagi, habis, gagal, hasil.length, ambil])

  useEffect(() => { terbaru.current = { hasil, muatUlang: () => ambil(true) } }, [hasil, ambil])

  // Setelah ditambahkan: centang tampil sebentar, lalu baris melipat. Saat diurungkan baris terbuka lagi.
  function lipat(id: number, tutup: boolean) {
    clearTimeout(jeda.current.get(id))
    const set = () => setLenyap(s => { const n = new Set(s); if (tutup) n.add(id); else n.delete(id); return n })
    if (tutup) jeda.current.set(id, setTimeout(set, 900)); else set()
  }

  const muatSudah = useCallback(async () => {
    const { data } = await supabase.from('outlet_rayon_tambahan').select('outlet_id,created_by,outlets(id,name,address,code,rayon,outlet_rayon_tambahan(rayon))').eq('rayon', target)
    setSudah(((data || []) as unknown as Saya[]).sort((a, b) => (a.outlets?.name || '').localeCompare(b.outlets?.name || '')))
  }, [target])
  useEffect(() => { muatSudah() }, [muatSudah])

  async function ubah(id: number, tambah: boolean, langsung = false) {   // langsung = dari popup Urungkan, tanpa dialog konfirmasi
    if (sibuk) return
    if (!tambah) {
      const nama = sudah.find(x => x.outlet_id === id)?.outlets?.name
      if (!langsung && !(await dlg.confirm({ title: 'Lepas outlet dari rayon?', tone: 'danger', okText: 'Lepas', icon: 'minus',
        message: <>{nama ? <b>{nama}</b> : 'Outlet ini'} tidak lagi ditampilkan di <b>{kodeRayon(target)}</b>. Outlet tetap ada di rayon asalnya.</> }))) return
    }
    setSibuk(id); setErr('')
    // Saat menambah, lingkaran loading ditahan minimal 600 ms agar perubahan tombol sempat terlihat.
    const [{ error }] = await Promise.all([supabase.rpc(tambah ? 'outlet_rayon_tambah' : 'outlet_rayon_lepas', { p_outlets: [id], p_rayon: target }), new Promise(r => setTimeout(r, tambah ? 600 : 0))])
    setSibuk(null)
    if (error) return void setErr(/PGRST202|outlet_rayon/.test(`${error.code} ${error.message}`) && !/Jadwal dikunci|berwenang/.test(error.message) ? 'Fitur outlet ganda belum aktif. Hubungi admin untuk menjalankan migrasi 24.' : friendly(error, 'Gagal menyimpan.'))
    buzz(14)
    setMasuk(s => { const n = new Set(s); if (tambah) n.add(id); else n.delete(id); return n })
    if (tambah) undo.tampil(`${hasil.find(o => o.id === id)?.name || 'Outlet'} ditambahkan ke ${kodeRayon(target)}`, () => ubah(id, false, true))
    else onToast(`Dilepas dari ${kodeRayon(target)}`)
    lipat(id, tambah)
    // daftar sempat dimuat ulang (cari/saring berubah) sehingga barisnya sudah tidak ada: muat lagi agar muncul kembali
    if (!tambah && !terbaru.current.hasil.some(o => o.id === id)) terbaru.current.muatUlang()
    onChanged()
    muatSudah()
  }
  const gantiTujuan = (r: number) => { setTarget(r); if (sumber === r) setSumber(0); setMasuk(new Set()); setLenyap(new Set()) }
  const pilihSumber = (r: number) => { setSumber(r); setBukaRayon(false) }

  return <><BottomSheet judul="Outlet dari rayon lain" onClose={onClose} tombolTutup>
    <div className="olain">
      <div className="olain-ctl">
        {targets.length > 1 && <div className="olain-target" role="group" aria-label="Rayon tujuan"><span>Tujuan</span>{targets.map(r =>
          <button key={r} type="button" aria-pressed={r === target} className={r === target ? 'on' : ''} onClick={() => gantiTujuan(r)}>{kodeRayon(r)}</button>)}</div>}
        <div className="olain-tabs" role="tablist" aria-label="Pilih tampilan">
          <button type="button" role="tab" aria-selected={tab === 'cari'} className={tab === 'cari' ? 'on' : ''} onClick={() => setTab('cari')}>Cari outlet</button>
          <button type="button" role="tab" aria-selected={tab === 'sudah'} className={tab === 'sudah' ? 'on' : ''} onClick={() => setTab('sudah')}>Sudah ditambahkan{sudah.length > 0 && <em className="olain-n">{sudah.length}</em>}</button>
        </div>
        {tab === 'cari' && <>
          <div className="olain-row">
            <label className="searchfield olain-q"><Icon name="search" size={18} />
              <input type="search" aria-label="Cari outlet dari rayon lain" placeholder="Cari nama atau kode outlet…" value={q} onChange={e => setQ(e.target.value)} />
              {q && <button type="button" className="olain-clr" aria-label="Hapus pencarian" onClick={() => setQ('')}><Icon name="close" size={16} /></button>}</label>
            {rayonAda.length > 0 && <button type="button" className={`olain-fbtn ${sumber || bukaRayon ? 'on' : ''}`} aria-expanded={bukaRayon} aria-controls="olain-grid"
              aria-label={sumber ? `Rayon asal ${kodeRayon(sumber)}. Ubah pilihan` : 'Pilih rayon asal'} onClick={() => setBukaRayon(v => !v)}>
              <Icon name="filter" size={18} />{sumber ? kodeRayon(sumber) : 'Rayon'}</button>}
          </div>
          {bukaRayon && <div id="olain-grid" className="olain-grid" role="group" aria-label="Ambil dari rayon">
            <button type="button" aria-pressed={!sumber} className={`all ${!sumber ? 'on' : ''}`} onClick={() => pilihSumber(0)}>Semua rayon<small>{totalSemua} outlet</small></button>
            {rayonAda.map(([r, n]) => <button key={r} type="button" aria-pressed={sumber === r} className={sumber === r ? 'on' : ''} style={{ ['--rh' as string]: ronaRayon(r) }}
              aria-label={`${kodeRayon(r)}, ${n} outlet`} onClick={() => pilihSumber(r)}><b><i aria-hidden="true" />{kodeRayon(r)}</b><small>{n}</small></button>)}</div>}
        </>}
      </div>
      <div className="olain-scroll" ref={gulir}>
        {err && <p className="err" role="alert">{err}{gagal && <> <button type="button" className="olain-retry" onClick={() => ambil(hasil.length === 0)}>Coba lagi</button></>}</p>}
        {tab === 'cari' && (muat ? <SkelRows n={5} /> : hasil.length === 0 && !gagal
          ? <p className="muted olain-kosong">{q.trim() || sumber ? `Tidak ada outlet yang cocok${sumber ? ` di ${kodeRayon(sumber)}` : ''}.` : `Semua outlet Anda sudah ada di ${kodeRayon(target)}.`}</p>
          : <>
            <p className="olain-info" aria-live="polite">{sumber ? `Outlet ${kodeRayon(sumber)}` : 'Semua rayon'} · {hasil.filter(o => !lenyap.has(o.id)).length}{habis ? '' : '+'} outlet</p>
            <ul className="olain-list" aria-label="Hasil pencarian">{hasil.map(o => {
              const ok = masuk.has(o.id), rs = gabungRayon(o.rayon, o.outlet_rayon_tambahan)
              return <li key={o.id} className={`lipat ${lenyap.has(o.id) ? 'hilang' : ''}`} inert={lenyap.has(o.id)}><div className="lipat-isi"><div className="olain-baris">
                {o.rayon && <span className="olain-asal" role="img" aria-label={`Rayon asal ${kodeRayon(o.rayon)}`}><b>{kodeRayon(o.rayon)}</b></span>}
                <div className="olain-t">
                  <div className="olain-nm"><b>{o.name}</b><RayonBulat rayons={rs} utama={o.rayon} /></div>
                  {o.code && <div className="olain-kode">{o.code}</div>}
                  {ringkasAlamat(o.address) && <div className="addr">{ringkasAlamat(o.address)}</div>}
                  </div>
                <span className="olain-aksi">
                  <button type="button" className={`olain-act tambah ${ok ? 'selesai' : sibuk === o.id ? 'proses' : ''}`} aria-disabled={ok || !!sibuk} aria-busy={sibuk === o.id}
                    aria-label={ok ? `${o.name} sudah ditambahkan ke ${kodeRayon(target)}` : `Tambah ${o.name} ke ${kodeRayon(target)}`} onClick={() => { if (!ok) ubah(o.id, true) }}>
                    {ok ? <Icon name="check" size={22} /> : sibuk === o.id ? null : <><Icon name="plus" size={16} />Tambah</>}</button>
                </span>
              </div></div></li>
            })}</ul>
            <div ref={ujung} className="olain-more">
              {lagi ? <><Spinner size={18} /><span>Memuat outlet berikutnya…</span></>
                : gagal ? null
                : habis ? <span>Semua outlet sudah ditampilkan</span>
                : <button type="button" className="ghost" onClick={() => ambil(false)}>Muat lebih banyak</button>}
            </div>
          </>)}
        {tab === 'sudah' && (sudah.length === 0
          ? <p className="muted olain-kosong">Belum ada outlet dari rayon lain di {kodeRayon(target)}.</p>
          : <ul className="olain-list" aria-label="Outlet yang sudah ditambahkan">{sudah.map(x => {
              const o = x.outlets; if (!o) return null
              const mine = x.created_by === me.id
              return <li key={x.outlet_id}>
                {o.rayon && <span className="olain-asal" role="img" aria-label={`Rayon asal ${kodeRayon(o.rayon)}`}><b>{kodeRayon(o.rayon)}</b></span>}
                <div className="olain-t">
                  <div className="olain-nm"><b>{o.name}</b><RayonBulat rayons={gabungRayon(o.rayon, o.outlet_rayon_tambahan)} utama={o.rayon} /></div>
                  {o.code && <div className="olain-kode">{o.code}</div>}
                  {ringkasAlamat(o.address) && <div className="addr">{ringkasAlamat(o.address)}</div>}</div>
                {mine ? <button type="button" className="olain-act undo" disabled={sibuk === o.id} aria-label={`Lepas ${o.name} dari ${kodeRayon(target)}`} onClick={() => ubah(o.id, false)}>Lepas</button>
                  : <span className="olain-admin" title="Ditambahkan oleh admin, hanya admin yang bisa melepas">Dari admin</span>}
              </li>
            })}</ul>)}
      </div>
      {tab === 'cari' && masuk.size > 0 && <div className="olain-done"><button type="button" onClick={onClose}>Selesai · {masuk.size} outlet ditambahkan</button></div>}
    </div>
  </BottomSheet>
  <div className={`olain-undo ${tab === 'cari' && masuk.size > 0 ? 'naik' : ''}`}>{undo.node}</div></>
}
