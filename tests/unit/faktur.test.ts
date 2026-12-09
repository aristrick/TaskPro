import { test } from 'node:test'
import assert from 'node:assert/strict'
import { susunStruk } from '../../lib/struk'
import type { Kunjungan, Me, Produk } from '../../lib/types'

const me = { id: 'u1', nama: 'Roby', user_id: '5200-TMTB03' } as unknown as Me
const produk = [{ id: 'p1', product: 'BONTEH', price: 2000 }] as Produk[]
const visit = (no?: string | null) => ({ id: 'abcdef12-0000-0000-0000-000000000000', outlet_id: 1, checkin_at: '2026-10-27T09:00:00Z', project_id: null, no_faktur: no, outlets: { name: 'WR ROBY', address: 'jln sentosa', code: '5200-98021012', lat: 0, long: 0 } }) as Kunjungan
const buat = (v: Kunjungan) => susunStruk({ judul: 'FAKTUR PENJUALAN', footer: '', visit: v, me, produk, qty: { p1: 10 }, tz: 'Asia/Jakarta' })

test('struk memakai nomor faktur berurutan dari database', () => {
  assert.equal(buat(visit('101178799_0007602.1001'))?.nomor, '101178799_0007602.1001')
})
test('tanpa migrasi 25 (belum ada no_faktur) dipakai nomor cadangan dari ID kunjungan', () => {
  assert.equal(buat(visit(null))?.nomor, 'ABCDEF12'); assert.equal(buat(visit(undefined))?.nomor, 'ABCDEF12')
})
