'use client'
import { useEffect, useRef, useState } from 'react'
import Empty from './Empty'
import { SkelRows } from './Loaders'
import { useDialog } from './Dialog'
import { supabase } from '../lib/supabase'
import { dt } from '../lib/rekap'
import { friendly } from '../lib/friendly'
import Pilih from './ui/Pilih'

type Fl = { id: string; user_id: string; nama: string; berjalan: boolean }
type Baris = { id: string; checkin_at: string; checkout_at: string | null; tz: string; outlet: string | null; outlet_code: string | null; checkout_oleh: string | null }
const pesan = (e: { code?: string; message?: string }) => (e.code === 'PGRST202' ? 'Fitur ini belum aktif. Jalankan 34_migration.sql lalu 35_migration.sql di Supabase.' : friendly(e))

// Kunjungan hari ini milik satu frontliner yang dipilih. Daftar dan hak aksesnya ditentukan database (35_migration.sql).
export default function KunjunganBerjalan() {
  const dlg = useDialog()
  const [fls, setFls] = useState<Fl[] | null>(null)
  const [fl, setFl] = useState('')
  const [rows, setRows] = useState<Baris[] | null>(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState('')
  const terpilih = useRef('')   // jawaban yang telat untuk frontliner sebelumnya diabaikan
  async function muatFl() {
    const { data, error } = await supabase.rpc('pantau_frontliner')
    if (error) setErr(pesan(error))
    setFls((data as Fl[] | null) || [])
  }
  async function muat(id: string) {
    terpilih.current = id
    const { data, error } = await supabase.rpc('pantau_kunjungan', { p_fl: id })
    if (terpilih.current !== id) return
    setErr(error ? pesan(error) : '')
    setRows((data as Baris[] | null) || [])
  }
  useEffect(() => { muatFl() }, [])
  const pilih = (id: string) => { setFl(id); setRows(null); setErr(''); muat(id) }
  async function paksa(r: Baris, nama: string) {
    const v = await dlg.form({
      title: 'Yakin checkout paksa?', okText: 'Ya, checkout paksa', tone: 'danger',
      message: <><b>{nama}</b> di <b>{r.outlet || '-'}</b>, check-in {dt(r.checkin_at, r.tz)}. Jam check-out dicatat sekarang dan tidak bisa diurungkan. Penjualan yang belum terkirim dari HP frontliner <b>tidak ikut tersimpan</b>.</>,
      fields: [{ key: 'alasan', label: 'Alasan', value: 'Lupa check-out' }],
      validate: x => (x.alasan.trim().length >= 3 ? null : 'Isi alasan minimal 3 huruf.') })
    if (!v) return
    setBusy(r.id)
    const { error } = await supabase.rpc('checkout_atasan', { p_visit: r.id, p_alasan: v.alasan.trim() })
    setBusy('')
    if (error) await dlg.alert({ title: 'Checkout paksa gagal', message: friendly(error), tone: 'danger', icon: 'alert' })
    await Promise.all([muat(fl), muatFl()])
  }
  if (fls === null) return <SkelRows n={2} />
  const aktif = fls.find(x => x.id === fl)
  const jalan = fls.filter(x => x.berjalan).length
  return <>
    <div style={{ maxWidth: 420, marginBottom: 12 }}>
      <label className="fld"><span className="label">Frontliner</span>
        <Pilih value={fl} onChange={e => pilih(e.target.value)}>
          <option value="" disabled>Pilih frontliner…</option>
          {[true, false].map(b => { const grup = fls.filter(x => x.berjalan === b); return grup.length > 0 && <optgroup key={String(b)} label={b ? 'Sedang berkunjung' : 'Tidak sedang berkunjung'}>
            {grup.map(x => <option key={x.id} value={x.id}>{x.nama} ({x.user_id})</option>)}</optgroup> })}
        </Pilih></label>
      <p className="muted">{jalan} frontliner belum check-out.</p>
    </div>
    {err ? <p className="err" role="alert">{err}</p>
      : !aktif ? <Empty icon="users" title="Pilih frontliner">Kunjungan hari ini tampil setelah frontliner dipilih.</Empty>
      : <>
        <div className="row"><b>{aktif.nama}</b><span className="muted">{aktif.user_id}</span><button className="ghost small" onClick={() => { muat(fl); muatFl() }}>Muat ulang</button></div>
        {rows === null ? <SkelRows n={4} /> : !rows.length ? <Empty icon="store" title="Belum ada kunjungan hari ini">Frontliner ini belum check-in.</Empty>
          : <div className="scroll"><table className="rc"><thead><tr><th>Outlet</th><th>Check-in</th><th>Check-out</th><th><span className="sr-only">Aksi</span></th></tr></thead>
            <tbody>{rows.map(r => <tr key={r.id}>
              <td>{r.outlet || '-'}<div className="muted" style={{ fontSize: 12 }}>{r.outlet_code}</div></td>
              <td>{dt(r.checkin_at, r.tz)}</td>
              <td>{r.checkout_at ? <>{dt(r.checkout_at, r.tz)}{r.checkout_oleh && <div className="muted" style={{ fontSize: 12 }}>Paksa oleh {r.checkout_oleh}</div>}</> : <span className="chip warnchip">Berjalan</span>}</td>
              <td className="td-aksi">{!r.checkout_at && <button className="danger small" disabled={!!busy} aria-busy={busy === r.id} onClick={() => paksa(r, aktif.nama)}>Checkout paksa</button>}</td></tr>)}</tbody></table></div>}
      </>}
  </>
}
