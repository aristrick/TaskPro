'use client'
import { useEffect, useState } from 'react'
import Shell from '../../components/Shell'
import PageHead from '../../components/PageHead'
import { supabase } from '../../lib/supabase'
import { parseDmp, periksaFormatDmp, type Pemeriksaan, type KlonRow } from '../../lib/dmp'
import PemeriksaanFormat from '../../components/import/PemeriksaanFormat'
import Icon from '../../components/Icon'
import { useDialog } from '../../components/Dialog'
import { prosesClone, type ItemClone } from '../../lib/klon'

function Import() {
  const dlg = useDialog()
  const [cabang, setCabang] = useState<{ id: string; kode: string; nama: string }[]>([])
  const [cid, setCid] = useState('')
  const [cek, setCek] = useState<Pemeriksaan | null>(null)    // hasil pemeriksaan format file
  const [namaFile, setNamaFile] = useState('')
  const [res, setRes] = useState<any>(null)
  const [msg, setMsg] = useState('')
  useEffect(() => { supabase.from('cabang').select('id,kode,nama').order('kode').then(({ data }) => setCabang(data || [])) }, [])
  const kode = cabang.find(c => c.id === cid)?.kode

  async function unduhContoh() {
    if (!kode) return
    const [{ buatTemplateDmp }, { unduhBuffer }] = await Promise.all([import('../../lib/dmp-template'), import('../../lib/excel')])
    unduhBuffer(`Format_DMP_${kode}.xlsx`, await buatTemplateDmp(kode))
  }

  // Urutan pemeriksaan: jenis file, bisa dibaca, format kolom sesuai, baru isinya (baris demi baris). Yang gagal di tahap awal tidak diproses.
  async function pick(file: File) {
    setRes(null); setCek(null); setNamaFile(file.name); setMsg('Memeriksa file…')
    try {
      if (!/\.xlsx$/i.test(file.name)) throw new Error('File harus berformat .xlsx (Excel). Buka file di Excel, pilih Save As, lalu pilih Excel Workbook (.xlsx). File .xls dan .csv tidak diterima.')
      const { bacaXlsx } = await import('../../lib/excel')
      const sheets = await bacaXlsx(await file.arrayBuffer())
      const c = periksaFormatDmp(sheets); setCek(c)
      if (!c.ok) { setMsg(''); return }
      if (c.jumlahBaris === 0) { setMsg('Format sudah sesuai, tetapi belum ada baris data. Isi data outlet mulai baris di bawah judul kolom, lalu unggah lagi.'); return }
      const out = parseDmp(sheets.find(x => x.nama === c.sheet)!.baris, kode!)
      // buang yang sudah ada di database (halaman per 1000 baris)
      const have = new Map<string, string>()   // src_id -> KODE MD pemilik di database
      for (let from = 0; ; from += 1000) {
        const { data } = await supabase.from('outlets').select('src_id,kode_md').eq('cabang_id', cid).not('src_id', 'is', null).range(from, from + 999)
        ;(data || []).forEach(x => have.set(x.src_id, x.kode_md)); if (!data || data.length < 1000) break
      }
      const baru = out.valid.filter(v => !have.has(v.src_id))
      // Cloning: (a) baris ke-2 dst dengan ID outlet sama dan KODE MD beda di file, (b) outlet sudah ada di database tetapi KODE MD di file berbeda dari pemiliknya.
      const klon: KlonRow[] = [...out.klon, ...out.valid.filter(v => have.has(v.src_id) && have.get(v.src_id) !== v.kode_md).map(v => ({ _row: v._row, src_id: v.src_id, name: v.name, kode_md: v.kode_md, rayon: v.rayon }))]
      setRes({ ...out, baru, klon, sudahAda: out.valid.length - baru.length }); setMsg('')
    } catch (e: any) { setMsg(e.message) }
  }

  async function save() {
    setMsg('Menyimpan…')
    const rows = res.baru.map(({ _row, ...r }: any) => ({ ...r, cabang_id: cid }))
    for (let i = 0; i < rows.length; i += 500) {
      const { error } = await supabase.from('outlets').insert(rows.slice(i, i + 500))
      if (error) return setMsg(`Gagal di baris ke-${i + 1}: ${error.message}. Upload ulang aman: yang sudah tersimpan dilewati.`)
    }
    let ket = `Selesai: ${rows.length} outlet tersimpan.`
    if (res.klon.length) {   // outlet sudah tersimpan, sekarang frontliner cloning-nya. Bentrok produk TIDAK memblokir: pengguna memilih Lanjut atau Batal.
      setMsg('Memeriksa cloning…')
      try {
        const items: ItemClone[] = res.klon.map((k: KlonRow) => ({ src_id: k.src_id, kode_md: k.kode_md, rayon: k.rayon }))
        const cek = await prosesClone(cid, items, false)
        let lanjut = true
        if (cek.bentrok.length) {
          lanjut = await dlg.confirm({ title: `${cek.bentrok.length} outlet cloning punya produk yang sama`, okText: 'Lanjut', cancelText: 'Batal', tone: 'danger',
            message: <><p style={{ margin: '0 0 8px' }}>Project kedua frontliner sama-sama membawa produk berikut. Lanjut menyimpan semua cloning (termasuk yang bentrok), atau Batal (outlet baru tetap tersimpan, cloning tidak disimpan).</p>
              <div className="scroll" style={{ maxHeight: 200 }}><ul style={{ margin: 0, paddingLeft: 18 }}>{cek.bentrok.slice(0, 30).map((b, i) => <li key={i}><b>{b.nama}</b> ({b.kode_md}): {b.produk.join(', ')}</li>)}</ul></div>
              {cek.bentrok.length > 30 && <p className="muted">…dan {cek.bentrok.length - 30} lainnya.</p>}</> })
        }
        if (lanjut) { const h = await prosesClone(cid, items, true); ket += ` ${h.tersimpan} cloning tersimpan${h.ditolak.length ? `, ${h.ditolak.length} dilewati (${[...new Set(h.ditolak.map(d => d.alasan))].slice(0, 2).join('; ')})` : ''}.` }
        else ket += ' Cloning dibatalkan.'
      } catch (e: any) { ket += ` Cloning gagal: ${e.message}`; }
    }
    setMsg(ket); setRes(null)
  }

  return (<>
    <PageHead title="Import DMP" desc="Unggah file DMP (.xlsx). Formatnya diperiksa dulu; outlet baru, duplikat, dan baris yang ditolak ditampilkan sebelum disimpan." />
    <section className="card" aria-label="Langkah 1: pilih cabang dan siapkan file">
      <div className="sech-in"><h3>1. Pilih cabang dan siapkan file</h3></div>
      <div className="row" style={{ margin: 0, alignItems: 'flex-end' }}>
        <label className="fld" style={{ margin: 0, minWidth: 220 }}><span className="label">Cabang tujuan</span>
          <select aria-label="Cabang tujuan impor" value={cid} onChange={e => { setCid(e.target.value); setRes(null); setCek(null); setMsg(''); setNamaFile('') }}>
            <option value="">Pilih cabang…</option>{cabang.map(c => <option key={c.id} value={c.id}>{c.kode} {c.nama}</option>)}</select></label>
        <button className="ghost" disabled={!cid} onClick={unduhContoh}><Icon name="download" size={18} /> Unduh format contoh</button>
      </div>
      <p className="muted" style={{ margin: '12px 0 0', fontSize: 14 }}>{cid
        ? <>Format contoh berisi sheet <b>DMP</b> (kosong, isi di sini), <b>CONTOH</b> (pola pengisian), dan <b>PETUNJUK</b> (aturan tiap kolom). KODE MD harus diawali <b>{kode}-</b>.</>
        : 'Pilih cabang dulu agar format contoh memakai kode cabang yang benar.'}</p>
    </section>
    <section className="card" aria-label="Langkah 2: unggah file">
      <div className="sech-in"><h3>2. Unggah file</h3></div>
      <label className="fld" style={{ margin: 0 }}><span className="label">File DMP (.xlsx, maksimal 10 MB)</span>
        <input type="file" aria-label="File DMP (.xlsx)" accept=".xlsx" disabled={!cid} onChange={e => { const f = e.target.files?.[0]; if (f) pick(f); e.target.value = '' }} /></label>
      {msg && <p className={msg.startsWith('Selesai') || msg.endsWith('…') ? 'muted' : 'err'} style={{ margin: '12px 0 0' }} role={msg.endsWith('…') ? undefined : 'alert'}>{msg}</p>}
      {cek && <div style={{ marginTop: 12 }}><PemeriksaanFormat cek={cek} namaFile={namaFile} onUnduh={unduhContoh} /></div>}
    </section>
    {res && <section className="card" aria-label="Langkah 3: tinjau dan simpan">
      <div className="sech-in"><h3>3. Tinjau dan simpan</h3></div>
      <p><b>{res.baru.length}</b> outlet siap disimpan · {res.sudahAda} sudah ada · <b>{res.klon.length}</b> cloning · {res.dupes.length} data ganda dilewati · <b>{res.rejected.length}</b> ditolak
        · {res.baru.filter((v: any) => v.lat === null).length} tanpa koordinat (tetap disimpan)</p>
      {[...res.rejected, ...res.dupes].length > 0 && <div className="scroll" style={{ maxHeight: 260 }}><table>
        <thead><tr><th>Baris Excel</th><th>Alasan</th></tr></thead>
        <tbody>{[...res.rejected, ...res.dupes].slice(0, 200).map((x: any, i: number) => <tr key={i}><td>{x.row}</td><td>{x.reason}</td></tr>)}</tbody>
      </table></div>}
      <div className="row" style={{ marginTop: 12 }}><button disabled={!res.baru.length && !res.klon.length} onClick={save}>Simpan {res.baru.length} outlet{res.klon.length ? ` + ${res.klon.length} cloning` : ''}</button></div>
    </section>}
  </>)
}
export default function Page() { return <Shell roles={['mds', 'mdm', 'rmdm']}><Import /></Shell> }
