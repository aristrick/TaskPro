'use client'
import { useCallback, useEffect, useState } from 'react'
import { useDialog } from './Dialog'
import { supabase } from '../lib/supabase'
import { friendly } from '../lib/friendly'

type Cab = { id: string; kode: string; nama: string; sistem_kunjungan: 'RAYON' | 'RAYON_SISIR' | 'SISIR' }
type Sistem = Cab['sistem_kunjungan']
const PILIHAN = ['RAYON', 'RAYON_SISIR', 'SISIR'] as const
const label = (s: Sistem) => ({ RAYON: 'Rayon', RAYON_SISIR: 'Rayon + Sisir', SISIR: 'Sisir' })[s]
const KET: Record<Sistem, string> = {
  RAYON: 'Daftar di HP kembali per rayon. Outlet tanpa rayon perlu diberi rayon agar tampil.',
  RAYON_SISIR: 'Di HP ada pilihan Rayon hari ini dan daftar harian Sisir.',
  SISIR: 'Di HP hanya ada daftar harian Sisir. Outlet rayon tidak tampil; Outlet lama hanya berisi outlet buatan sistem Sisir.',
}

// Saklar MDM: sistem kunjungan per cabang (migrasi 46).
export default function SistemKunjungan() {
  const dlg = useDialog()
  const [cabang, setCabang] = useState<Cab[] | null>(null), [galat, setGalat] = useState(''), [sibuk, setSibuk] = useState(false)
  const muat = useCallback(async () => {
    const { data, error } = await supabase.from('cabang').select('id,kode,nama,sistem_kunjungan').order('kode')
    if (error) return setGalat(/sistem_kunjungan/.test(error.message) ? 'Belum aktif. Jalankan 46_migration.sql di Supabase SQL Editor, lalu muat ulang.' : friendly(error))
    setGalat(''); setCabang(data as Cab[])
  }, [])
  useEffect(() => { muat() }, [muat])

  async function atur(c: Cab | null, sistem: Sistem) {
    if (!(await dlg.confirm({ title: `Pakai sistem ${label(sistem)}?`, okText: 'Terapkan', icon: 'list',
      message: <>Berlaku untuk <b>{c ? `cabang ${c.kode} ${c.nama}` : 'semua cabang'}</b>. {KET[sistem]}</> }))) return
    setSibuk(true)
    const { error } = await supabase.rpc('sistem_kunjungan_set', { p_cabang: c?.id ?? null, p_sistem: sistem })
    setSibuk(false)
    if (error) return void dlg.alert({ title: 'Gagal menyimpan', message: friendly(error), tone: 'danger', icon: 'close' })
    await muat()
  }
  const tombol = (c: Cab | null) => <div className="seg" role="group" aria-label={`Sistem kunjungan ${c ? c.nama : 'semua cabang'}`}>
    {PILIHAN.map(s => {
      const on = c ? c.sistem_kunjungan === s : !!cabang?.length && cabang.every(x => x.sistem_kunjungan === s)
      return <button key={s} type="button" className={on ? 'on' : ''} aria-pressed={on} disabled={sibuk} onClick={() => !on && atur(c, s)}>{label(s)}</button>
    })}</div>

  return <section className="card" aria-label="Sistem kunjungan">
    <div className="sech-in"><h3>Sistem kunjungan</h3></div>
    <p className="muted" style={{ margin: 0 }}>Rayon: mengikuti rayon R01–R24. Rayon + Sisir: rayon hari ini dan daftar Sisir. Sisir: tanpa rayon, hanya outlet buatan sistem Sisir.</p>
    {galat ? <p className="err" role="alert">{galat}</p> : !cabang ? <div className="skel" style={{ height: 60 }} /> : <>
      {cabang.length > 1 && <div className="siskun-semua"><b>Semua cabang</b>{tombol(null)}</div>}
      <ul className="siskun-list">{cabang.map(c => <li key={c.id}><span className="siskun-kode">{c.kode}</span><span className="siskun-nama">{c.nama}</span>{tombol(c)}</li>)}</ul></>}
  </section>
}
