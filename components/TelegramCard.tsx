'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import { friendly } from '../lib/friendly'
import { useDialog } from './Dialog'
import { SettingRow } from './Switch'
import Icon from './Icon'

type Akun = { chat_id: number; tg_username: string | null; notif: Record<string, boolean> }
const BOT = (process.env.NEXT_PUBLIC_TELEGRAM_BOT || '').replace(/^@/, '')

// Menghubungkan akun ini ke bot Telegram, dan mengatur jenis notifikasi. Hanya untuk akun non-frontliner (halaman ini memang tidak untuk frontliner).
export default function TelegramCard({ role }: { role: string }) {
  const dlg = useDialog()
  const [akun, setAkun] = useState<Akun | null | undefined>(undefined)   // undefined = memuat, null = belum terhubung
  const [migrasi, setMigrasi] = useState(false)
  const [kode, setKode] = useState(''), [kerja, setKerja] = useState(false)
  const [tautan, setTautan] = useState(''), [menunggu, setMenunggu] = useState(false)
  const timer = useRef<ReturnType<typeof setInterval> | undefined>(undefined)

  const muat = useCallback(async () => {
    const { data, error } = await supabase.from('telegram_akun').select('chat_id,tg_username,notif').maybeSingle()
    if (error) { if (/telegram_akun/.test(error.message)) setMigrasi(true); setAkun(null); return null }
    setAkun((data as Akun) ?? null)
    return data
  }, [])
  useEffect(() => { void muat() }, [muat])
  // Saklar bisa diubah dari Telegram: baca ulang saat halaman ini dibuka kembali.
  useEffect(() => { const f = () => { if (!document.hidden) void muat() }; document.addEventListener('visibilitychange', f); return () => document.removeEventListener('visibilitychange', f) }, [muat])
  useEffect(() => () => clearInterval(timer.current), [])

  const gagal = (title: string, e: unknown) => dlg.alert({ title, message: friendly(e), tone: 'danger', icon: 'close' })

  // Jalur aplikasi: tautan t.me/<bot>?start=<kode>. Menekan Start di Telegram langsung menghubungkan; layar ini memeriksa tiap 3 detik.
  async function buatTautan() {
    setKerja(true)
    const { data, error } = await supabase.rpc('telegram_kode_buat')
    setKerja(false)
    if (error) return void gagal('Gagal membuat tautan', error)
    setTautan(`https://t.me/${BOT}?start=${data}`); setMenunggu(true)
    clearInterval(timer.current)
    let n = 0
    timer.current = setInterval(async () => {
      n++
      if ((await muat()) || n > 200) { clearInterval(timer.current); setMenunggu(false); setTautan('') }
    }, 3000)
  }

  // Jalur bot: /daftar <ID> di Telegram memberi kode 6 angka; kode hanya sah bila dimasukkan oleh akun yang sedang login.
  async function hubungkan() {
    setKerja(true)
    const { error } = await supabase.rpc('telegram_hubungkan', { p_kode: kode.trim() })
    setKerja(false)
    if (error) return void gagal('Belum berhasil', error)
    setKode(''); setTautan(''); setMenunggu(false); clearInterval(timer.current); await muat()
  }

  async function ubahNotif(jenis: 'report' | 'backtrack' | 'audit', v: boolean) {
    if (!akun) return
    const lama = akun
    setAkun({ ...akun, notif: { ...akun.notif, [jenis]: v } })
    const { error } = await supabase.rpc('telegram_notif_set', { p_jenis: jenis, p_aktif: v })
    if (error) { setAkun(lama); void gagal('Gagal menyimpan', error) }
  }

  async function putus() {
    if (!(await dlg.confirm({ title: 'Putuskan Telegram?', okText: 'Putuskan', tone: 'danger', icon: 'close', message: 'Anda tidak akan menerima notifikasi TaskPro di Telegram lagi sampai dihubungkan kembali.' }))) return
    const { error } = await supabase.rpc('telegram_putus')
    if (error) return void gagal('Gagal memutuskan', error)
    setAkun(null)
  }

  return (
    <section className="card" aria-label="Telegram">
      <div className="sech-in"><h3>Telegram</h3>{akun && <span className="on-badge">Terhubung</span>}</div>
      {akun === undefined && <div className="skel" style={{ height: 60 }} />}
      {migrasi && <p className="muted" style={{ margin: 0 }}>Fitur ini butuh database yang diperbarui. Jalankan <b>37_migration.sql</b> sekali di Supabase &gt; SQL Editor, lalu muat ulang halaman.</p>}

      {akun === null && !migrasi && <>
        <p className="muted" style={{ margin: '0 0 12px' }}>Terima notifikasi dan cek informasi TaskPro lewat bot Telegram.</p>
        {!tautan
          ? <button type="button" onClick={buatTautan} disabled={kerja || !BOT} aria-busy={kerja}><Icon name="nav" size={18} /> Hubungkan Telegram</button>
          : <>
            <a className="tg-nav" href={tautan} target="_blank" rel="noreferrer"><Icon name="nav" size={18} /> Buka Telegram, lalu tekan Start</a>
            {menunggu && <p className="muted" style={{ margin: '10px 0 0' }}>Menunggu Anda menekan Start di Telegram… Tautan berlaku 10 menit.</p>}
          </>}
        {!BOT && <p className="fhint" style={{ marginTop: 8 }}>Nama bot belum diatur (NEXT_PUBLIC_TELEGRAM_BOT). Gunakan cara kode di bawah.</p>}
        <div className="tgb-atau"><span>atau lewat kode dari bot</span></div>
        <p className="muted" style={{ margin: '0 0 10px' }}>Di Telegram ketik <b>/daftar</b> lalu ID TaskPro Anda (contoh: <b>/daftar 0300-TMTB01</b>). Bot memberi kode 6 angka; masukkan di sini.</p>
        <div className="tgb-kode">
          <input inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="000000" aria-label="Kode dari bot" value={kode} onChange={e => setKode(e.target.value.replace(/\D/g, ''))} />
          <button type="button" onClick={hubungkan} disabled={kerja || kode.length !== 6} aria-busy={kerja}>Hubungkan</button>
        </div>
      </>}

      {akun && <>
        <p className="muted" style={{ margin: '0 0 8px' }}>Terhubung{akun.tg_username ? <> sebagai <b>@{akun.tg_username}</b></> : ''}. Notifikasi dikirim ke chat pribadi Anda dengan bot.</p>
        <div className="group">
          <SettingRow icon="basket" title="Belum input penjualan" checked={akun.notif?.report === true} canEdit onChange={v => ubahNotif('report', v)}
            desc="Pengingat pada jam alarm Anda (awal: 20:00, 22:00, 23:00; ubah dengan /alarm di bot) bila ada frontliner di cabang Anda yang belum menginput penjualan." />
          <SettingRow icon="alert" title="Temuan Back Tracking" checked={akun.notif?.backtrack !== false} canEdit onChange={v => ubahNotif('backtrack', v)}
            desc="Kabar saat konfirmasi Back Tracking di cabang Anda menemukan toko tidak ada, penjualan tidak sesuai, atau butir TS." />
          {role === 'mdm' && <SettingRow icon="shield" title="Perubahan data penting" checked={akun.notif?.audit !== false} canEdit onChange={v => ubahNotif('audit', v)}
            desc="Kabar saat penjualan diedit atau dihapus, outlet dihapus massal, akun dibuat atau dihapus, dan logout paksa." />}
        </div>
        <p className="tgb-cmd">Perintah di bot: <b>/rekap</b>, <b>/belum checkin</b>, <b>/akun</b>, <b>/notif</b>, <b>/bantuan</b></p>
        <div className="tg-aksi" style={{ marginTop: 12 }}><button type="button" className="ghost danger" onClick={putus}>Putuskan Telegram</button></div>
      </>}
    </section>)
}
