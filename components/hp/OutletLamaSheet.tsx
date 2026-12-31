'use client'
import { useEffect, useState } from 'react'
import BottomSheet from '../ui/BottomSheet'
import { SkelRows } from '../Loaders'
import { supabase } from '../../lib/supabase'
import { friendly } from '../../lib/friendly'
import { fmt, meters, ringkasAlamat } from '../../lib/hp'
import { hariIniDi } from '../../lib/jadwal'
import type { Me, Outlet, Posisi } from '../../lib/types'

// Sistem Sisir: memanggil outlet lama ke daftar hari ini (migrasi 47). Terdekat dulu; bisa dicari nama atau alamat.
export default function OutletLamaSheet({ me, tz, pos, diDaftar, onClose, onChanged }: {
  me: Me; tz: string; pos: Posisi | null; diDaftar: Set<number>; onClose: () => void; onChanged: () => void }) {
  const [semua, setSemua] = useState<Outlet[] | null>(null)
  const [dipilih, setDipilih] = useState<Set<number>>(new Set())
  const [q, setQ] = useState(''), [err, setErr] = useState(''), [sibuk, setSibuk] = useState(0)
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
      if (!batal) setSemua(all)
    })()
    return () => { batal = true }
  }, [me.user_id])

  async function ubah(id: number, tambah: boolean) {
    if (sibuk) return
    setSibuk(id); setErr('')
    const { error } = tambah
      ? await supabase.from('daftar_sisir').insert({ outlet_id: id })
      : await supabase.from('daftar_sisir').delete().eq('outlet_id', id).eq('tanggal', hariIniDi(tz))
    setSibuk(0)
    if (error && error.code !== '23505') return setErr(/daftar_sisir|PGRST205|42P01/.test(`${error.code} ${error.message}`) ? 'Fitur belum aktif. Admin perlu menjalankan 47_migration.sql.' : friendly(error, 'Gagal menyimpan.'))
    setDipilih(s => { const n = new Set(s); if (tambah) n.add(id); else n.delete(id); return n })
    onChanged()
  }

  const k = q.trim().toLowerCase()
  const hasil = (semua || []).filter(o => (dipilih.has(o.id) || !diDaftar.has(o.id)) && (!k || `${o.name} ${o.address} ${o.district || ''}`.toLowerCase().includes(k)))
    .map(o => ({ o, d: o.lat == null || !pos ? null : meters(pos.lat, pos.lng, o.lat, o.long as number) }))
    .sort((a, b) => (a.d ?? 1e12) - (b.d ?? 1e12))

  return <BottomSheet judul="Outlet lama" onClose={onClose} tombolTutup>
    <div style={{ padding: '0 16px 16px', overflowY: 'auto', maxHeight: '70vh' }}>
      <input type="search" aria-label="Cari outlet lama" placeholder="Cari nama atau alamat…" value={q} onChange={e => setQ(e.target.value)} />
      {err && <p className="err" role="alert">{err}</p>}
      {!semua ? <SkelRows n={5} /> : !hasil.length ? <p className="muted">Tidak ada outlet yang cocok.</p> : hasil.slice(0, 50).map(({ o, d }) =>
        <div key={o.id} className="item">
          <div className="dist">{d == null ? '?' : fmt(d)}</div>
          <div className="grow"><b className="oname">{o.name}</b><div className="addr">{ringkasAlamat(o.address)}</div></div>
          <button type="button" className={dipilih.has(o.id) ? 'ghost' : ''} disabled={sibuk === o.id} onClick={() => ubah(o.id, !dipilih.has(o.id))}>{dipilih.has(o.id) ? 'Batal' : 'Tambah'}</button>
        </div>)}
      {hasil.length > 50 && <p className="muted">Menampilkan 50 dari {hasil.length}. Gunakan pencarian.</p>}
    </div>
  </BottomSheet>
}
