// Rekap satu periode untuk halaman Report: Call, OC, EC per produk, qty, value, dan outlet bertransaksi beserta rincian produknya.
// Call = outlet unik yang dikunjungi (check-in). OC = outlet unik yang bertransaksi. EC per produk = outlet unik yang membeli produk itu.
// Istilah sama dengan Rekap di HP dan Home (OC = outlet bertransaksi). Outlet cloning dihitung sekali per outlet (kunci outlet_id), tidak per frontliner.
// Kolom kunjungan yang dibaca Report (Excel dan rekap). outlet_id WAJIB ada: rekap mengelompokkan per outlet berdasarkan kolom ini.
export const SEL_REPORT = 'id,outlet_id,checkin_at,checkout_at,effective,project:projects!project_id(name),outlets(ext_id,code,name,address,province_name,city_name,district,village,category,account,created_at),fl:profiles(user_id,nama,atasan_id,project:projects!project_id(name)),cabang(nama,tz),sales(qty,price,value,products(product,sku_code,brand,category_product))'

export type ProdRekap = { name: string; ec: number; qty: number; value: number }
export type OutletTrx = { id: number | string; name: string; address: string; value: number; prod: { name: string; qty: number; value: number }[] }
export type RekapPeriode = { call: number; oc: number; qty: number; value: number; produk: ProdRekap[]; outlets: OutletTrx[] }

type Visit = { outlet_id: number | string; outlets?: { name?: string | null; address?: string | null } | null; sales?: { qty: number; value: number | string; products?: { product?: string | null } | null }[] | null }

export function rekapPeriode(visits: Visit[]): RekapPeriode {
  const dikunjungi = new Set<number | string>(), ecProd: Record<string, Set<number | string>> = {}
  const prod: Record<string, { qty: number; value: number }> = {}, ol = new Map<number | string, OutletTrx & { _p: Record<string, { qty: number; value: number }> }>()
  for (const v of visits) {
    dikunjungi.add(v.outlet_id)
    for (const s of v.sales || []) {
      const p = s.products?.product || '-', val = Number(s.value)
      const t = (prod[p] ||= { qty: 0, value: 0 }); t.qty += s.qty; t.value += val
      ;(ecProd[p] ||= new Set()).add(v.outlet_id)
      const o = ol.get(v.outlet_id) || { id: v.outlet_id, name: v.outlets?.name || '-', address: v.outlets?.address || '', value: 0, prod: [], _p: {} }
      o.value += val; const op = (o._p[p] ||= { qty: 0, value: 0 }); op.qty += s.qty; op.value += val; ol.set(v.outlet_id, o)
    }
  }
  const produk = Object.entries(prod).map(([name, x]) => ({ name, ec: ecProd[name].size, ...x })).sort((a, b) => b.value - a.value)
  const outlets = [...ol.values()].map(({ _p, ...o }) => ({ ...o, prod: Object.entries(_p).map(([name, x]) => ({ name, ...x })).sort((a, b) => b.value - a.value) })).sort((a, b) => b.value - a.value)
  return { call: dikunjungi.size, oc: outlets.length, qty: produk.reduce((s, x) => s + x.qty, 0), value: produk.reduce((s, x) => s + x.value, 0), produk, outlets }
}
