import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { saring } from '../../components/Combobox'
import AkunCard, { type Cabang } from '../../components/mds/AkunCard'

const noop = () => {}
const cabang: Cabang[] = [{ id: 'c1', kode: '0300', nama: 'Pulogadung', mds_id: 'm1', rmdm_id: 'r1' }, { id: 'c2', kode: '0100', nama: 'Sunter', mds_id: null, rmdm_id: 'r1' }]
test('kartu akun: tombol berisiko ada di kaki kartu, terpisah dari nama (tidak saling menimpa)', () => {
  const html = renderToStaticMarkup(h(AkunCard, { m: { id: 'r1', user_id: 'JBK31.MDGT', nama: 'Agus Ruchmantaya', role: 'rmdm' }, cabang, bebasMds: [], bebasR: [], viewerRole: 'mdm', status: h('span', null, 'STATUS'), bisaPaksa: true, onHapus: noop, onPaksa: noop, onOp: noop }))
  const header = html.slice(html.indexOf('<header'), html.indexOf('</header>')), foot = html.slice(html.indexOf('<footer'))
  assert.match(header, /Agus Ruchmantaya/); assert.match(header, /STATUS/); assert.doesNotMatch(header, /Logout paksa|Hapus/)
  assert.match(foot, /Logout paksa/); assert.match(foot, /Hapus/)
})

test('kartu akun MDS: Lepas cabang sejajar dengan Hapus di kaki kartu; pilihan pindah punya label jelas', () => {
  const html = renderToStaticMarkup(h(AkunCard, { m: { id: 'm1', user_id: 'PULOGADUNG.MDGT', nama: 'Aris', role: 'mds' }, cabang, bebasMds: [cabang[1]], bebasR: [], viewerRole: 'mdm', status: null, bisaPaksa: false, onHapus: noop, onPaksa: noop, onOp: noop }))
  const foot = html.slice(html.indexOf('<footer')), body = html.slice(0, html.indexOf('<footer'))
  assert.match(foot, /Lepas cabang/); assert.match(foot, /Hapus/); assert.doesNotMatch(body, /Lepas cabang/)
  assert.match(body, /<span class="label">Pindah ke cabang lain<\/span>/); assert.match(body, /Pilih cabang tujuan/)
})
test('kartu akun RMDM: cabang berupa daftar baris seragam dengan tombol Lepas di tiap baris', () => {
  const html = renderToStaticMarkup(h(AkunCard, { m: { id: 'r1', user_id: 'JBK31.MDGT', nama: 'Agus', role: 'rmdm' }, cabang, bebasMds: [], bebasR: [], viewerRole: 'mdm', status: null, bisaPaksa: false, onHapus: noop, onPaksa: noop, onOp: noop }))
  assert.equal((html.match(/class="lrow"/g) || []).length, 2); assert.equal((html.match(/class="lrow-act"/g) || []).length, 2); assert.match(html, /aria-label="Lepas 0300"/)
})

test('pencarian pilihan: huruf besar/kecil diabaikan, cocok di nama maupun User ID, dibatasi jumlahnya', () => {
  const o = [{ value: '1', label: 'Marianah', sub: '0100-TMTB01' }, { value: '2', label: 'Budi Santoso', sub: '0100-TMTB02' }, { value: '3', label: 'Sari', sub: '0300-TMTB05' }]
  assert.deepEqual(saring(o, 'budi').map(x => x.value), ['2']); assert.deepEqual(saring(o, '0300').map(x => x.value), ['3']); assert.deepEqual(saring(o, '  ').length, 3)
  assert.deepEqual(saring(o, 'xyz'), []); assert.equal(saring(Array.from({ length: 300 }, (_, i) => ({ value: String(i), label: 'P' + i })), '').length, 100)
})
