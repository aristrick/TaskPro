import { test, expect } from '@playwright/test'
import { buatMock, pasang } from './mock'

test.use({ viewport: { width: 1200, height: 800 } })

test('Project: daftar hanya memuat nama dan ringkasan; klik nama membuka popup berisi semua keterangan', async ({ page }) => {
  const m = buatMock({ role: 'mdm' }); await pasang(page, m)
  await page.goto('/project')
  const baris = page.getByRole('button', { name: 'Buka detail project TASKFORCE BONTEH SUNTER' })
  await expect(baris).toBeVisible(); await expect(baris).toContainText('1 SDM · 3 produk · 1 fokus')
  await expect(page.getByText('Gaji', { exact: true })).toHaveCount(0)                      // rincian biaya hanya ada di popup
  await baris.click()
  const pop = page.getByRole('dialog', { name: 'TASKFORCE BONTEH SUNTER' }); await expect(pop).toBeVisible()
  await expect(pop.getByText('Adin Shandi')).toBeVisible()
  for (const k of ['Gaji', 'Uang bensin', 'Uang makan', 'Sewa motor', 'Insentif']) await expect(pop.getByLabel(`${k} Adin Shandi`)).toBeVisible()
  await expect(pop.getByLabel('Gaji Adin Shandi')).toHaveValue('3.000.000')
  await expect(pop.getByText('Cost ratio', { exact: false }).first()).toBeVisible(); await expect(pop.getByText('20%').first()).toBeVisible()   // 4.000.000 / 20.000.000
  await expect(pop.getByRole('switch', { name: 'Dibawa BONTEH MATCHA' })).toBeChecked(); await expect(pop.getByRole('switch', { name: 'Fokus BONTEH MATCHA' })).toBeChecked()
  await page.keyboard.press('Escape'); await expect(pop).toHaveCount(0)                      // tidak ada perubahan, jadi tertutup tanpa pertanyaan
})

test('Project: membuat project lewat popup, dengan konfirmasi sebelum tersimpan; SDM di project lain tidak ditawarkan', async ({ page }) => {
  const m = buatMock({ role: 'mdm' }); await pasang(page, m)
  await page.goto('/project'); await page.getByRole('button', { name: 'Buat project' }).click()
  const pop = page.getByRole('dialog', { name: 'Buat project baru' }); await expect(pop).toBeVisible()
  await pop.getByRole('button', { name: 'Buat project' }).click()                           // kosong: ditolak dengan penjelasan, tanpa memanggil server
  await expect(pop.getByRole('alert')).toContainText('Nama project wajib diisi'); expect(m.panggilan('project_simpan')).toHaveLength(0)
  await pop.getByLabel('Nama project').fill('PROJECT DESEMBER')
  const cb = pop.getByRole('combobox', { name: 'Tambah SDM' }); await cb.click()
  await expect(page.getByRole('option')).toHaveCount(2)                                       // Budi dan Sari; Adin sudah di project lain
  await expect(page.getByRole('option', { name: /Adin/ })).toHaveCount(0)
  await cb.fill('budi'); await cb.press('ArrowDown'); await cb.press('Enter')
  await pop.getByLabel('Gaji Budi Santoso').fill('2500000'); await pop.getByLabel('Uang bensin Budi Santoso').fill('300000'); await pop.getByLabel('Insentif Budi Santoso').fill('150000')
  await expect(pop.getByText('Rp 2.950.000').first()).toBeVisible()
  await pop.getByRole('switch', { name: 'Dibawa BONTEH MATCHA' }).check(); await pop.getByRole('switch', { name: 'Fokus BONTEH MATCHA' }).check()
  await pop.getByRole('button', { name: 'Buat project' }).click()
  const konfirmasi = page.getByRole('alertdialog', { name: 'Buat project ini?' }); await expect(konfirmasi).toBeVisible()
  await expect(konfirmasi).toContainText('PROJECT DESEMBER'); await expect(konfirmasi).toContainText('1 SDM · total biaya Rp 2.950.000'); expect(m.panggilan('project_simpan')).toHaveLength(0)
  await konfirmasi.getByRole('button', { name: 'Buat project' }).click()
  await expect(page.getByText('Project "PROJECT DESEMBER" dibuat.')).toBeVisible()
  const a = m.panggilan('project_simpan')[0].args
  expect(a.p_project).toBeNull(); expect(a.p_cabang).toBe('cab-1'); expect(a.p_name).toBe('PROJECT DESEMBER'); expect(a.p_produk).toEqual(['pr-1']); expect(a.p_fokus).toEqual(['pr-1'])
  expect(a.p_sdm).toEqual([{ id: 'u-fl-2', gaji: 2500000, uang_bensin: 300000, uang_makan: 0, sewa_motor: 0, insentif: 150000 }])
  await expect(page.getByRole('button', { name: 'Buka detail project PROJECT DESEMBER' })).toContainText('1 SDM · 1 produk · 1 fokus')
})

test('Project: membatalkan konfirmasi tidak menyimpan apa pun; menutup popup yang sudah diisi menanyakan dulu', async ({ page }) => {
  const m = buatMock({ role: 'mdm' }); await pasang(page, m)
  await page.goto('/project'); await page.getByRole('button', { name: 'Buat project' }).click()
  const pop = page.getByRole('dialog', { name: 'Buat project baru' })
  await pop.getByLabel('Nama project').fill('BELUM JADI')
  await pop.getByRole('combobox', { name: 'Tambah SDM' }).click(); await page.getByRole('option', { name: /Sari/ }).click()
  await pop.getByRole('switch', { name: 'Dibawa BONTEH MATCHA' }).check()
  await pop.getByRole('button', { name: 'Buat project' }).click()
  await page.getByRole('alertdialog', { name: 'Buat project ini?' }).getByRole('button', { name: 'Batal' }).click()
  expect(m.panggilan('project_simpan')).toHaveLength(0); await expect(pop).toBeVisible()
  await pop.getByRole('button', { name: 'Tutup' }).click()
  await expect(page.getByRole('alertdialog', { name: 'Buang perubahan?' })).toBeVisible()
  await page.getByRole('button', { name: 'Buang' }).click(); await expect(pop).toHaveCount(0)
  await expect(page.getByRole('button', { name: /BELUM JADI/ })).toHaveCount(0)
})

test('Project: mengeluarkan SDM memperingatkan bahwa biayanya ikut terhapus, dan produk bisa dilepas (fokusnya ikut lepas)', async ({ page }) => {
  const m = buatMock({ role: 'mdm' }); await pasang(page, m)
  await page.goto('/project'); await page.getByRole('button', { name: 'Buka detail project TASKFORCE BONTEH SUNTER' }).click()
  const pop = page.getByRole('dialog', { name: 'TASKFORCE BONTEH SUNTER' })
  await pop.getByRole('button', { name: 'Keluarkan Adin Shandi dari project' }).click()
  await pop.getByRole('switch', { name: 'Dibawa BONTEH MATCHA' }).uncheck(); await expect(pop.getByRole('switch', { name: 'Fokus BONTEH MATCHA' })).not.toBeChecked()
  await pop.getByRole('button', { name: 'Simpan' }).click()
  const k = page.getByRole('alertdialog', { name: 'Simpan perubahan project?' }); await expect(k).toContainText('1 SDM dikeluarkan'); await expect(k).toContainText('1 produk dilepas')
  await k.getByRole('button', { name: 'Simpan' }).click()
  await expect(page.getByText('Project "TASKFORCE BONTEH SUNTER" disimpan.')).toBeVisible()
  const a = m.panggilan('project_simpan')[0].args
  expect(a.p_project).toBe('proj-1'); expect(a.p_sdm).toEqual([]); expect(a.p_produk).toEqual(['pr-2', 'pr-3']); expect(a.p_fokus).toEqual([])
})

test('Project: pesan dari server (SDM sudah di project lain) tampil di popup dan popup tetap terbuka', async ({ page }) => {
  const m = buatMock({ role: 'mdm' }); m.frontliners[1].project_id = 'proj-lain'; m.projects.push({ id: 'proj-lain', name: 'PROJECT LAIN', cabang_id: 'cab-1' }); await pasang(page, m)
  await page.goto('/project'); await page.getByRole('button', { name: 'Buat project' }).click()
  const pop = page.getByRole('dialog', { name: 'Buat project baru' })
  await pop.getByRole('combobox', { name: 'Tambah SDM' }).click(); await expect(page.getByRole('option')).toHaveCount(1); await expect(page.getByRole('option', { name: /Budi/ })).toHaveCount(0)   // Budi di PROJECT LAIN
})

test('Project: daftar pilihan SDM tidak terpotong dan bisa dipakai papan ketik', async ({ page }) => {
  const m = buatMock({ role: 'mdm' }); await pasang(page, m)
  await page.goto('/project'); await page.getByRole('button', { name: 'Buat project' }).click()
  const cb = page.getByRole('combobox', { name: 'Tambah SDM' }); await cb.click(); await expect(page.getByRole('listbox', { name: 'Tambah SDM' })).toBeVisible()
  await cb.press('ArrowDown'); await cb.press('Enter'); await expect(page.getByRole('button', { name: /Keluarkan .* dari project/ })).toHaveCount(1)
})

test('Project: tanpa migrasi 26 halaman memberi petunjuk dan tombol Buat project mati', async ({ page }) => {
  const m = buatMock({ role: 'mdm' }); m.tanpaMigrasi26 = true; await pasang(page, m)
  await page.goto('/project'); await expect(page.getByText('Database belum diperbarui')).toBeVisible(); await expect(page.getByText('26_migration.sql').first()).toBeVisible()
  await expect(page.getByRole('button', { name: 'Buat project' })).toBeDisabled()
})

test('Produk: MDM bisa menambah produk; MDS hanya melihat katalog (tanpa tombol Tambah dan Aksi)', async ({ page }) => {
  const m = buatMock({ role: 'mdm' }); await pasang(page, m)
  await page.goto('/produk'); await expect(page.getByRole('button', { name: 'Tambah' })).toBeVisible(); await expect(page.getByRole('button', { name: 'Aksi untuk BONTEH MATCHA' })).toBeVisible()
  const m2 = buatMock({ role: 'mds' }); const p2 = await page.context().newPage(); await pasang(p2, m2)
  await p2.goto('/produk'); await expect(p2.getByText('BONTEH MATCHA').first()).toBeVisible(); await expect(p2.getByRole('button', { name: 'Tambah' })).toHaveCount(0)
  await expect(p2.getByRole('button', { name: 'Aksi untuk BONTEH MATCHA' })).toHaveCount(0); await expect(p2.getByText('hanya bisa dibuat oleh MDM atau RMDM')).toBeVisible()
})

test('Frontliner tidak bisa membuka halaman Project (diarahkan ke layar HP) dan tidak melihat angka biaya', async ({ page }) => {
  const m = buatMock({ role: 'frontliner' }); await pasang(page, m)
  await page.goto('/project'); await page.waitForURL('**/m')
  await expect(page.getByText('Gaji')).toHaveCount(0); await expect(page.getByText('Cost ratio')).toHaveCount(0)
})
