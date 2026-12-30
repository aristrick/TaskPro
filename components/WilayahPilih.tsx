'use client'
import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { PROVINSI } from '../lib/wilayah'
import Pilih from './ui/Pilih'

export type Wilayah = { province_name: string; city_name: string; district: string; village: string }

// null = sedang dimuat, 'gagal' = tidak bisa diambil (kolom berubah jadi ketik manual).
function useDaftar(prov: string, kota?: string, kec?: string, aktif = true) {
  const [d, setD] = useState<string[] | null | 'gagal'>([])
  useEffect(() => {
    if (!aktif || !prov) { setD([]); return }
    let batal = false
    setD(null)
    ;(async () => {
      try {
        const { data } = await supabase.auth.getSession()
        const q = new URLSearchParams({ prov, ...(kota ? { kota } : {}), ...(kec ? { kec } : {}) })
        const r = await fetch(`/api/wilayah?${q}`, { headers: { Authorization: 'Bearer ' + data.session?.access_token } })
        if (!r.ok) throw new Error()
        const list = await r.json()
        if (!batal) setD(list)
      } catch { if (!batal) setD('gagal') }
    })()
    return () => { batal = true }
  }, [prov, kota, kec, aktif])
  return d
}

function Kolom({ no, label, value, daftar, tunggu, onPilih }: { no: number; label: string; value: string; daftar: string[] | null | 'gagal'; tunggu: string; onPilih: (v: string) => void }) {
  const list = Array.isArray(daftar) ? daftar : []
  const opsi = value && !list.includes(value) ? [value, ...list] : list   // nilai dari peta/data lama tetap tampil walau tidak ada di daftar
  return <div className="fld wil">
    <span className="label wil-lbl"><i className={`wil-no ${value ? 'isi' : ''}`} aria-hidden="true">{no}</i>{label}</span>
    {daftar === 'gagal'
      ? <input aria-label={label} value={value} onChange={e => onPilih(e.target.value)} placeholder="Ketik manual" />
      : <Pilih aria-label={label} selaluCari cariPlaceholder={`Cari ${label.toLowerCase()}…`} disabled={!!tunggu} value={value} onChange={e => onPilih(e.target.value)}>
          <option value="">{tunggu || (daftar === null ? 'Memuat…' : `Pilih ${label.toLowerCase()}`)}</option>
          {opsi.map(x => <option key={x} value={x}>{x}</option>)}
        </Pilih>}
  </div>
}

// Pilihan berurutan: mengganti tingkat atas mengosongkan tingkat di bawahnya.
export default function WilayahPilih({ nilai, onUbah }: { nilai: Wilayah; onUbah: (w: Partial<Wilayah>) => void }) {
  const { province_name: p, city_name: c, district: d, village: v } = nilai
  const kota = useDaftar(p)
  const kec = useDaftar(p, c, undefined, !!c)
  const kel = useDaftar(p, c, d, !!c && !!d)
  return <div className="wil-grid">
    <Kolom no={1} label="Provinsi" value={p} daftar={PROVINSI} tunggu="" onPilih={x => x !== p && onUbah({ province_name: x, city_name: '', district: '', village: '' })} />
    <Kolom no={2} label="Kota" value={c} daftar={kota} tunggu={!p && !c ? 'Isi nomor 1' : ''} onPilih={x => onUbah({ city_name: x, district: '', village: '' })} />
    <Kolom no={3} label="Kecamatan" value={d} daftar={kec} tunggu={!c && !d ? 'Isi nomor 2' : ''} onPilih={x => onUbah({ district: x, village: '' })} />
    <Kolom no={4} label="Kelurahan" value={v} daftar={kel} tunggu={!d && !v ? 'Isi nomor 3' : ''} onPilih={x => onUbah({ village: x })} />
  </div>
}
