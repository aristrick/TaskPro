import Icon from '../Icon'
import { rupiah } from '../../lib/project'

export type Proj = { id: string; name: string }
export type Fl = { id: string; user_id: string; nama: string; cabang_id: string; project_id: string | null }
export type Prod = { id: string; product: string; brand?: string | null; category_product?: string | null; price?: number | string; active?: boolean }

// Satu baris di daftar project: hanya nama dan ringkasan. Seluruh keterangan (SDM, biaya, produk) ada di popup yang terbuka saat baris diklik.
export default function ProjectRow({ p, sdm, produk, fokus, totalBiaya, onBuka }: { p: Proj; sdm: number; produk: number; fokus: number; totalBiaya: number; onBuka: () => void }) {
  return (
    <li className="prow-li">
      <button type="button" className="projrow" onClick={onBuka}>
        <span className="prow-ic" aria-hidden="true"><Icon name="folder" size={20} /></span>
        <span className="prow-tx">
          <span className="sr-only">Buka detail project </span>
          <b>{p.name}</b>
          <small>{sdm} frontliner · {produk} produk · {fokus} fokus</small>
        </span>
        <span className="prow-biaya" title="Total biaya project (hanya terlihat MDS, RMDM, MDM)"><small>Total biaya</small><b>{rupiah(totalBiaya)}</b></span>
        <Icon name="chevron" size={18} />
      </button>
    </li>)
}
