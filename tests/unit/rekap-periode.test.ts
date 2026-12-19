import { test } from 'node:test'
import assert from 'node:assert/strict'
import { rekapPeriode, SEL_REPORT } from '../../lib/rekap-periode'

const v = (outlet_id: number, nama: string, sales: [string, number, number][]) => ({ outlet_id, outlets: { name: nama, address: 'Jl. ' + nama }, sales: sales.map(([p, qty, value]) => ({ qty, value, products: { product: p } })) })

test('Call = outlet dikunjungi, OC = outlet bertransaksi, EC per produk = outlet unik pembeli', () => {
  const r = rekapPeriode([
    v(1, 'A', [['MIE', 2, 20], ['KOPI', 1, 10]]),
    v(1, 'A', [['MIE', 3, 30]]),          // kunjungan ke-2 outlet yang sama (hari lain)
    v(2, 'B', [['MIE', 1, 10]]),
    v(3, 'C', []),                         // dikunjungi tanpa transaksi
  ])
  assert.equal(r.call, 3); assert.equal(r.oc, 2); assert.equal(r.qty, 7); assert.equal(r.value, 70)
  assert.deepEqual(r.produk.map(p => [p.name, p.ec, p.qty, p.value]), [['MIE', 2, 6, 60], ['KOPI', 1, 1, 10]])
})

test('outlet bertransaksi: alamat, total, rincian produk digabung per outlet, terbesar dulu', () => {
  const r = rekapPeriode([v(1, 'A', [['MIE', 2, 20], ['KOPI', 1, 10]]), v(1, 'A', [['MIE', 3, 30]]), v(2, 'B', [['MIE', 1, 100]])])
  assert.deepEqual(r.outlets.map(o => [o.name, o.address, o.value]), [['B', 'Jl. B', 100], ['A', 'Jl. A', 60]])
  assert.deepEqual(r.outlets[1].prod, [{ name: 'MIE', qty: 5, value: 50 }, { name: 'KOPI', qty: 1, value: 10 }])
})

test('tanpa kunjungan: semua nol', () => {
  const r = rekapPeriode([]); assert.deepEqual([r.call, r.oc, r.qty, r.value, r.produk.length, r.outlets.length], [0, 0, 0, 0, 0, 0])
})

test('query Report mengambil outlet_id (tanpa itu semua outlet tergabung jadi satu)', () => {
  assert.ok(SEL_REPORT.split(',').includes('outlet_id'))
})

test('beberapa outlet berbeda tidak boleh tergabung', () => {
  const r = rekapPeriode([v(11, 'A', [['MIE', 1, 10]]), v(12, 'B', [['MIE', 1, 10]]), v(13, 'C', [['MIE', 1, 10]])])
  assert.equal(r.outlets.length, 3); assert.equal(r.call, 3); assert.equal(r.oc, 3); assert.equal(r.produk[0].ec, 3)
})
