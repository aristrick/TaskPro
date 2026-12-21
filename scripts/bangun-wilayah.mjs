// Membuat lib/wilayah-data.json dari daftar kode wilayah Kemendagri (https://github.com/cahyadsn/wilayah, db/wilayah.sql, lisensi MIT).
// Pemakaian:  node scripts/bangun-wilayah.mjs path/ke/wilayah.sql
// Isi: [provinsi, kota/kabupaten, { kecamatan: [kelurahan/desa, ...] }]. Dipakai server (lib/wilayah-cari.ts) untuk mengisi Kecamatan.
import { readFileSync, writeFileSync } from 'node:fs'
const src = readFileSync(process.argv[2], 'utf8')
const prov = {}, kota = {}, kec = {}, kel = []
for (const m of src.matchAll(/^\('([\d.]+)','((?:[^']|'')*)'\)/gm)) {
  const k = m[1], nama = m[2].replace(/''/g, "'")
  if (k.length === 2) prov[k] = nama
  else if (k.length === 5) kota[k] = nama
  else if (k.length === 8) kec[k] = nama
  else if (k.length === 13) kel.push([k, nama])
}
const per = {}
for (const [k, nama] of kel) {
  const kc = k.slice(0, 8), kt = k.slice(0, 5)
  if (!kec[kc] || !kota[kt]) continue
  const o = per[kt] ??= {}
  ;(o[kec[kc]] ??= []).push(nama)
}
const d = Object.keys(per).sort().map(kt => [prov[kt.slice(0, 2)], kota[kt], per[kt]])
writeFileSync(new URL('../lib/wilayah-data.json', import.meta.url), JSON.stringify(d))
console.log(`${Object.keys(prov).length} provinsi, ${d.length} kota/kabupaten, ${Object.keys(kec).length} kecamatan, ${kel.length} kelurahan/desa`)
