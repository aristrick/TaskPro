'use client'
import { useEffect, useMemo, useRef, useState } from 'react'
import BottomSheet from '../ui/BottomSheet'
import Icon from '../Icon'
import { SkelRows } from '../Loaders'
import { idOutletRayon } from '../../lib/sisir'
import { supabase } from '../../lib/supabase'
import { friendly } from '../../lib/friendly'
import { useUndo } from '../UndoToast'
import { buzz, fmt, meters, ringkasAlamat } from '../../lib/hp'
import { hariIniDi } from '../../lib/jadwal'
import { kecamatanOutlet, TANPA_KEC } from '../../lib/kalender'
import type { Me, Outlet, Posisi } from '../../lib/types'

const HAL = 40
const TANPA = TANPA_KEC
const kecamatan = (o: Outlet) => kecamatanOutlet(o.district)

// Sistem Sisir: memanggil outlet lama ke daftar hari ini (migrasi 47). Tampilan dan gerakannya sama dengan sheet outlet ganda rayon.
export default function OutletLamaSheet({ murni, me, tz, pos, diDaftar, dikunjungi, rayonHariIni, keluar, onClose, onChanged }: {
  murni: boolean; me: Me; tz: string; pos: Posisi | null; diDaftar: Set<number>; dikunjungi: Set<number>; rayonHariIni: number[]; keluar: string[]; onClose: () => void; onChanged: () => void }) {
  const undo = useUndo()
  const [semua, setSemua] = useState<Outlet[] | null>(null)
  const [awal] = useState(() => new Set(diDaftar))   // isi daftar saat sheet dibuka, agar baris tidak lenyap sebelum animasinya selesai
  const [sudah, setSudah] = useState<Outlet[]>([])   // dipanggil hari ini
  const [masuk, setMasuk] = useState<Set<number>>(new Set()), [lenyap, setLenyap] = useState<Set<number>>(new Set())
  const [tab, setTab] = useState<'cari' | 'sudah'>('cari')
  const [q, setQ] = useState(''), [kec, setKec] = useState(''), [buka, setBuka] = useState(false), [batas, setBatas] = useState(HAL)
  const [err, setErr] = useState(''), [sibuk, setSibuk] = useState<number | null>(null)
  const jeda = useRef(new Map<number, ReturnType<typeof setTimeout>>())

  useEffect(() => {
    let batal = false
    ;(async () => {
      let all: Outlet[] = []
      for (let f = 0; ; f += 1000) {
        const { data, error } = await supabase.from('outlets').select('*').eq('kode_md', me.user_id).eq('status', 'AKTIF').order('id').range(f, f + 999)
        if (error) { setErr(friendly(error, 'Gagal memuat outlet.')); break }
        all = all.concat((data || []) as Outlet[]); if (!data || data.length < 1000) break
      }
      const { data: kl } = await supabase.from('outlet_clone').select('outlet_id').eq('kode_md', me.user_id)
      const ids = (kl || []).map((x: { outlet_id: number }) => x.outlet_id).filter(id => !all.some(o => o.id === id))
      for (let i = 0; i < ids.length; i += 150) {
        const { data } = await supabase.from('outlets').select('*').eq('status', 'AKTIF').in('id', ids.slice(i, i + 150))
        all = all.concat((data || []) as Outlet[])
      }
      const { data: d } = await supabase.from('daftar_sisir').select('outlet_id').eq('tanggal', hariIniDi(tz))
      const diRayon = await idOutletRayon(me, rayonHariIni)   // outlet rayon hari ini ada di pilihan "Rayon hari ini"
      all = all.filter(o => (!murni || o.sisir_pada) && !diRayon.has(o.id) && !keluar.includes(kecamatan(o)))
      if (batal) return
      const dipanggil = new Set((d || []).map((x: { outlet_id: number }) => x.outlet_id))
      setSemua(all); setSudah(all.filter(o => dipanggil.has(o.id)))
    })()
    const t = jeda.current
    return () => { batal = true; t.forEach(clearTimeout) }
  }, [me.user_id, tz])   // eslint-disable-line react-hooks/exhaustive-deps

  function lipat(id: number, tutup: boolean) {
    clearTimeout(jeda.current.get(id))
    const set = () => setLenyap(s => { const n = new Set(s); if (tutup) n.add(id); else n.delete(id); return n })
    if (tutup) jeda.current.set(id, setTimeout(set, 900)); else set()
  }

  async function ubah(o: Outlet, tambah: boolean) {
    if (sibuk) return
    setSibuk(o.id); setErr('')
    // lingkaran loading ditahan minimal 600 ms agar perubahan tombol sempat terlihat
    const [{ error }] = await Promise.all([
      tambah ? supabase.from('daftar_sisir').insert({ outlet_id: o.id })
        : supabase.from('daftar_sisir').delete().eq('outlet_id', o.id).eq('tanggal', hariIniDi(tz)),
      new Promise(r => setTimeout(r, tambah ? 600 : 0))])
    setSibuk(null)
    if (error && error.code !== '23505') return setErr(/daftar_sisir|PGRST205|42P01/.test(`${error.code} ${error.message}`) ? 'Fitur belum aktif. Admin perlu menjalankan 47_migration.sql.' : friendly(error, 'Gagal menyimpan.'))
    buzz(14)
    setMasuk(s => { const n = new Set(s); if (tambah) n.add(o.id); else n.delete(o.id); return n })
    setSudah(s => { const lain = s.filter(x => x.id !== o.id); return tambah ? [...lain, o] : lain })
    if (tambah) undo.tampil(`${o.name} ditambahkan ke daftar hari ini`, () => ubah(o, false))
    else awal.delete(o.id)   // dilepas: kembali bisa dicari
    lipat(o.id, tambah)
    onChanged()
  }

  const jarak = (o: Outlet) => o.lat == null || !pos ? null : meters(pos.lat, pos.lng, o.lat, o.long as number)
  // yang baru saja ditambahkan tetap di daftar (terlipat) agar animasinya utuh
  const belum = (semua || []).filter(o => masuk.has(o.id) || !awal.has(o.id))
  const daftarKec = useMemo(() => [...new Set((semua || []).map(kecamatan))].sort((a, b) => +(a === TANPA) - +(b === TANPA) || a.localeCompare(b)), [semua])
  const sisa = (k?: string) => belum.filter(o => !masuk.has(o.id) && (!k || kecamatan(o) === k)).length
  const k = q.trim().toLowerCase()
  const hasil = belum.filter(o => (!kec || kecamatan(o) === kec) && (!k || `${o.name} ${o.address} ${o.code || ''} ${o.ext_id || ''}`.toLowerCase().includes(k)))
    .map(o => ({ o, d: jarak(o) })).sort((a, b) => (a.d ?? 1e12) - (b.d ?? 1e12))
  const pilih = (x: string) => { setKec(x); setBuka(false); setBatas(HAL) }

  const bulat = (d: number | null) => <span className="olama-jarak">{d == null ? '?' : fmt(d)}</span>
  const teks = (o: Outlet) => <div className="olain-t">
    <div className="olain-nm"><b>{o.name}</b></div>
    <div className="olain-kode">{kecamatan(o)}</div>
    {ringkasAlamat(o.address) && <div className="addr">{ringkasAlamat(o.address)}</div>}
  </div>

  return <><BottomSheet judul="Outlet lama" onClose={onClose} tombolTutup>
    <div className="olain">
      <div className="olain-ctl">
        <div className="olain-tabs" role="tablist" aria-label="Pilih tampilan">
          <button type="button" role="tab" aria-selected={tab === 'cari'} className={tab === 'cari' ? 'on' : ''} onClick={() => setTab('cari')}>Cari outlet</button>
          <button type="button" role="tab" aria-selected={tab === 'sudah'} className={tab === 'sudah' ? 'on' : ''} onClick={() => setTab('sudah')}>Sudah ditambahkan{sudah.length > 0 && <em className="olain-n">{sudah.length}</em>}</button>
        </div>
        {tab === 'cari' && <>
          <div className="olain-row">
            <label className="searchfield olain-q"><Icon name="search" size={18} />
              <input type="search" aria-label="Cari outlet lama" placeholder="Cari outlet…" value={q} onChange={e => { setQ(e.target.value); setBatas(HAL) }} />
              {q && <button type="button" className="olain-clr" aria-label="Hapus pencarian" onClick={() => setQ('')}><Icon name="close" size={16} /></button>}</label>
            <button type="button" className={`olain-fbtn ${kec || buka ? 'on' : ''}`} aria-expanded={buka} aria-controls="olama-grid" onClick={() => setBuka(v => !v)}>
              <Icon name="filter" size={18} /><span className="olama-kec">{kec || 'Kecamatan'}</span></button>
          </div>
          {buka && <div id="olama-grid" className="olain-grid olama-grid" role="group" aria-label="Pilih kecamatan">
            <button type="button" aria-pressed={!kec} className={`all ${!kec ? 'on' : ''}`} onClick={() => pilih('')}>Semua kecamatan<small>{sisa()} outlet</small></button>
            {daftarKec.map(x => <button key={x} type="button" aria-pressed={kec === x} className={kec === x ? 'on' : ''} onClick={() => pilih(x)}><b>{x}</b><small>{sisa(x)} outlet</small></button>)}
          </div>}
        </>}
      </div>
      <div className="olain-scroll">
        {err && <p className="err" role="alert">{err}</p>}
        {!semua ? <SkelRows n={5} /> : tab === 'cari' ? (!hasil.some(x => !lenyap.has(x.o.id))
          ? <p className="muted olain-kosong">{k || kec ? 'Tidak ada outlet yang cocok.' : murni && !semua.length ? 'Belum ada outlet Sisir. Tambah lewat tombol + lalu Outlet baru.' : 'Semua outlet Anda sudah ada di daftar hari ini.'}</p>
          : <>
            <p className="olain-info" aria-live="polite">{kec || 'Semua kecamatan'} · {sisa(kec)} outlet · terdekat dulu</p>
            <ul className="olain-list" aria-label="Hasil pencarian">{hasil.slice(0, batas).map(({ o, d }) => {
              const ok = masuk.has(o.id)
              return <li key={o.id} className={`lipat ${lenyap.has(o.id) ? 'hilang' : ''}`} inert={lenyap.has(o.id)}><div className="lipat-isi"><div className="olain-baris">
                {bulat(d)}{teks(o)}
                <span className="olain-aksi">
                  <button type="button" className={`olain-act tambah ${ok ? 'selesai' : sibuk === o.id ? 'proses' : ''}`} aria-disabled={ok || !!sibuk} aria-busy={sibuk === o.id}
                    aria-label={ok ? `${o.name} sudah ditambahkan` : `Tambah ${o.name}`} onClick={() => { if (!ok) ubah(o, true) }}>
                    {ok ? <Icon name="check" size={22} /> : sibuk === o.id ? null : <><Icon name="plus" size={16} />Tambah</>}</button>
                </span>
              </div></div></li>
            })}</ul>
            {hasil.length > batas && <div className="olain-more"><button type="button" className="ghost" onClick={() => setBatas(b => b + HAL)}>Muat lebih banyak</button></div>}
          </>)
          : !sudah.length ? <p className="muted olain-kosong">Belum ada outlet lama yang ditambahkan hari ini.</p>
          : <ul className="olain-list" aria-label="Outlet yang sudah ditambahkan">{sudah.map(o => <li key={o.id}>
              {bulat(jarak(o))}{teks(o)}
              {dikunjungi.has(o.id) ? <span className="olain-admin">Dikunjungi</span>
                : <button type="button" className="olain-act undo" disabled={sibuk === o.id} aria-label={`Lepas ${o.name}`} onClick={() => ubah(o, false)}>Lepas</button>}
            </li>)}</ul>}
      </div>
      {tab === 'cari' && masuk.size > 0 && <div className="olain-done"><button type="button" onClick={onClose}>Selesai · {masuk.size} outlet ditambahkan</button></div>}
    </div>
  </BottomSheet>
  <div className={`olain-undo ${tab === 'cari' && masuk.size > 0 ? 'naik' : ''}`}>{undo.node}</div></>
}
