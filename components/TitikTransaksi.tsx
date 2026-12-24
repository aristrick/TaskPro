'use client'
import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { fetchAll } from '../lib/rekap'

// Titik kuning = outlet pernah punya penjualan. Semua baris yang tampil ditanyakan sekaligus (per 200 outlet), bukan satu-satu.
const tahu = new Map<number, boolean>(), antre = new Set<number>(), dengar = new Set<() => void>()
let jadwal = false

async function ambil() {
  jadwal = false
  const semua = [...antre]; antre.clear()
  for (let i = 0; i < semua.length; i += 200) {
    const ids = semua.slice(i, i + 200)
    try {
      const rs = await fetchAll((a, b) => supabase.from('visits').select('outlet_id,sales!inner(id)').in('outlet_id', ids).order('id').range(a, b) as any)
      const ada = new Set(rs.map((x: any) => Number(x.outlet_id)))
      ids.forEach(id => tahu.set(id, ada.has(id)))
      dengar.forEach(f => f())
    } catch (e) { console.error('cek transaksi outlet:', e) }   // gagal: titik tidak ditampilkan
  }
}

export default function TitikTransaksi({ id }: { id: number }) {
  const [, segar] = useState(0)
  useEffect(() => {
    const f = () => segar(n => n + 1)
    dengar.add(f)
    if (!tahu.has(id)) { antre.add(id); if (!jadwal) { jadwal = true; setTimeout(ambil, 0) } } else f()
    return () => { dengar.delete(f) }
  }, [id])
  return tahu.get(id) ? <i className="titik-trx" role="img" aria-label="Pernah transaksi" title="Pernah transaksi" /> : null
}
