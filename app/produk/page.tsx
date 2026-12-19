'use client'
import { useEffect, useMemo, useState } from 'react'
import { Switch } from '../../components/Switch'
import Shell from '../../components/Shell'
import PageHead from '../../components/PageHead'
import Icon from '../../components/Icon'
import { supabase } from '../../lib/supabase'
import { loadMe } from '../../lib/auth'
import { useDialog } from '../../components/Dialog'
import MenuAksi from '../../components/ui/MenuAksi'
import SidePanel from '../../components/ui/SidePanel'
import { n as fmtN } from '../../lib/angka'

type Cat = { id: string; name: string; urut?: number }
const EMPTY = { product: '', sku_code: '', brand: '', category_id: '', price: '' }
// Katalog produk: nama, SKU, brand, kategori, harga. HANYA MDM dan RMDM yang boleh membuat/mengubah/menghapus (dijaga juga di database, migrasi 26),
// supaya nama produk sama di semua cabang. MDS hanya melihat katalog dan memilih produk untuk project-nya di menu Project.
function Produk() {
  const dlg = useDialog()
  const [peran, setPeran] = useState('')
  const [rows, setRows] = useState<any[]>([])
  const [pakai, setPakai] = useState<Record<string, number>>({})   // jumlah project (yang terlihat oleh akun ini) yang membawa produk itu
  const [f, setF] = useState<any>(EMPTY)
  const [editId, setEditId] = useState('')
  const [err, setErr] = useState('')
  const [buka, setBuka] = useState(false)
  const [cats, setCats] = useState<Cat[]>([])   // kategori produk (dibuat MDM/RMDM)
  const [kelola, setKelola] = useState(false), [catBaru, setCatBaru] = useState(''), [catEdit, setCatEdit] = useState<Record<string, string>>({}), [catErr, setCatErr] = useState('')
  const [lipat, setLipat] = useState<Record<string, boolean>>({})   // kategori yang sedang dilipat
  const boleh = peran === 'mdm' || peran === 'rmdm'
  useEffect(() => { loadMe().then(({ me }) => setPeran(me?.role || '')) }, [])
  async function load() {
    const [{ data }, { data: pp }, { data: cc }] = await Promise.all([supabase.from('products').select('*').order('product'), supabase.from('project_products').select('product_id'), supabase.from('product_categories').select('*').order('urut').order('name')])
    setRows(data || []); setCats(cc || [])
    const m: Record<string, number> = {}; for (const x of (pp || []) as { product_id: string }[]) m[x.product_id] = (m[x.product_id] || 0) + 1
    setPakai(m)
  }
  useEffect(() => { load() }, [])
  const tutup = () => { setBuka(false); setEditId(''); setF(EMPTY); setErr('') }
  async function simpan() {
    if (!boleh) return setErr('Hanya MDM dan RMDM yang bisa mengubah katalog produk.')
    if (!f.product.trim() || f.price === '' || isNaN(+f.price)) return setErr('Nama produk dan harga (angka) wajib diisi')
    const d = { product: f.product.trim(), sku_code: f.sku_code, brand: f.brand, category_id: f.category_id || null, price: +f.price }   // teks kategori disamakan otomatis oleh database
    const { error } = editId ? await supabase.from('products').update(d).eq('id', editId) : await supabase.from('products').insert(d)
    setErr(error ? (error.message.includes('duplicate') ? 'Nama produk sudah ada' : error.message.includes('row-level') ? 'Hanya MDM dan RMDM yang bisa mengubah katalog produk.' : error.message) : '')
    if (!error) { tutup(); load() }
  }
  function edit(r: any) { setEditId(r.id); setF({ product: r.product, sku_code: r.sku_code || '', brand: r.brand || '', category_id: r.category_id || '', price: String(r.price) }); setErr(''); setBuka(true) }
  async function hapus(r: any) {
    if (!(await dlg.confirm({ title: 'Hapus produk?', tone: 'danger', okText: 'Hapus', message: <><b>{r.product}</b> akan dihapus permanen dari katalog dan dari semua project.</> }))) return
    const { error } = await supabase.from('products').delete().eq('id', r.id)
    setErr(error ? (error.code === '23503' ? `${r.product} sudah punya riwayat penjualan, jadi tidak bisa dihapus. Nonaktifkan saja (matikan saklar Aktif).` : error.message) : ''); load()
  }
  async function upd(id: string, patch: any) { const { error } = await supabase.from('products').update(patch).eq('id', id); if (error) setErr(error.message); load() }
  async function tambahCat() {
    const nama = catBaru.trim(); if (!nama) return
    const { error } = await supabase.from('product_categories').insert({ name: nama, urut: cats.length + 1 })
    setCatErr(error ? (error.message.includes('duplicate') ? 'Nama kategori sudah ada' : error.message) : ''); if (!error) { setCatBaru(''); load() }
  }
  async function ubahCat(c: Cat) {
    const nama = (catEdit[c.id] ?? c.name).trim(); if (!nama || nama === c.name) return setCatEdit(({ [c.id]: _, ...r }) => r)
    const { error } = await supabase.from('product_categories').update({ name: nama }).eq('id', c.id)
    setCatErr(error ? (error.message.includes('duplicate') ? 'Nama kategori sudah ada' : error.message) : ''); if (!error) { setCatEdit(({ [c.id]: _, ...r }) => r); load() }
  }
  async function hapusCat(c: Cat) {
    const n = rows.filter(r => r.category_id === c.id).length
    if (!(await dlg.confirm({ title: 'Hapus kategori?', tone: 'danger', okText: 'Hapus', message: <><b>{c.name}</b> akan dihapus. {n > 0 ? `${n} produk di dalamnya tidak ikut terhapus; kategorinya menjadi kosong.` : 'Belum ada produk di dalamnya.'}</> }))) return
    const { error } = await supabase.from('product_categories').delete().eq('id', c.id)
    setCatErr(error ? error.message : ''); load()
  }
  // Kelompok tampilan: urut sesuai kategori, lalu "Tanpa kategori" di paling bawah (hanya bila ada isinya).
  const kelompok = useMemo(() => {
    const g = cats.map(c => ({ id: c.id as string, nama: c.name as string, items: rows.filter(r => r.category_id === c.id) }))
    const sisa = rows.filter(r => !r.category_id || !cats.some(c => c.id === r.category_id))
    return [...g.filter(x => x.items.length > 0 || boleh), ...(sisa.length ? [{ id: '_none', nama: 'Tanpa kategori', items: sisa }] : [])]
  }, [cats, rows, boleh])
  const inp = (k: string, label: string, ph = '') => <label className="fld"><span className="label">{label}</span><input placeholder={ph} value={f[k]} onChange={e => setF({ ...f, [k]: e.target.value })} /></label>
  const jumlahAktif = useMemo(() => rows.filter(r => r.active).length, [rows])
  return (<>
    <PageHead title="Produk" desc={boleh ? 'Katalog produk dan harganya. Semua cabang memakai nama yang sama; MDS memilih produk untuk project-nya di menu Project.' : 'Katalog produk dan harganya, dikelola MDM/RMDM. Pilih produk untuk project Anda di menu Project.'}>
      {boleh && <><button className="ghost" onClick={() => { setCatErr(''); setKelola(true) }}>Kelola kategori</button><button onClick={() => { setEditId(''); setF(EMPTY); setErr(''); setBuka(true) }}><Icon name="plus" size={18} /> Tambah</button></>}
    </PageHead>
    {!boleh && peran && <div className="notice" role="note"><Icon name="lock" size={16} /> Nama produk hanya bisa dibuat oleh MDM atau RMDM agar sama di semua cabang. Produk yang belum ada? Minta MDM/RMDM menambahkannya, lalu pilih di menu Project.</div>}
    {buka && boleh && <SidePanel judul={editId ? 'Edit produk' : 'Tambah produk'} onClose={tutup}>
      <div className="formstack">{inp('product', 'Produk', 'mis. MAC RTD')}{inp('sku_code', 'SKU Code')}{inp('brand', 'Brand')}<label className="fld"><span className="label">Kategori</span><select value={f.category_id} onChange={e => setF({ ...f, category_id: e.target.value })}><option value="">Tanpa kategori</option>{cats.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>{inp('price', 'Harga')}</div>
      {err && <p className="err" role="alert">{err}</p>}
      <div className="row" style={{ justifyContent: 'flex-end', margin: 0 }}><button className="ghost" onClick={tutup}>Batal</button><button onClick={simpan}>{editId ? 'Simpan perubahan' : 'Tambah'}</button></div>
    </SidePanel>}
    {kelola && boleh && <SidePanel judul="Kategori produk" onClose={() => setKelola(false)}>
      <p className="muted" style={{ margin: 0 }}>Buat kategori sesuai kebutuhan (mis. Food, HC, Dishwash), lalu pilih kategorinya saat menambah atau mengubah produk. Kategori hanya mengelompokkan tampilan.</p>
      <div className="formstack">{cats.length === 0 && <p className="muted">Belum ada kategori.</p>}
        {cats.map(c => <div className="row" key={c.id} style={{ margin: 0, gap: 8 }}>
          <input aria-label={`Nama kategori ${c.name}`} value={catEdit[c.id] ?? c.name} onChange={e => setCatEdit({ ...catEdit, [c.id]: e.target.value })} onBlur={() => ubahCat(c)} onKeyDown={e => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />
          <small className="muted" style={{ whiteSpace: 'nowrap' }}>{rows.filter(r => r.category_id === c.id).length} produk</small>
          <button type="button" className="ghost iconbtn" aria-label={`Hapus kategori ${c.name}`} onClick={() => hapusCat(c)}><Icon name="trash" size={16} /></button></div>)}
        <div className="row" style={{ margin: 0, gap: 8 }}><input aria-label="Nama kategori baru" placeholder="Kategori baru, mis. Dishwash" value={catBaru} onChange={e => setCatBaru(e.target.value)} onKeyDown={e => e.key === 'Enter' && tambahCat()} /><button type="button" onClick={tambahCat}>Tambah</button></div></div>
      {catErr && <p className="err" role="alert">{catErr}</p>}
    </SidePanel>}
    {!buka && err && <p className="err" role="alert">{err}</p>}
    <p className="muted" style={{ margin: '0 0 8px' }}>{rows.length} produk · {jumlahAktif} aktif</p>
    <div className="scroll"><table>
      <thead><tr><th>Produk</th><th>SKU</th><th>Brand</th><th>Harga</th><th>Dipakai di</th><th>Aktif</th>{boleh && <th />}</tr></thead>
      {kelompok.map(g => <tbody key={g.id}>
        <tr className="pk-grp"><td colSpan={boleh ? 7 : 6}><button type="button" className="pk-grp-btn" aria-expanded={!lipat[g.id]} onClick={() => setLipat({ ...lipat, [g.id]: !lipat[g.id] })}>
          <Icon name="chevron" size={16} /><b>{g.nama}</b><small>{g.items.length} produk</small></button></td></tr>
        {!lipat[g.id] && g.items.length === 0 && <tr><td colSpan={boleh ? 7 : 6} className="muted">Belum ada produk di kategori ini.</td></tr>}
        {!lipat[g.id] && g.items.map(r => <tr key={r.id}><td>{r.product}</td><td>{r.sku_code}</td><td>{r.brand}</td>
          <td>{fmtN(Number(r.price))}</td>
          <td>{pakai[r.id] || 0} project</td>
          <td>{boleh ? <Switch label={`Aktif ${r.product}`} checked={r.active} onChange={v => upd(r.id, { active: v })} /> : <span className={r.active ? 'on-badge' : 'off-badge'}>{r.active ? 'Aktif' : 'Nonaktif'}</span>}</td>
          {boleh && <td className="td-aksi"><MenuAksi label={`Aksi untuk ${r.product}`} items={[{ label: 'Edit produk', icon: 'edit', onClick: () => edit(r) }, { label: 'Hapus produk', icon: 'trash', danger: true, onClick: () => hapus(r) }]} /></td>}</tr>)}
      </tbody>)}
    </table></div>
    <p className="muted">Harga yang diubah hanya berlaku untuk penjualan berikutnya. Produk dan produk fokus per project diatur di halaman Project. Produk yang sudah pernah terjual tidak bisa dihapus; nonaktifkan agar riwayat tetap utuh.</p>
  </>)
}
export default function Page() { return <Shell roles={['mds', 'mdm', 'rmdm']}><Produk /></Shell> }
