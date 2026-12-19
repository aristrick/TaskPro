import { test } from 'node:test'
import assert from 'node:assert/strict'
import { barisSingle, barisPerFrontliner, teksBentrok, type InfoClone } from '../../lib/klon-data'

const o1 = { id: 1, kode_md: 'A', rayon: 1, name: 'Warung 1' }, o2 = { id: 2, kode_md: 'A', rayon: 2, name: 'Warung 2' }
const info: Record<number, InfoClone> = { 1: { outlet_id: 1, jumlah: 2, kode_mds: 'A / B', frontliners: 'Andi / Budi', projects: 'P1 / P2', produk_bentrok: 'MIE' } }
const nama = { A: 'Andi', B: 'Budi' }

test('single counting: satu baris per outlet, cloning diberi keterangan lengkap', () => {
  const r = barisSingle([o1, o2], info)
  assert.equal(r.length, 2)
  assert.deepEqual(r[0]._klon, { 'Status Cloning': 'Cloning', 'Jumlah Frontliner': 2, 'Kode MD': 'A / B', 'Nama Frontliner': 'Andi / Budi', Project: 'P1 / P2', 'Produk Bentrok': 'MIE' })
  assert.equal(r[1]._klon['Status Cloning'], 'Single'); assert.equal(r[1]._klon['Jumlah Frontliner'], 1)
})

test('per frontliner: outlet cloning muncul untuk kedua frontliner, rayon clone dipakai', () => {
  const klon = [{ outlet_id: 1, kode_md: 'B', rayon: 5 }]
  const semua = barisPerFrontliner([o1, o2], klon, info, nama)
  assert.equal(semua.length, 3)   // o1 untuk A dan B, o2 untuk A
  const b = semua.find(x => x.id === 1 && x.kode_md === 'B')!
  assert.equal(b.rayon, 5); assert.equal(b._klon['Status Cloning'], 'Cloning'); assert.match(String(b._klon['Di-cover juga oleh']), /Andi \(A\)/)
  const hanyaB = barisPerFrontliner([o1, o2], klon, info, nama, 'B')
  assert.deepEqual(hanyaB.map(x => x.id), [1])
  assert.equal(barisPerFrontliner([o1, o2], klon, info, nama, 'A').length, 2)
})

test('teks bentrok merangkum outlet, frontliner, dan produk', () => {
  assert.deepEqual(teksBentrok([{ outlet_id: 1, nama: 'W1', kode_md: 'B', produk: ['MIE', 'KOPI'] }]), ['W1 (B): MIE, KOPI'])
})
