'use client'
// Hook untuk layar frontliner (/m). Dipisah dari halaman agar tiap bagian punya satu tanggung jawab dan bisa dibaca sendiri.
import { useCallback, useEffect, useRef, useState } from 'react'
import { idOutletRayon } from '../../lib/sisir'
import { supabase } from '../../lib/supabase'
import { produkProject } from '../../lib/produk'
import { startOfDay } from '../../lib/rekap'
import { kirimSemua, muat, type Hasil } from '../../lib/outbox'
import type { Kunjungan, Me, Outlet, Posisi, Produk, StokMap } from '../../lib/types'
import type { Snap } from '../../lib/snapshot'
import { bacaJadwalHariIni, gabungRayon, type JadwalHariIni } from '../../lib/jadwal'
import { tahanMin } from '../../lib/hp'

export type Qty = Record<string, number>
const draftKey = (id: string) => `taskpro-draft-${id}`
const SEL_GANDA = '*,outlet_rayon_tambahan(rayon,created_by)'
export { draftKey }

// Izin dan posisi GPS.
export function useGps() {
  const [pos, setPos] = useState<Posisi | null>(null)
  const [gps, setGps] = useState<'wait' | 'ok' | 'denied' | 'nogeo'>('wait')
  const [lokMuat, setLokMuat] = useState(false)   // true selama lokasi sedang diambil/diperbarui (untuk animasi di tombol)
  const getPos = useCallback(() => {
    if (!navigator.geolocation) return setGps('nogeo')
    setGps('wait'); setLokMuat(true)
    const mulai = Date.now()
    navigator.geolocation.getCurrentPosition(
      async p => { await tahanMin(mulai); setPos({ lat: p.coords.latitude, lng: p.coords.longitude }); setGps('ok'); setLokMuat(false) },
      async () => { await tahanMin(mulai); setGps('denied'); setLokMuat(false) }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 })
  }, [])
  return { pos, setPos, gps, getPos, lokMuat }
}

// Jadwal rayon hari ini (Schedule Taskforce, migrasi 19). Dibaca ulang tiap aplikasi kembali ke layar dan tiap 5 menit, supaya
// perubahan jadwal atau kunci dari MDM/RMDM sampai ke HP tanpa harus login ulang. Tanpa migrasi 19 atau tanpa sinyal: nilai terakhir
// dipakai (awalnya "tidak terkunci"), jadi aplikasi tidak pernah macet karena jadwal. Server tetap menjaga aturannya sendiri.
export function useJadwal(me: Me | null, offline: boolean) {
  const [jadwal, setJadwal] = useState<JadwalHariIni | null>(null)
  const [siap, setSiap] = useState(false)
  const muat = useCallback(async () => {
    const { data, error } = await supabase.rpc('jadwal_hari_ini')
    if (!error) setJadwal(bacaJadwalHariIni(data))
    setSiap(true)
  }, [])
  useEffect(() => {
    if (!me || offline) return
    muat()
    const batas = setTimeout(() => setSiap(true), 4000)   // sinyal sangat lemah: jangan menahan daftar outlet terlalu lama
    const vis = () => { if (document.visibilityState === 'visible') muat() }
    document.addEventListener('visibilitychange', vis); const t = setInterval(muat, 300000)
    return () => { clearTimeout(batas); clearInterval(t); document.removeEventListener('visibilitychange', vis) }
  }, [me?.id, offline, muat])   // eslint-disable-line react-hooks/exhaustive-deps
  return { jadwal, siap, muat }
}

// Daftar outlet rayon terpilih dan penanda outlet yang sudah dikunjungi hari ini.
// `kunci`: rayon yang dikunci jadwal (mis. "5,6"). null = tidak terkunci (rayon dipilih frontliner), '' = terkunci tetapi tidak ada jadwal hari ini,
// undefined = belum diketahui (daftar belum dimuat, supaya tidak sempat menampilkan rayon bebas lalu berganti).
export function useOutlets(me: Me | null, visitId: string | undefined, tz: string, kunci?: string | null) {
  const [rayon, setRayon] = useState(1)
  const [rows, setRows] = useState<Outlet[]>([])
  const [loading, setLoading] = useState(true)
  const [visited, setVisited] = useState<Set<number>>(new Set())
  const [perRayon, setPerRayon] = useState<Record<number, number>>({})   // jumlah outlet yang sudah dikunjungi hari ini, per rayon
  const urutan = useRef(0)
  const [segar, setSegar] = useState(0)   // naik tiap tarik-muat-ulang: penanda kunjungan hari ini dibaca ulang
  useEffect(() => { setRows([]) }, [kunci])
  const load = useCallback((keep?: boolean) => {
    if (!me || kunci === undefined) return
    if (keep !== true) setLoading(true)
    const no = ++urutan.current   // ganti pilihan Rayon/Sisir: hasil bacaan lama yang terlambat diabaikan
    if (kunci?.startsWith('sisir')) {   // sistem sisir: daftar harian = outlet baru hari ini + outlet lama yang dipanggil + yang sudah dikunjungi
      ;(async () => {
        const [, hariIni, ry = ''] = kunci.split(':'), mulai = startOfDay(tz)
        const diRayon = await idOutletRayon(me, ry.split(',').filter(Boolean).map(Number))
        const [baru, dipanggil, kunjungan] = await Promise.all([
          supabase.from('outlets').select('id').eq('created_by', me.id).gte('created_at', mulai),
          supabase.from('daftar_sisir').select('outlet_id').eq('tanggal', hariIni),
          supabase.from('visits').select('outlet_id').eq('frontliner_id', me.id).gte('checkin_at', mulai)])
        const idBaru = new Set((baru.data || []).map((x: { id: number }) => x.id))
        const idPanggil = new Set((dipanggil.data || []).map((x: { outlet_id: number }) => x.outlet_id))
        const ids = [...new Set([...idBaru, ...[...(dipanggil.data || []), ...(kunjungan.data || [])].map((x: { outlet_id: number }) => x.outlet_id)])]
        let all: Outlet[] = []
        for (let i = 0; i < ids.length; i += 150) {
          const { data } = await supabase.from('outlets').select('*').eq('status', 'AKTIF').in('id', ids.slice(i, i + 150))
          all = all.concat((data || []) as Outlet[])
        }
        if (no !== urutan.current) return
        const murni = kunci.startsWith('sisir-saja')
        setRows(all.filter(o => (!murni || o.sisir_pada) && (idBaru.has(o.id) || !diRayon.has(o.id))).map(o => ({ ...o, baru: idBaru.has(o.id), dipanggil: idPanggil.has(o.id) }))); setLoading(false)
      })()
      return
    }
    const kunciRayon = kunci === null ? null : kunci.split(',').filter(Boolean).map(Number)
    if (kunciRayon && !kunciRayon.length) { setRows([]); setLoading(false); return }   // terkunci dan hari ini tanpa jadwal
    // dibaca berhalaman (1000 per permintaan) agar rayon besar tidak terpotong diam-diam
    ;(async () => {
      const daftar = kunciRayon ?? [rayon]
      // Outlet ganda (migrasi 24): tiap outlet ikut membawa rayon tambahannya. Jika tabelnya belum ada, bacaan ini gagal dan dipakai bacaan lama.
      const baca = async (sel: string) => {
        let all: Outlet[] = [], gagal = false
        for (let f = 0; ; f += 1000) {
          const q = supabase.from('outlets').select(sel).eq('kode_md', me.user_id).eq('status', 'AKTIF')
          const { data, error } = await (kunciRayon ? q.in('rayon', kunciRayon) : q.eq('rayon', rayon)).order('id').range(f, f + 999)
          if (error) { gagal = true; break }
          all = all.concat((data || []) as unknown as Outlet[]); if (!data || data.length < 1000) break
        }
        return { all, gagal }
      }
      const awal = await baca(SEL_GANDA)
      let all = awal.all
      if (awal.gagal) { const polos = (await baca('*')).all; if (no === urutan.current) { setRows(polos); setLoading(false) } return }
      // outlet dari rayon lain yang dimasukkan ke rayon yang sedang dibuka
      const { data: ex } = await supabase.from('outlet_rayon_tambahan').select('outlet_id').in('rayon', daftar)
      const ada = new Set(all.map(o => o.id)), ids = [...new Set((ex || []).map((x: { outlet_id: number }) => x.outlet_id))].filter(id => !ada.has(id))
      for (let i = 0; i < ids.length; i += 150) {
        const { data } = await supabase.from('outlets').select(SEL_GANDA).eq('kode_md', me.user_id).eq('status', 'AKTIF').in('id', ids.slice(i, i + 150))
        all = all.concat((data || []) as unknown as Outlet[])
      }
      // Outlet cloning (migrasi 31): outlet milik frontliner lain yang juga saya cover. Rayon yang berlaku = rayon clone (jika diisi), bukan rayon pemilik asli.
      // Jika tabelnya belum ada, bacaan gagal dan diabaikan.
      const { data: kl } = await supabase.from('outlet_clone').select('outlet_id,rayon').eq('kode_md', me.user_id)
      const klonRayon: Record<number, number | null> = Object.fromEntries(((kl || []) as { outlet_id: number; rayon: number | null }[]).map(x => [x.outlet_id, x.rayon]))
      const idKlon = Object.keys(klonRayon).map(Number).filter(id => !all.some(o => o.id === id))
      for (let i = 0; i < idKlon.length; i += 150) {
        const { data } = await supabase.from('outlets').select(SEL_GANDA).eq('status', 'AKTIF').in('id', idKlon.slice(i, i + 150))
        for (const o of (data || []) as unknown as Outlet[]) {
          const r = klonRayon[o.id] ?? o.rayon
          if (r != null && (kunciRayon ? kunciRayon.includes(r) : r === rayon)) all.push({ ...o, rayon: r, klon: true } as Outlet)
        }
      }
      if (no !== urutan.current) return
      setRows(all.map(({ outlet_rayon_tambahan: t, ...o }) => ({ ...o, rayons: gabungRayon(o.rayon, t as { rayon: number }[] | null), tambahan: t || [] } as Outlet))); setLoading(false)
    })()
  }, [me, rayon, kunci, tz])
  useEffect(() => { load() }, [load])
  useEffect(() => {
    if (me) supabase.from('visits').select('outlet_id').eq('frontliner_id', me.id).gte('checkin_at', startOfDay(tz))
      .then(async ({ data }) => {
        const ids = [...new Set((data || []).map((x: { outlet_id: number }) => x.outlet_id))]
        setVisited(new Set(ids))
        if (!ids.length) return setPerRayon({})
        const { data: o } = await supabase.from('outlets').select('id,rayon').in('id', ids)
        const c: Record<number, number> = {}; (o || []).forEach((r: { rayon: number | null }) => { if (r.rayon) c[r.rayon] = (c[r.rayon] || 0) + 1 })
        setPerRayon(c)
      })
  }, [me, visitId, tz, segar])
  return { rayon, setRayon, rows, loading, load, visited, perRayon, segarkanKunjungan: () => setSegar(n => n + 1) }
}

// Stok pembawaan hari ini. Penjualan tidak boleh melebihi stok (dijaga juga di database). `cadangan`: salinan terakhir jika sedang offline.
export function useStok(me: Me | null, visitId: string | undefined, cadangan?: Pick<Snap, 'stok' | 'stokOn'> | null) {
  const [stok, setStok] = useState<StokMap>({})
  const [stokOn, setStokOn] = useState(true)            // saklar MDM di halaman Home
  const [missing, setMissing] = useState(false)         // migrasi 09 belum dijalankan: jangan memblokir
  const [siap, setSiap] = useState(false)
  const [tick, setTick] = useState(0)
  useEffect(() => {
    if (!me) return
    if (cadangan) { setStok(cadangan.stok); setStokOn(cadangan.stokOn); setSiap(true); return }   // mode offline: pakai salinan, tanpa menunggu jaringan
    let off = false; setSiap(false)
    supabase.rpc('stok_hari_ini', visitId ? { p_exclude: visitId } : {}).then(({ data, error }) => {
      if (off) return
      if (error) setMissing(true)
      setStok(Object.fromEntries((data || []).map((x: { product_id: string; dibawa: number; terjual: number }) => [x.product_id, { dibawa: x.dibawa, terjual: x.terjual }]))); setSiap(true)
    })
    return () => { off = true }
  }, [me, visitId, tick, !!cadangan])   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (me && !cadangan) supabase.from('settings').select('value').eq('key', 'stok_enforced').maybeSingle().then(({ data }) => { if (data) setStokOn(data.value === true) }) }, [me])
  const enforce = stokOn && !missing
  const sisaOf = (id: string) => (enforce ? Math.max(0, (stok[id]?.dibawa || 0) - (stok[id]?.terjual || 0)) : 9999)
  return { stok, stokOn, siap, enforce, sisaOf, segarkan: () => setTick(t => t + 1) }
}

// Draf penjualan: tersimpan otomatis per kunjungan, pulih saat halaman dimuat ulang, dan dihapus setelah check-out terkirim.
export function useDraft(visitId: string | undefined, qty: Qty, setQty: (q: Qty) => void) {
  const [draftId, setDraftId] = useState('')
  useEffect(() => {
    try {   // buang draf yang sudah lebih dari 3 hari
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const k = localStorage.key(i)!
        if (k.startsWith('taskpro-draft-')) { const d = JSON.parse(localStorage.getItem(k) || '{}'); if (!d.t || Date.now() - d.t > 3 * 864e5) localStorage.removeItem(k) }
      }
    } catch { /* abaikan */ }
  }, [])
  useEffect(() => {
    if (!visitId) { setDraftId(''); return }
    try { const d = JSON.parse(localStorage.getItem(draftKey(visitId)) || 'null'); if (d?.qty) setQty(d.qty) } catch { /* abaikan */ }
    setDraftId(visitId)
  }, [visitId])   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!visitId || draftId !== visitId) return
    try {
      if (Object.values(qty).some(v => v > 0)) localStorage.setItem(draftKey(visitId), JSON.stringify({ qty, t: Date.now() }))
      else localStorage.removeItem(draftKey(visitId))
    } catch { /* abaikan */ }
  }, [qty, draftId, visitId])
}

// Data pendukung kunjungan berjalan: daftar produk, jumlah kunjungan terakhir di outlet itu, produk fokus project, dan batas check-out.
// `cadangan`: salinan terakhir yang dipakai jika jaringan tidak ada.
export function useKonteks(me: Me | null, visit: Kunjungan | null, cadangan?: Snap | null) {
  const [products, setProducts] = useState<Produk[]>([])
  const [siap, setSiap] = useState(false)
  const [last, setLast] = useState<Qty>({})
  const [focusIds, setFocusIds] = useState<Set<string>>(new Set())   // produk fokus project frontliner (satu project saja)
  const [minCo, setMinCo] = useState(0)                               // batas minimal check-out (menit) yang diatur MDS/RMDM/MDM
  useEffect(() => {
    if (!visit || !me) return
    if (cadangan) { setProducts(cadangan.products); setSiap(true); return }                    // mode offline: pakai salinan, tanpa menunggu jaringan
    setSiap(false)
    // Produk mengikuti project: yang tercatat saat check-in (sama dengan yang dicek server saat menyimpan penjualan), atau project sekarang bila belum ada.
    ;(async () => {
      let pid = visit.project_id
      if (!pid) { const { data } = await supabase.from('profiles').select('project_id').eq('id', me.id).maybeSingle(); pid = data?.project_id }
      const daftar = await produkProject(pid)
      setProducts(daftar); setSiap(true)
    })()
    supabase.from('visits').select('sales(product_id,qty)').eq('outlet_id', visit.outlet_id).eq('frontliner_id', me.id).not('checkout_at', 'is', null)
      .order('checkin_at', { ascending: false }).limit(1).then(({ data }) => setLast(Object.fromEntries(((data?.[0] as { sales?: { product_id: string; qty: number }[] })?.sales || []).map(x => [x.product_id, x.qty]))))
  }, [visit?.id])   // eslint-disable-line react-hooks/exhaustive-deps
  // Produk fokus mengikuti project frontliner: saat kunjungan berjalan memakai project yang tercatat saat check-in
  useEffect(() => {
    if (!me) return
    if (cadangan) { setFocusIds(new Set(cadangan.focus)); return }
    let off = false
    ;(async () => {
      let pid = visit?.project_id
      if (!visit) { const { data } = await supabase.from('profiles').select('project_id').eq('id', me.id).maybeSingle(); pid = data?.project_id }
      if (!pid) { if (!off) setFocusIds(new Set()); return }
      const { data, error } = await supabase.from('project_focus').select('product_id').eq('project_id', pid)
      if (!off) setFocusIds(new Set(error ? [] : (data || []).map((x: { product_id: string }) => x.product_id)))
    })()
    return () => { off = true }
  }, [me?.id, visit?.id, !!cadangan])   // eslint-disable-line react-hooks/exhaustive-deps
  // Batas check-out: ambil nilai terbaru saat kunjungan dimulai. Server tetap menolak check-out yang terlalu cepat.
  useEffect(() => {
    if (visit && me && cadangan) setMinCo(cadangan.minCo)
    else if (visit && me) supabase.from('profiles').select('min_checkout_menit').eq('id', me.id).maybeSingle().then(({ data, error }) => setMinCo(error ? 0 : Number(data?.min_checkout_menit) || 0))
    else setMinCo(0)
  }, [visit?.id])   // eslint-disable-line react-hooks/exhaustive-deps
  return { products, siap, last, focusIds, minCo }
}

// Antrean check-out (lib/outbox): kirim ulang otomatis saat online, tiap 30 detik, dan saat aplikasi kembali ke layar.
export function useAntrean(aktif: boolean, onHasil: (h: Hasil) => void) {
  const [n, setN] = useState(0)
  const [mengirim, setMengirim] = useState(false)
  const kirim = useCallback(async () => {
    if (!muat().length) { setN(0); return }
    setMengirim(true)
    try { const h = await kirimSemua(supabase); setN(muat().length); if (h.terkirim.length || h.ditolak.length) onHasil(h) } finally { setMengirim(false) }
  }, [onHasil])
  useEffect(() => {
    setN(muat().length)
    if (!aktif) return
    kirim(); const t = setInterval(kirim, 30000)
    const vis = () => { if (document.visibilityState === 'visible') kirim() }
    window.addEventListener('online', kirim); document.addEventListener('visibilitychange', vis)
    return () => { clearInterval(t); window.removeEventListener('online', kirim); document.removeEventListener('visibilitychange', vis) }
  }, [aktif, kirim])
  return { n, mengirim, kirim, segarkan: () => setN(muat().length) }
}
