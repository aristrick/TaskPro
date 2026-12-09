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

const EMPTY = { product: '', sku_code: '', brand: '', category_product: '', price: '' }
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
  const boleh = peran === 'mdm' || peran === 'rmdm'
  useEffect(() => { loadMe().then(({ me }) => setPeran(me?.role || '')) }, [])
  async function load() {
    const [{ data }, { data: pp }] = await Promise.all([supabase.from('products').select('*').order('product'), supabase.from('project_products').select('product_id')])
    setRows(data || [])
    const m: Record<string, number> = {}; for (const x of (pp || []) as { product_id: string }[]) m[x.product_id] = (m[x.product_id] || 0) + 1
    setPakai(m)
  }
  useEffect(() => { load() }, [])
  const tutup = () => { setBuka(false); setEditId(''); setF(EMPTY); setErr('') }
  async function simpan() {
    if (!boleh) return setErr('Hanya MDM dan RMDM yang bisa mengubah katalog produk.')
    if (!f.product.trim() || f.price === '' || isNaN(+f.price)) return setErr('Nama produk dan harga (angka) wajib diisi')
    const d = { product: f.product.trim(), sku_code: f.sku_code, brand: f.brand, category_product: f.category_product, price: +f.price }
    const { error } = editId ? await supabase.from('products').update(d).eq('id', editId) : await supabase.from('products').insert(d)
    setErr(error ? (error.message.includes('duplicate') ? 'Nama produk sudah ada' : error.message.includes('row-level') ? 'Hanya MDM dan RMDM yang bisa mengubah katalog produk.' : error.message) : '')
    if (!error) { tutup(); load() }
  }
  function edit(r: any) { setEditId(r.id); setF({ product: r.product, sku_code: r.sku_code || '', brand: r.brand || '', category_product: r.category_product || '', price: String(r.price) }); setErr(''); setBuka(true) }
  async function hapus(r: any) {
    if (!(await dlg.confirm({ title: 'Hapus produk?', tone: 'danger', okText: 'Hapus', message: <><b>{r.product}</b> akan dihapus permanen dari katalog dan dari semua project.</> }))) return
    const { error } = await supabase.from('products').delete().eq('id', r.id)
    setErr(error ? (error.code === '23503' ? `${r.product} sudah punya riwayat penjualan, jadi tidak bisa dihapus. Nonaktifkan saja (matikan saklar Aktif).` : error.message) : ''); load()
  }
  async function upd(id: string, patch: any) { const { error } = await supabase.from('products').update(patch).eq('id', id); if (error) setErr(error.message); load() }
  const inp = (k: string, label: string, ph = '') => <label className="fld"><span className="label">{label}</span><input placeholder={ph} value={f[k]} onChange={e => setF({ ...f, [k]: e.target.value })} /></label>
  const jumlahAktif = useMemo(() => rows.filter(r => r.active).length, [rows])
  return (<>
    <PageHead title="Produk" desc={boleh ? 'Katalog produk dan harganya. Semua cabang memakai nama yang sama; MDS memilih produk untuk project-nya di menu Project.' : 'Katalog produk dan harganya, dikelola MDM/RMDM. Pilih produk untuk project Anda di menu Project.'}>
      {boleh && <button onClick={() => { setEditId(''); setF(EMPTY); setErr(''); setBuka(true) }}><Icon name="plus" size={18} /> Tambah</button>}
    </PageHead>
    {!boleh && peran && <div className="notice" role="note"><Icon name="lock" size={16} /> Nama produk hanya bisa dibuat oleh MDM atau RMDM agar sama di semua cabang. Produk yang belum ada? Minta MDM/RMDM menambahkannya, lalu pilih di menu Project.</div>}
    {buka && boleh && <SidePanel judul={editId ? 'Edit produk' : 'Tambah produk'} onClose={tutup}>
      <div className="formstack">{inp('product', 'Produk', 'mis. MAC RTD')}{inp('sku_code', 'SKU Code')}{inp('brand', 'Brand')}{inp('category_product', 'Kategori')}{inp('price', 'Harga')}</div>
      {err && <p className="err" role="alert">{err}</p>}
      <div className="row" style={{ justifyContent: 'flex-end', margin: 0 }}><button className="ghost" onClick={tutup}>Batal</button><button onClick={simpan}>{editId ? 'Simpan perubahan' : 'Tambah'}</button></div>
    </SidePanel>}
    {!buka && err && <p className="err" role="alert">{err}</p>}
    <p className="muted" style={{ margin: '0 0 8px' }}>{rows.length} produk · {jumlahAktif} aktif</p>
    <div className="scroll"><table>
      <thead><tr><th>Produk</th><th>SKU</th><th>Brand</th><th>Kategori</th><th>Harga</th><th>Dipakai di</th><th>Aktif</th>{boleh && <th />}</tr></thead>
      <tbody>{rows.map(r => <tr key={r.id}><td>{r.product}</td><td>{r.sku_code}</td><td>{r.brand}</td><td>{r.category_product}</td>
        <td>{fmtN(Number(r.price))}</td>
        <td>{pakai[r.id] || 0} project</td>
        <td>{boleh ? <Switch label={`Aktif ${r.product}`} checked={r.active} onChange={v => upd(r.id, { active: v })} /> : <span className={r.active ? 'on-badge' : 'off-badge'}>{r.active ? 'Aktif' : 'Nonaktif'}</span>}</td>
        {boleh && <td className="td-aksi"><MenuAksi label={`Aksi untuk ${r.product}`} items={[{ label: 'Edit produk', icon: 'edit', onClick: () => edit(r) }, { label: 'Hapus produk', icon: 'trash', danger: true, onClick: () => hapus(r) }]} /></td>}</tr>)}</tbody>
    </table></div>
    <p className="muted">Harga yang diubah hanya berlaku untuk penjualan berikutnya. Produk dan produk fokus per project diatur di halaman Project. Produk yang sudah pernah terjual tidak bisa dihapus; nonaktifkan agar riwayat tetap utuh.</p>
  </>)
}
export default function Page() { return <Shell roles={['mds', 'mdm', 'rmdm']}><Produk /></Shell> }
