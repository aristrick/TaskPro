// Tiruan Supabase untuk tes E2E: auth + PostgREST secukupnya, dengan keadaan (data) yang bisa diubah per tes.
import type { Page, Route } from '@playwright/test'

export const SB = 'http://127.0.0.1:54321'
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*' }
const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url')
const uuid = () => crypto.randomUUID()

export type Produk = { id: string; product: string; brand: string; price: number; active: boolean }
export type Kunjungan = { id: string; outlet_id: number; checkin_at: string; checkout_at: string | null; project_id: string; items: { product_id: string; qty: number }[]; at_klien?: string }
export type VisitAdmin = { id: string; checkin_at: string; checkout_at: string | null; effective: boolean; cabang: { nama: string; tz: string }; fl: { user_id: string; nama: string }; outlets: { name: string; code: string }; sales: { id: string; qty: number; price: number; value: number; product_id: string }[] }
export type Mock = ReturnType<typeof buatMock>

export function buatMock(opsi: { role?: string } = {}) {
  const me = { id: 'u-fl-1', user_id: '0300-TMTB01', nama: 'Adin Shandi', role: opsi.role || 'frontliner', cabang_id: 'cab-1', project_id: 'proj-1', gps_required: true, min_checkout_menit: 0 }
  const outlets = [
    { id: 1, name: 'Warung Sumber Rejeki', address: 'Jl. Rawa Kepiting 1', district: 'Cakung', village: 'Rawa Terate', lat: -6.2, long: 106.8, kode_md: me.user_id, rayon: 1, status: 'AKTIF', ext_id: '111222333' },
    { id: 2, name: 'Toko Berkah Jaya', address: 'Jl. Cakung 22', lat: -6.21, long: 106.81, kode_md: me.user_id, rayon: 1, status: 'AKTIF', ext_id: '444555666' },
    { id: 3, name: 'Kios Mawar', address: 'Jl. Pulo Lutut 3', lat: -6.22, long: 106.82, kode_md: me.user_id, rayon: 2, status: 'AKTIF', ext_id: '777888999' }]
  const produk: Produk[] = [
    { id: 'pr-1', product: 'BONTEH MATCHA', brand: 'Bonteh', price: 19500, active: true },
    { id: 'pr-2', product: 'BONTEH TEH TARIK', brand: 'Bonteh', price: 20000, active: true },
    { id: 'pr-3', product: 'SAYANG LIQUID 20ML', brand: 'Sayang', price: 2500, active: true }]
  const frontliners = [
    { id: 'u-fl-1', user_id: '0300-TMTB01', nama: 'Adin Shandi', cabang_id: 'cab-1', project_id: 'proj-1', schedule_locked: false },
    { id: 'u-fl-2', user_id: '0300-TMTB02', nama: 'Budi Santoso', cabang_id: 'cab-1', project_id: null as string | null, schedule_locked: false },
    { id: 'u-fl-3', user_id: '0300-TMTB03', nama: 'Sari Wulandari', cabang_id: 'cab-1', project_id: null as string | null, schedule_locked: false }]
  const projects = [{ id: 'proj-1', name: 'TASKFORCE BONTEH SUNTER', cabang_id: 'cab-1' }]
  const akunCabang = [
    { id: 'tl-1', user_id: '0300-TL01', nama: 'Rudi Hartono', role: 'tl', atasan_id: null as string | null, gps_required: true, min_checkout_menit: 0 },
    { id: 'u-fl-1', user_id: '0300-TMTB01', nama: 'Adin Shandi', role: 'frontliner', atasan_id: 'tl-1', gps_required: true, min_checkout_menit: 5 },
    { id: 'u-fl-2', user_id: '0300-TMTB02', nama: 'Budi Santoso', role: 'frontliner', atasan_id: 'tl-1', gps_required: true, min_checkout_menit: 0 }]
  const sekarang = new Date().toISOString()
  const visitAdmin: VisitAdmin[] = [
    { id: 'v-1', checkin_at: sekarang, checkout_at: sekarang, effective: true, cabang: { nama: 'Pulogadung', tz: 'Asia/Jakarta' }, fl: { user_id: '0300-TMTB01', nama: 'Adin Shandi' }, outlets: { name: 'Warung Sumber Rejeki', code: 'OUT-1' },
      sales: [{ id: 's1', qty: 2, price: 19500, value: 39000, product_id: 'pr-1' }, { id: 's2', qty: 1, price: 2500, value: 2500, product_id: 'pr-3' }] },
    { id: 'v-2', checkin_at: sekarang, checkout_at: sekarang, effective: false, cabang: { nama: 'Pulogadung', tz: 'Asia/Jakarta' }, fl: { user_id: '0300-TMTB02', nama: 'Budi Santoso' }, outlets: { name: 'Toko Berkah Jaya', code: 'OUT-2' }, sales: [] }]
  const s = {
    me, outlets, produk, frontliners, projects, akunCabang, visitAdmin, aktifIds: ['u-fl-1'] as string[], outletMasuk: [] as Record<string, unknown>[][], akunPanggilan: [] as { method: string; body: Record<string, unknown> }[], sesiPanggilan: [] as Record<string, unknown>[], tolakHapus: '' as string, fokus: ['pr-1'], kunjungan: [] as Kunjungan[], online: true, passwordBenar: 'rahasia',
    ganda: [] as { outlet_id: number; rayon: number; created_by: string | null }[], tanpaGanda: false,   // outlet ganda (migrasi 24); tanpaGanda = migrasi belum dijalankan
    jadwal: [] as { id: string; frontliner_id: string; minggu: number; hari: number; rayon: number }[], posisi: { minggu: 2, hari: 3 }, awalSiklus: null as string | null, kunciJadwal: false,
    produkProject: { 'proj-1': ['pr-1', 'pr-2', 'pr-3'] } as Record<string, string[]>, fokusLain: {} as Record<string, string[]>,   // produk per project (migrasi 26); fokus proj-1 ada di `fokus`
    biayaProject: [{ project_id: 'proj-1', periode: '2026-12-01', hari_kerja: 26, gaji: 3000000, uang_bensin: 20000, uang_makan: 30000, sewa_motor: 200000, insentif: 0 }] as Record<string, unknown>[],   // biaya per project (migrasi 27)
    omzet: { 'u-fl-1': 20000000 } as Record<string, number>, tanpaMigrasi26: false, tanpaMigrasi27: false,
    rpc: [] as { fn: string; args: any }[], stokDibawa: 50, cetakAktif: true, tolakSaveSales: '' as string, tanpaFungsiTertunda: false,
    aktif: () => s.kunjungan.find(v => !v.checkout_at) || null,
    panggilan: (fn: string) => s.rpc.filter(x => x.fn === fn),
  }
  return s
}

const sesi = (m: Mock) => ({ access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: m.me.id, role: 'authenticated', aud: 'authenticated', exp: Math.floor(Date.now() / 1000) + 86400 * 30 })}.sig`,
  token_type: 'bearer', expires_in: 86400, expires_at: Math.floor(Date.now() / 1000) + 86400, refresh_token: 'refresh-e2e',
  user: { id: m.me.id, aud: 'authenticated', role: 'authenticated', email: `${m.me.user_id.toLowerCase()}@taskpro.app`, app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' } })

const json = (route: Route, body: unknown, status = 200) => route.fulfill({ status, headers: { ...CORS, 'content-type': 'application/json' }, body: JSON.stringify(body) })
const galat = (route: Route, message: string, code = 'P0001') => json(route, { code, message, details: null, hint: null }, 400)

function rpc(m: Mock, fn: string, a: any, route: Route) {
  m.rpc.push({ fn, args: a })
  const v = a?.p_visit ? m.kunjungan.find(x => x.id === a.p_visit) : null
  switch (fn) {
    case 'sesi_klaim': return json(route, null)
    case 'sesi_detak': return json(route, true)
    case 'stok_hari_ini': return json(route, m.produk.map(p => ({ product_id: p.id, dibawa: m.stokDibawa, terjual: 0 })))
    case 'rekap_saya': return json(route, {})
    case 'jadwal_hari_ini': return json(route, { locked: m.kunciJadwal, minggu: m.posisi.minggu, hari: m.posisi.hari, rayon: m.jadwal.filter(x => x.frontliner_id === m.me.id && x.minggu === m.posisi.minggu && x.hari === m.posisi.hari).map(x => x.rayon).sort((p, q) => p - q) })
    case 'schedule_posisi': return json(route, [m.posisi])
    case 'schedule_tambah': {
      const ada = m.jadwal.find(x => x.frontliner_id === a.p_frontliner && x.minggu === a.p_minggu && x.hari === a.p_hari && x.rayon === a.p_rayon)
      if (ada) return json(route, ada.id)
      const baru = { id: uuid(), frontliner_id: a.p_frontliner, minggu: a.p_minggu, hari: a.p_hari, rayon: a.p_rayon }; m.jadwal.push(baru); return json(route, baru.id)
    }
    case 'schedule_lepas': { m.jadwal = m.jadwal.filter(x => x.id !== a.p_id); return json(route, null) }
    case 'schedule_kunci': {
      if (m.me.role === 'mds') return galat(route, 'Hanya MDM dan RMDM yang dapat mengunci jadwal.')
      if (a.p_kunci && !m.jadwal.some(x => x.frontliner_id === a.p_frontliner)) return galat(route, 'Isi jadwal frontliner ini dulu sebelum mengunci.')
      const f = m.frontliners.find(x => x.id === a.p_frontliner); if (f) f.schedule_locked = a.p_kunci; if (a.p_frontliner === m.me.id) m.kunciJadwal = a.p_kunci; return json(route, null)
    }
    case 'schedule_set_start': m.awalSiklus = a.p_tgl; return json(route, null)
    case 'schedule_isi_urut': {
      let n = 0
      for (let w = 1; w <= 4; w++) for (let h = 1; h <= 6; h++) if (!m.jadwal.some(x => x.frontliner_id === a.p_frontliner && x.minggu === w && x.hari === h)) { m.jadwal.push({ id: uuid(), frontliner_id: a.p_frontliner, minggu: w, hari: h, rayon: (w - 1) * 6 + h }); n++ }
      return json(route, n)
    }
    case 'kunjungan_hapus': {
      if (m.tolakHapus) return galat(route, m.tolakHapus)
      if (!a.p_alasan || String(a.p_alasan).trim().length < 3) return galat(route, 'Alasan penghapusan wajib diisi.')
      const i = m.visitAdmin.findIndex(x => x.id === a.p_visit); if (i < 0) return galat(route, 'Kunjungan tidak ditemukan.')
      m.visitAdmin.splice(i, 1); return json(route, null)
    }
    case 'penjualan_hapus': {
      if (m.tolakHapus) return galat(route, m.tolakHapus)
      if (!a.p_alasan || String(a.p_alasan).trim().length < 3) return galat(route, 'Alasan penghapusan wajib diisi.')
      const vv = m.visitAdmin.find(x => x.id === a.p_visit); if (!vv) return galat(route, 'Kunjungan tidak ditemukan.')
      if (!vv.sales.length) return galat(route, 'Kunjungan ini tidak punya penjualan.')
      vv.sales = []; vv.effective = false; return json(route, null)
    }
    case 'project_cost_ratio_bulan': {
      if (m.tanpaMigrasi27) return json(route, { code: 'PGRST202', message: 'Could not find the function public.project_cost_ratio_bulan in the schema cache', details: null, hint: null }, 404)
      const b = m.biayaProject.find(x => x.project_id === a.p_project), anggota = m.frontliners.filter(f => f.project_id === a.p_project), n = anggota.length, num = (k: string) => Number(b?.[k] || 0)
      const per = b && n ? (n * (num('gaji') + num('sewa_motor')) + n * num('hari_kerja') * (num('uang_bensin') + num('uang_makan')) + num('insentif')) / n : 0
      return json(route, anggota.map(f => { const om = m.omzet[f.id] || 0; return { frontliner_id: f.id, omzet: om, total_biaya: per, cost_ratio: om > 0 ? per / om : null } }))
    }
    case 'project_simpan': {
      const sdm = ((a.p_sdm || []) as string[]).map(id => ({ id })), pid: string = a.p_project || 'proj-baru'
      if (!String(a.p_name || '').trim()) return galat(route, 'Nama project wajib diisi.')
      if (m.projects.some(x => x.id !== pid && x.name === a.p_name)) return galat(route, 'Nama project ini sudah ada di cabang ini.')
      if (m.tanpaMigrasi27) return json(route, { code: 'PGRST202', message: 'Could not find the function public.project_simpan in the schema cache', details: null, hint: null }, 404)
      if (a.p_biaya && (Number(a.p_biaya.hari_kerja) < 0 || Number(a.p_biaya.hari_kerja) > 31)) return galat(route, 'Hari kerja harus antara 0 dan 31.')
      for (const x of sdm) { const f = m.frontliners.find(y => y.id === x.id); if (f?.project_id && f.project_id !== pid) return galat(route, `${f.nama} sudah ada di project "${m.projects.find(y => y.id === f.project_id)?.name}". Keluarkan dulu dari project tersebut.`) }
      const ada = m.projects.find(x => x.id === pid); if (ada) ada.name = a.p_name; else m.projects.push({ id: pid, name: a.p_name, cabang_id: 'cab-1' })
      for (const f of m.frontliners) { if (f.project_id === pid && !sdm.some(x => x.id === f.id)) f.project_id = null; if (sdm.some(x => x.id === f.id)) f.project_id = pid }
      if (a.p_biaya) m.biayaProject = m.biayaProject.filter(b => b.project_id !== pid).concat([{ project_id: pid, periode: `${a.p_biaya.periode}-01`.slice(0, 10), hari_kerja: a.p_biaya.hari_kerja, gaji: a.p_biaya.gaji, uang_bensin: a.p_biaya.uang_bensin, uang_makan: a.p_biaya.uang_makan, sewa_motor: a.p_biaya.sewa_motor, insentif: a.p_biaya.insentif }])
      m.produkProject[pid] = a.p_produk; if (pid === 'proj-1') m.fokus = a.p_fokus; else m.fokusLain[pid] = a.p_fokus
      return json(route, pid)
    }
    case 'project_set_member': { const f = m.frontliners.find(x => x.id === a.p_frontliner); if (f) f.project_id = a.p_project; return json(route, null) }
    case 'checkin': {
      if (m.aktif()) return galat(route, 'Masih ada kunjungan yang belum check-out.')
      const baru: Kunjungan = { id: uuid(), outlet_id: a.p_outlet, checkin_at: new Date().toISOString(), checkout_at: null, project_id: m.me.project_id, items: [] }
      m.kunjungan.push(baru); return json(route, baru.id)
    }
    case 'batal_checkin': { const i = m.kunjungan.findIndex(x => x.id === a.p_visit); if (i < 0 || m.kunjungan[i].items.length) return galat(route, 'Kunjungan ini sudah punya penjualan, jadi tidak bisa dibatalkan.'); m.kunjungan.splice(i, 1); return json(route, null) }
    case 'save_sales': {
      if (m.tolakSaveSales) return galat(route, m.tolakSaveSales)
      if (!v || v.checkout_at) return galat(route, 'Kunjungan tidak aktif.')
      v.items = a.p_items; return json(route, null)
    }
    case 'checkout': { if (!v || v.checkout_at) return galat(route, 'Kunjungan tidak aktif.'); v.checkout_at = new Date().toISOString(); return json(route, null) }
    case 'checkout_tertunda': {
      if (m.tanpaFungsiTertunda) return json(route, { code: 'PGRST202', message: 'Could not find the function public.checkout_tertunda(p_at, p_visit) in the schema cache', details: null, hint: null }, 404)
      if (!v || v.checkout_at) return galat(route, 'Kunjungan tidak aktif.')
      v.checkout_at = a.p_at; v.at_klien = a.p_at; return json(route, null)
    }
    case 'outlet_rayon_tambah': {
      if (m.tanpaGanda) return json(route, { code: 'PGRST202', message: 'Could not find the function public.outlet_rayon_tambah(p_outlets, p_rayon) in the schema cache', details: null, hint: null }, 404)
      let n = 0
      for (const id of a.p_outlets as number[]) { const o = m.outlets.find(x => x.id === id); if (o && o.rayon !== a.p_rayon && !m.ganda.some(g => g.outlet_id === id && g.rayon === a.p_rayon)) { m.ganda.push({ outlet_id: id, rayon: a.p_rayon, created_by: m.me.id }); n++ } }
      return json(route, n)
    }
    case 'outlet_rayon_lepas': {
      const sebelum = m.ganda.length; m.ganda = m.ganda.filter(g => !((a.p_outlets as number[]).includes(g.outlet_id) && g.rayon === a.p_rayon)); return json(route, sebelum - m.ganda.length)
    }
    default: return galat(route, `RPC ${fn} belum ditiru`, 'E2E00')
  }
}

function tabel(m: Mock, nama: string, u: URL) {
  const q = u.search
  switch (nama) {
    case 'profiles': return u.searchParams.get('role') === 'eq.frontliner' ? m.frontliners : u.searchParams.get('cabang_id') ? m.akunCabang : [m.me]
    case 'device_sessions': return m.aktifIds.map(user_id => ({ user_id, last_seen: new Date().toISOString() }))
    case 'projects': return m.projects
    case 'outlets': {
      const r = u.searchParams.get('rayon')
      const dalam = r?.startsWith('in.(') ? r.slice(4, -1).split(',').map(Number) : null
      const sel = u.searchParams.get('select') || '', id = u.searchParams.get('id'), ids = id?.startsWith('in.(') ? id.slice(4, -1).split(',').map(Number) : null
      if (sel.includes('outlet_rayon_tambahan') && m.tanpaGanda) return { code: 'PGRST200', message: 'Could not find a relationship between outlets and outlet_rayon_tambahan' }
      const dgn = (o: (typeof m.outlets)[number]) => (sel.includes('outlet_rayon_tambahan') ? { ...o, outlet_rayon_tambahan: m.ganda.filter(g => g.outlet_id === o.id).map(g => ({ rayon: g.rayon })) } : o)
      return m.outlets.filter(o => (ids ? ids.includes(o.id) : !r || (dalam ? dalam.includes(o.rayon) : r === `eq.${o.rayon}`))).map(dgn)
    }
    case 'outlet_rayon_tambahan': {
      if (m.tanpaGanda) return { code: '42P01', message: 'relation "public.outlet_rayon_tambahan" does not exist' }
      const r = u.searchParams.get('rayon'), dalam = r?.startsWith('in.(') ? r.slice(4, -1).split(',').map(Number) : null
      return m.ganda.filter(g => !r || (dalam ? dalam.includes(g.rayon) : r === `eq.${g.rayon}`))
        .map(g => ({ ...g, outlets: m.outlets.find(o => o.id === g.outlet_id) }))
    }
    case 'schedule_taskforce': { const f = (u.searchParams.get('frontliner_id') || '').replace('eq.', ''); return m.jadwal.filter(x => !f || x.frontliner_id === f) }
    case 'products': return m.produk
    case 'project_focus': return [...m.fokus.map(product_id => ({ project_id: 'proj-1', product_id })), ...Object.entries(m.fokusLain).flatMap(([project_id, ids]) => ids.map(product_id => ({ project_id, product_id })))]
    case 'project_products': {
      if (m.tanpaMigrasi26) return { code: '42P01', message: 'relation "public.project_products" does not exist' }
      const pf = (u.searchParams.get('project_id') || '').replace('eq.', '')
      return Object.entries(m.produkProject).filter(([pid]) => !pf || pid === pf).flatMap(([project_id, ids]) => ids.map(product_id => ({ project_id, product_id, products: m.produk.find(x => x.id === product_id) })))
    }
    case 'project_biaya_bulanan': return m.tanpaMigrasi26 || m.tanpaMigrasi27 ? { code: '42P01', message: 'relation "public.project_biaya_bulanan" does not exist' } : m.biayaProject
    case 'cabang': return [{ id: 'cab-1', kode: '0300', nama: 'Pulogadung', tz: 'Asia/Jakarta', schedule_start: m.awalSiklus }]
    case 'settings': { const k = u.searchParams.get('key'); return k === 'eq.stok_enforced' ? [{ value: true }] : k === 'eq.cetak_aktif' ? [{ value: m.cetakAktif }] : [] }
    case 'visits': {
      if (q.includes('fl%3Aprofiles') || q.includes('fl:profiles')) return m.visitAdmin
      if (q.includes('checkout_at=is.null')) { const v = m.aktif(); const o = v && m.outlets.find(x => x.id === v.outlet_id); return v && o ? [{ id: v.id, outlet_id: v.outlet_id, checkin_at: v.checkin_at, project_id: v.project_id, outlets: { name: o.name, address: o.address, lat: o.lat, long: o.long } }] : [] }
      if (q.includes('checkout_at=not.is.null')) { const sel = m.kunjungan.filter(x => x.checkout_at && String(x.outlet_id) === (u.searchParams.get('outlet_id') || '').replace('eq.', '')).slice(-1); return sel.map(x => ({ sales: x.items })) }
      return m.kunjungan.map(x => ({ outlet_id: x.outlet_id }))
    }
    default: return []
  }
}

// Pasang tiruan ke halaman. `masuk: true` menanam sesi login supaya tes tidak perlu mengetik User ID dan password.
export async function pasang(page: Page, m: Mock, opsi: { masuk?: boolean } = { masuk: true }) {
  if (opsi.masuk !== false) await page.addInitScript(([s]) => { localStorage.setItem('taskpro-auth', JSON.stringify(s)); localStorage.setItem('taskpro-claimed', '1') }, [sesi(m)] as const)
  await page.route('**/api/akun', async route => {
    const req = route.request(); const body = JSON.parse(req.postData() || '{}'); m.akunPanggilan.push({ method: req.method(), body })
    if (req.method() === 'PATCH') { const x = m.akunCabang.find(a => a.id === body.id); if (x && body.min_checkout_menit !== undefined) x.min_checkout_menit = body.min_checkout_menit as number; if (x && typeof body.gps_required === 'boolean') x.gps_required = body.gps_required }
    return route.fulfill({ status: 200, contentType: 'application/json', body: '{}' })
  })
  await page.route('**/api/sesi', async route => { const b = JSON.parse(route.request().postData() || '{}'); m.sesiPanggilan.push(b); m.aktifIds = m.aktifIds.filter(x => x !== b.id); return route.fulfill({ status: 200, contentType: 'application/json', body: '{}' }) })
  await page.route(`${SB}/**`, async route => {
    const req = route.request(), u = new URL(req.url()), p = u.pathname
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS })
    if (!m.online) return route.abort('internetdisconnected')
    if (p === '/auth/v1/token') {
      const b = JSON.parse(req.postData() || '{}')
      if (u.searchParams.get('grant_type') === 'password' && b.password !== m.passwordBenar) return json(route, { code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' }, 400)
      return json(route, sesi(m))
    }
    if (p === '/auth/v1/user') return json(route, sesi(m).user)
    if (p === '/auth/v1/logout') return route.fulfill({ status: 204, headers: CORS })
    if (p.startsWith('/rest/v1/rpc/')) return rpc(m, p.split('/').pop()!, JSON.parse(req.postData() || '{}'), route)
    if (p.startsWith('/rest/v1/') && req.method() !== 'GET') {   // tulis ke tabel: hanya project_focus yang punya keadaan
      const t = p.split('/').pop()!
      if (t === 'outlets' && req.method() === 'POST') m.outletMasuk.push(JSON.parse(req.postData() || '[]'))
      if (t === 'project_focus' && req.method() === 'POST') m.fokus.push(JSON.parse(req.postData() || '{}').product_id)
      if (t === 'project_focus' && req.method() === 'DELETE') { const id = (u.searchParams.get('product_id') || '').replace('eq.', ''); m.fokus = m.fokus.filter(x => x !== id) }
      return route.fulfill({ status: req.method() === 'POST' ? 201 : 204, headers: CORS })
    }
    if (p.startsWith('/rest/v1/')) { const t = tabel(m, p.split('/').pop()!, u); return json(route, t, !Array.isArray(t) && t && typeof (t as { code?: unknown }).code === 'string' ? 404 : 200) }   // objek ber-code = galat PostgREST
    return route.fulfill({ status: 404, headers: CORS, body: 'e2e: tidak ditiru' })
  })
}
