'use client'
import { useState } from 'react'
import Icon from '../Icon'
import { rp } from '../../lib/rekap'
import type { RekapPeriode } from '../../lib/rekap-periode'

const n = (x: number) => x.toLocaleString('id-ID')

// Rekap frontliner terpilih: ringkasan, tabel per produk, lalu outlet bertransaksi. Klik outlet membuka rincian produk di bawahnya; klik lagi menutup.
export default function RekapFrontliner({ judul, rk }: { judul: string; rk: RekapPeriode }) {
  const [buka, setBuka] = useState<string | number | null>(null)
  return (<section className="card rp-rekap" aria-label={`Rekap ${judul}`}>
    <div className="sech-in"><h3>Rekap {judul}</h3></div>
    <div className="rp-stat">
      <div><small>Call</small><b>{n(rk.call)}</b><span>outlet dikunjungi</span></div>
      <div><small>OC</small><b>{n(rk.oc)}</b><span>outlet bertransaksi</span></div>
      <div><small>Total Qty</small><b>{n(rk.qty)}</b><span>pcs</span></div>
      <div><small>Total Value</small><b>{rp(rk.value)}</b><span>penjualan</span></div>
    </div>
    {rk.produk.length === 0 ? <p className="muted">Belum ada penjualan pada periode ini.</p> : <>
      <div className="scroll"><table>
        <thead><tr><th>Produk</th><th className="num">EC</th><th className="num">Qty</th><th className="num">Value</th></tr></thead>
        <tbody>{rk.produk.map(p => <tr key={p.name}><td>{p.name}</td><td className="num">{n(p.ec)}</td><td className="num">{n(p.qty)}</td><td className="num">{rp(p.value)}</td></tr>)}</tbody>
        <tfoot><tr><th>Total</th><th className="num" title="Outlet unik yang bertransaksi (OC)">{n(rk.oc)}</th><th className="num">{n(rk.qty)}</th><th className="num">{rp(rk.value)}</th></tr></tfoot>
      </table></div>
      <div className="sech-in" style={{ marginTop: 16 }}><h3>Outlet bertransaksi</h3><span className="muted">{n(rk.outlets.length)} outlet</span></div>
      <div className="rp-outlets">{rk.outlets.map(o => {
        const open = buka === o.id
        return <div className={`rp-out ${open ? 'open' : ''}`} key={o.id}>
          <button type="button" className="rp-out-btn" aria-expanded={open} onClick={() => setBuka(open ? null : o.id)}>
            <span className="rp-out-info"><b>{o.name}</b><small>{o.address || '-'}</small></span>
            <span className="rp-out-val">{rp(o.value)}<Icon name="chevron" size={16} /></span></button>
          {open && <div className="rk-det rp-det">
            {o.prod.map(p => <div className="rk-drow" key={p.name}><div><div className="rk-dname">{p.name}</div><div className="rk-meta">{n(p.qty)} pcs</div></div><div className="rk-dval">{rp(p.value)}</div></div>)}
            <div className="rk-drow tot"><div className="rk-dname">Total</div><div className="rk-dval">{rp(o.value)}</div></div></div>}
        </div>
      })}</div></>}
  </section>)
}
