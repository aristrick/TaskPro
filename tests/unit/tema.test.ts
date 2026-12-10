import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { TEMA, temaValid, infoTema } from '../../lib/tema'
import { Pola, HiasanLogin, LencanaTema, SapaanTema, CaptionTema } from '../../components/TemaProvider'

const css = readFileSync('app/globals.css', 'utf8'), migrasi = readFileSync('29_migration.sql', 'utf8')
const lain = TEMA.filter(t => t.id !== 'default')

test('tema: nilai tak dikenal kembali ke Default, id unik, Default ada di urutan pertama', () => {
  assert.equal(temaValid('batik'), 'batik'); assert.equal(temaValid('ngawur'), 'default'); assert.equal(temaValid(null), 'default'); assert.equal(temaValid(undefined), 'default')
  assert.equal(new Set(TEMA.map(t => t.id)).size, TEMA.length); assert.equal(TEMA[0].id, 'default'); assert.equal(infoTema('x').id, 'default')
})

test('tema: tiap tema non-default punya palet CSS lengkap (variabel utama) dan warna contoh', () => {
  for (const t of lain) {
    const m = css.match(new RegExp(`html\\[data-tema="${t.id}"\\]\\{([^}]*)\\}`)); assert.ok(m, `palet ${t.id} ada di globals.css`)
    for (const v of ['--navy', '--navy-700', '--navy-100', '--bg', '--surface', '--line', '--teal', '--teal-700', '--teal-100', '--text', '--muted', '--tema-login', '--tema-strip']) assert.match(m![1], new RegExp(`${v}:`), `${t.id} punya ${v}`)
    assert.equal(t.warna.length, 3); assert.ok(t.lencana && t.sapaan && t.caption)
  }
})

test('tema: warna makna (ok, bahaya, peringatan) tidak ditimpa tema, supaya status tetap jelas', () => {
  for (const m of css.matchAll(/html\[data-tema="[a-z]+"\]\{([^}]*)\}/g)) for (const v of ['--ok', '--danger', '--warn']) assert.doesNotMatch(m[1], new RegExp(`${v}[:-]`))
})

test('tema: daftar tema di migrasi 29 sama dengan daftar di aplikasi (database menolak nilai di luar daftar)', () => {
  const daftar = [...migrasi.match(/not in \(([^)]*)\)/)![1].matchAll(/'([a-z]+)'/g)].map(x => x[1])
  assert.deepEqual([...daftar].sort(), TEMA.map(t => t.id).sort())
  assert.match(migrasi, /create policy settings_read_tema on settings for select to anon using \(key = 'tema'\)/)   // hanya baris tema yang terbuka tanpa login
  assert.doesNotMatch(migrasi, /for (insert|update|delete|all)/)                                                    // tidak membuka tulis; hanya MDM lewat kebijakan lama
})

test('tema: hiasan dan lencana tampil per tema, Default polos', () => {
  assert.equal(renderToStaticMarkup(h(HiasanLogin, { id: 'default' })), ''); assert.equal(renderToStaticMarkup(h(LencanaTema, { id: 'default' })), '')
  assert.equal(renderToStaticMarkup(h(CaptionTema, { id: 'default' })), '')
  for (const t of lain) {
    assert.match(renderToStaticMarkup(h(LencanaTema, { id: t.id })), new RegExp(t.lencana.replace('&', '&amp;')))
    assert.match(renderToStaticMarkup(h(SapaanTema, { id: t.id })), /tl-sapaan/); assert.match(renderToStaticMarkup(h(HiasanLogin, { id: t.id })), /tl-login/)
  }
  assert.match(renderToStaticMarkup(h(Pola, { id: 'batik' })), /<pattern/); assert.match(renderToStaticMarkup(h(Pola, { id: 'pahlawan' })), /polygon/)
  assert.match(renderToStaticMarkup(h(HiasanLogin, { id: 'imlek' })), /tl-lampion/); assert.match(renderToStaticMarkup(h(HiasanLogin, { id: 'natal' })), /salju/)
  assert.match(renderToStaticMarkup(h(HiasanLogin, { id: 'nyepi' })), /tl-bintang/)
})

test('tema: hanya MDM yang melihat pemilih tema, penyimpanan lewat settings (dijaga RLS), dan perubahan dikonfirmasi', () => {
  const p = readFileSync('app/pengaturan/page.tsx', 'utf8')
  assert.match(p, /\{mdm && <section className="card" aria-label="Tema tampilan">/); assert.match(p, /update\(\{ value: id \}\)\.eq\('key', 'tema'\)/); assert.match(p, /dlg\.confirm\(\{ title: `Pakai tema/)
})
