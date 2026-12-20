import { useState } from 'react'
import Icon from '../Icon'
import { SkelRows } from '../Loaders'
import { rp, day, OFFSET } from '../../lib/rekap'

// Tab Rekap di HP frontliner: daftar hari bulan ini, dan rincian satu hari (produk fokus EC, per produk, outlet).
// Data rk berasal dari rekap(); sel = tanggal terpilih ('' = daftar); sub = arah animasi.
export default function RekapTab({ rk, sel, sub, tz, onPick }: { rk: Record<string, any> | null; sel: string; sub: string; tz: string; onPick: (d: string) => void }) {
  const [buka, setBuka] = useState<string | null>(null)   // id outlet yang rinciannya sedang terbuka (satu per satu)
  const days = rk ? Object.keys(rk).sort().reverse() : []
  const dd = sel && rk ? rk[sel] : null
  const tgl = (d: string, o: Intl.DateTimeFormatOptions) => new Date(d + 'T00:00:00' + (OFFSET[tz] || '+07:00')).toLocaleDateString('id-ID', { ...o, timeZone: tz })
  const bulanDays = rk ? days.filter(x => x.startsWith(day(new Date(), tz).slice(0, 7))) : []
  const bulanVal = bulanDays.reduce((a, x) => a + (rk as any)[x].value, 0), bulanOc = bulanDays.reduce((a, x) => a + (rk as any)[x].oc, 0)
  const tujuh = Array.from({ length: 7 }, (_, i) => { const t = new Date(Date.now() - (6 - i) * 864e5), k = day(t, tz); return { k, v: Number(rk?.[k]?.value || 0), l: t.toLocaleDateString('id-ID', { weekday: 'short', timeZone: tz }) } })
  const maxTujuh = Math.max(1, ...tujuh.map(x => x.v))
  const others = days.filter(x => x !== sel).map(x => (rk as any)[x].value).filter((v: number) => v > 0)
  const avg = others.length ? others.reduce((a: number, b: number) => a + b, 0) / others.length : 0
  return (
    <>
      {!rk ? <SkelRows n={5} /> : dd ? (() => {
        const outlets: any[] = Array.isArray(dd.outlets) ? dd.outlets : []
        const prods = Object.entries(dd.prod || {}).map(([n, p]: any) => ({ n, ...p })).sort((a: any, b: any) => b.value - a.value)
        const fokus = prods.filter((p: any) => p.focus), pcsHari = prods.reduce((a: number, p: any) => a + p.qty, 0)
        const pct = avg > 0 && dd.value > 0 ? Math.round((dd.value / avg - 1) * 100) : null
        return <div className={`rk ${sub}`}>
          <section className="rk-hero">
            <div className="rk-eyebrow">{tgl(sel, { weekday: 'long' })}</div>
            <div className="rk-date">{tgl(sel, { day: 'numeric', month: 'long', year: 'numeric' })}</div>
            <div className="rk-total num">{rp(dd.value)}</div>
            <div className="rk-sub">Total penjualan</div>
            {pct !== null && <div className={`rk-cmp ${pct >= 0 ? 'up' : 'down'}`}><Icon name={pct >= 0 ? 'up' : 'down'} size={16} />{Math.abs(pct)}% {pct >= 0 ? 'di atas' : 'di bawah'} rata-rata <span>({rp(avg)})</span></div>}
          </section>
          <div className="rk-stats">
            <div className="rk-stat"><b>{dd.oc}</b><span>OC</span></div>
            <div className="rk-stat"><b>{dd.visits}</b><span>Kunjungan</span></div>
            <div className="rk-stat"><b>{pcsHari}</b><span>Pcs</span></div></div>
          <section className="rk-card"><header><h4>Produk fokus</h4><small>EC = outlet yang membeli</small></header>
            {fokus.length === 0 ? <p className="rk-empty">Belum ada penjualan produk fokus.</p>
              : fokus.map((p: any) => <div className="rk-row" key={p.n}><div className="rk-name">{p.n}</div>
                <div className="rk-pills"><span className="rk-pill">EC {p.ec}</span><span className="rk-pill">{p.qty} pcs</span></div></div>)}</section>
          <section className="rk-card"><header><h4>Penjualan per produk</h4><small>{prods.length} produk</small></header>
            {prods.length === 0 ? <p className="rk-empty">Belum ada penjualan.</p>
              : prods.map((p: any) => <div className="rk-row" key={p.n}>
                <div><div className="rk-name">{p.n}</div><div className="rk-meta">{p.qty} pcs</div></div><div className="rk-val">{rp(p.value)}</div>
                <div className="rk-bar" aria-hidden="true"><i style={{ width: `${prods[0]?.value ? Math.max(3, (p.value / prods[0].value) * 100) : 0}%` }} /></div></div>)}</section>
          <section className="rk-card"><header><h4>Outlet bertransaksi</h4><small>{outlets.length} outlet</small></header>
            {outlets.length === 0 ? <p className="rk-empty">Belum ada outlet bertransaksi.</p>
              : outlets.map((o: any, i: number) => {
                const key = `${sel}:${o.id ?? i}`, open = buka === key
                return <div className={`rk-out ${open ? 'open' : ''}`} key={key}>
                  <button type="button" className="rk-row rank rk-tog" aria-expanded={open} aria-controls={`rk-det-${i}`} onClick={() => setBuka(open ? null : key)}>
                    <span className="rk-rank">{i + 1}</span><div className="rk-name">{o.name}</div>
                    <div className="rk-val">{rp(o.value)}<Icon name="chevron" size={16} /></div></button>
                  <div className="rk-detw" aria-hidden={!open}><div className="rk-detin"><div className="rk-det" id={`rk-det-${i}`}>
                    {(Array.isArray(o.prod) ? o.prod : []).map((p: any) => <div className="rk-drow" key={p.name}><div><div className="rk-dname">{p.name}</div><div className="rk-meta">{p.qty} pcs</div></div><div className="rk-dval">{rp(p.value)}</div></div>)}
                    <div className="rk-drow tot"><div className="rk-dname">Total</div><div className="rk-dval">{rp(o.value)}</div></div></div></div></div>
                </div>
              })}
            </section>
        </div>
      })() : days.length === 0 ? <div className="empty"><b>Belum ada kunjungan</b><p className="muted">Rekap muncul setelah Anda check-out di outlet pertama.</p></div>
        : <div className={`rk ${sub}`}>
            <section className="rk-hero"><div className="rk-eyebrow">Bulan ini</div><div className="rk-total num">{rp(bulanVal)}</div>
              <div className="rk-sub">{bulanDays.length} hari kunjungan · {bulanOc} OC</div></section>
            <section className="rk-card mini" aria-label="Penjualan 7 hari terakhir"><header><h4>7 hari terakhir</h4><small>{rp(tujuh.reduce((a, x) => a + x.v, 0))}</small></header>
              <div className="minibars" role="img" aria-label={`Penjualan 7 hari terakhir: ${tujuh.map(x => `${x.l} ${rp(x.v)}`).join(', ')}`}>
                {tujuh.map((x, i) => <div className={`mb ${i === 6 ? 'today' : ''}`} key={x.k}><i style={{ height: `${x.v > 0 ? Math.max(8, (x.v / maxTujuh) * 100) : 4}%`, animationDelay: `${i * 30}ms` }} /><span>{x.l}</span></div>)}</div></section>
            <div className="rk-list">{days.map((x, i) => {
              const bln = x.slice(0, 7), baru = i === 0 || days[i - 1].slice(0, 7) !== bln, kosong = !(rk[x].value > 0)
              return <div key={x} style={{ display: 'contents' }}>
                {baru && <h4 className="rk-month">{tgl(x, { month: 'long', year: 'numeric' })}</h4>}
                <div className={`rk-day ${kosong ? 'kosong' : ''}`} role="button" tabIndex={0} onClick={() => { setBuka(null); onPick(x) }} onKeyDown={e => e.key === 'Enter' && (setBuka(null), onPick(x))}>
                  <div className="rk-dt"><b>{tgl(x, { day: 'numeric' })}</b><span>{tgl(x, { month: 'short' })}</span></div>
                  <div className="grow"><div className="rk-name">{tgl(x, { weekday: 'long' })}</div><div className="rk-meta">{rk[x].oc} OC · {rk[x].visits} kunjungan</div></div>
                  <div className="rk-val">{rp(rk[x].value)}</div><Icon name="chevron" size={18} /></div></div>
            })}</div>
          </div>}
    </>
  )
}
