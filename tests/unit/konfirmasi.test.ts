import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

// Aksi yang melepas/mengganti sesuatu, atau menambah kategori, harus lewat dialog konfirmasi lebih dulu.
const src = (f: string) => readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8')
const fungsi = (s: string, nama: string) => { const i = s.indexOf(nama); assert.ok(i >= 0, `${nama} tidak ditemukan`); return s.slice(i, i + 1400) }

test('RMDM: tombol Lepas cabang memakai konfirmasi bernada bahaya', () => {
  const s = src('components/mds/AkunCard.tsx'), i = s.indexOf("op: 'rmdm_remove'")
  assert.ok(i > 0); assert.match(s.slice(i, i + 420), /title: 'Lepas cabang dari RMDM\?'/); assert.match(s.slice(i, i + 420), /tone: 'danger'/)
})

test('MDS: lepas dan pindah cabang memakai konfirmasi; halaman MDS meneruskan teks tombol dari konfirmasi', () => {
  const s = src('components/mds/AkunCard.tsx')
  assert.match(s, /title: 'Lepas cabang dari MDS\?', tone: 'danger'/); assert.match(s, /title: 'Pindahkan cabang MDS\?', tone: 'danger'/)
  assert.match(src('app/mds/page.tsx'), /dlg\.confirm\(\{ okText: 'Ya, lanjut', \.\.\.konfirmasi \}\)/)
})

test('Cabang: mengosongkan atau mengganti RMDM dikonfirmasi, batal memuat ulang pilihan', () => {
  const f = fungsi(src('app/cabang/page.tsx'), 'async function setRmdm')
  assert.match(f, /dlg\.confirm/); assert.match(f, /Lepas RMDM dari cabang\?/); assert.match(f, /Ganti RMDM cabang\?/); assert.match(f, /if \(!ya\) return load\(\)/)
})

test('Jadwal: lepas outlet dari rayon dan lepas rayon dari hari dikonfirmasi', () => {
  const s = src('app/schedule/page.tsx')
  assert.match(fungsi(s, 'async function lepasOutlet'), /dlg\.confirm\(\{ title: 'Lepas outlet dari rayon\?'/)
  assert.match(fungsi(s, 'async function simpanRayon'), /lepasB\.length && !\(await dlg\.confirm\(\{ title: 'Lepas rayon dari jadwal\?'/)
})

test('Produk: tambah dan ubah nama kategori dikonfirmasi sebelum disimpan', () => {
  const s = src('app/produk/page.tsx')
  const t = fungsi(s, 'async function tambahCat'); assert.ok(t.indexOf('Tambah kategori?') > 0 && t.indexOf('Tambah kategori?') < t.indexOf(".insert"))
  const u = fungsi(s, 'async function ubahCat'); assert.ok(u.indexOf('Ubah nama kategori?') > 0 && u.indexOf('Ubah nama kategori?') < u.indexOf(".update"))
})

test('HP: melepas outlet dari rayon lain dikonfirmasi', () => {
  const f = fungsi(src('components/hp/OutletLainSheet.tsx'), 'async function ubah')
  assert.match(f, /if \(!tambah\)/); assert.match(f, /Lepas outlet dari rayon\?/)
})
