import { test, expect } from '@playwright/test'
import { buatMock, pasang } from './mock'

test.use({ viewport: { width: 1200, height: 800 } })

// Catatan hari kerja: Desember 2026 = 27 hari Senin-Sabtu, 23 hari Senin-Jumat. Project contoh tersimpan dengan 26 hari (diubah manual untuk libur nasional).
const EX = { exact: true }

test('Project: daftar hanya memuat nama dan ringkasan; klik nama membuka popup berisi anggota, biaya project, dan produk', async ({ page }) => {
  const m = buatMock({ role: 'mdm' }); await pasang(page, m)
  await page.goto('/project')
  const baris = page.getByRole('button', { name: 'Buka detail project TASKFORCE BONTEH SUNTER' })
  await expect(baris).toBeVisible(); await expect(baris).toContainText('1 SDM · 3 produk · 1 fokus'); await expect(baris).toContainText('Rp 4.500.000')   // 3.000.000 + 200.000 + 26 x 50.000
  await expect(page.getByText('Gaji', EX)).toHaveCount(0)                                   // rincian biaya hanya ada di popup
  await baris.click()
  const pop = page.getByRole('dialog', { name: 'TASKFORCE BONTEH SUNTER' }); await expect(pop).toBeVisible()
  await expect(pop.getByRole('list', { name: 'Daftar anggota project' }).getByText('Adin Shandi')).toBeVisible()
  for (const k of ['Gaji', 'Uang bensin', 'Uang makan', 'Sewa motor', 'Insentif']) await expect(pop.getByLabel(k, EX)).toBeVisible()
  await expect(pop.getByLabel('Gaji', EX)).toHaveValue('3.000.000'); await expect(pop.getByLabel('Hari kerja', EX)).toHaveValue('26'); await expect(pop.getByRole('button', { name: /^Periode biaya/ })).toHaveText('Desember 2026')
  const rincian = pop.locator('dl[aria-label="Rincian biaya project"]')
  await expect(rincian).toContainText('1 SDM × 26 hari × Rp 20.000'); await expect(rincian).toContainText('Total biaya project'); await expect(rincian).toContainText('Rp 4.500.000')
  await expect(rincian).toContainText('Rp 20.000.000'); await expect(pop.getByText('22,5%').first()).toBeVisible()      // 4.500.000 / 20.000.000
  for (const teks of ['hanya terlihat oleh MDS', 'Hanya SDM cabang', 'katalog yang dibuat MDM', 'Frontliner tidak bisa melihatnya']) await expect(pop.getByText(teks)).toHaveCount(0)   // tanpa catatan panjang
  await expect(pop.getByRole('list', { name: 'Daftar produk project' }).getByText('BONTEH MATCHA')).toBeVisible(); await expect(pop.getByRole('switch', { name: 'Fokus BONTEH MATCHA' })).toBeChecked()
  await page.keyboard.press('Escape'); await expect(pop).toHaveCount(0)                      // tidak ada perubahan, jadi tertutup tanpa pertanyaan
})

test('Project: membuat project lewat popup, dengan konfirmasi sebelum tersimpan; biaya diisi per project; SDM di project lain tidak ditawarkan', async ({ page }) => {
  const m = buatMock({ role: 'mdm' }); await pasang(page, m)
  await page.goto('/project'); await page.getByRole('button', { name: 'Buat project' }).click()
  const pop = page.getByRole('dialog', { name: 'Buat project baru' }); await expect(pop).toBeVisible()
  await pop.getByRole('button', { name: 'Buat project' }).click()                           // kosong: ditolak dengan penjelasan, tanpa memanggil server
  await expect(pop.getByRole('alert')).toContainText('Nama project wajib diisi'); expect(m.panggilan('project_simpan')).toHaveLength(0)
  await pop.getByLabel('Nama project').fill('PROJECT DESEMBER')
  await expect(pop.getByRole('list', { name: 'Daftar SDM tersedia' }).getByRole('listitem')).toHaveCount(2)       // Budi dan Sari; Adin sudah di project lain
  await expect(pop.getByRole('button', { name: /Tambah Adin/ })).toHaveCount(0)
  await pop.getByLabel('Cari SDM').fill('budi'); await expect(pop.getByRole('button', { name: /Tambah Sari/ })).toHaveCount(0)
  await pop.getByRole('button', { name: 'Tambah Budi Santoso' }).click()
  await expect(pop.getByRole('list', { name: 'Daftar anggota project' }).getByText('Budi Santoso')).toBeVisible()
  await pop.getByRole('button', { name: /^Periode biaya/ }).click(); await page.getByRole('button', { name: 'Des', exact: true }).click(); await expect(pop.getByLabel('Hari kerja', EX)).toHaveValue('27')
  await pop.getByLabel('Gaji', EX).fill('2500000'); await pop.getByLabel('Uang bensin', EX).fill('20000'); await pop.getByLabel('Uang makan', EX).fill('30000'); await pop.getByLabel('Insentif', EX).fill('150000')
  await expect(pop.locator('dl[aria-label="Rincian biaya project"]')).toContainText('Rp 4.000.000')   // 2.500.000 + 27 x 50.000 + 150.000
  await pop.getByRole('button', { name: 'Tambah produk BONTEH MATCHA' }).click(); await pop.getByRole('switch', { name: 'Fokus BONTEH MATCHA' }).check()
  await pop.getByRole('button', { name: 'Buat project' }).click()
  const konfirmasi = page.getByRole('alertdialog', { name: 'Buat project ini?' }); await expect(konfirmasi).toBeVisible()
  await expect(konfirmasi).toContainText('PROJECT DESEMBER'); await expect(konfirmasi).toContainText('1 SDM · 27 hari kerja · Desember 2026'); await expect(konfirmasi).toContainText('Total biaya Rp 4.000.000')
  expect(m.panggilan('project_simpan')).toHaveLength(0)
  await konfirmasi.getByRole('button', { name: 'Buat project' }).click()
  await expect(page.getByText('Project "PROJECT DESEMBER" dibuat.')).toBeVisible()
  const a = m.panggilan('project_simpan')[0].args
  expect(a.p_project).toBeNull(); expect(a.p_cabang).toBe('cab-1'); expect(a.p_name).toBe('PROJECT DESEMBER'); expect(a.p_produk).toEqual(['pr-1']); expect(a.p_fokus).toEqual(['pr-1'])
  expect(a.p_sdm).toEqual(['u-fl-2'])
  expect(a.p_biaya).toEqual({ periode: '2026-12', hari_kerja: 27, gaji: 2500000, uang_bensin: 20000, uang_makan: 30000, sewa_motor: 0, insentif: 150000 })
  await expect(page.getByRole('button', { name: 'Buka detail project PROJECT DESEMBER' })).toContainText('1 SDM · 1 produk · 1 fokus')
})

test('Project: biaya dikalikan jumlah SDM; bensin dan makan juga dikalikan hari kerja yang otomatis dari kalender, bisa diisi manual', async ({ page }) => {
  const m = buatMock({ role: 'mdm' }); await pasang(page, m)
  await page.goto('/project'); await page.getByRole('button', { name: 'Buat project' }).click()
  const pop = page.getByRole('dialog', { name: 'Buat project baru' }); const rincian = pop.locator('dl[aria-label="Rincian biaya project"]')
  await pop.getByRole('button', { name: 'Tambah semua' }).click(); await expect(pop.getByRole('button', { name: /Keluarkan .* dari project/ })).toHaveCount(2)   // Budi dan Sari
  await expect(pop.getByText('Semua SDM cabang ini sudah masuk project.')).toBeVisible()
  await pop.getByRole('button', { name: /^Periode biaya/ }).click(); await page.getByRole('button', { name: 'Des', exact: true }).click(); await expect(pop.getByLabel('Hari kerja', EX)).toHaveValue('27')
  await pop.getByLabel('Hari kerja per minggu').click(); await page.getByRole('option', { name: /^5/ }).click(); await expect(pop.getByLabel('Hari kerja', EX)).toHaveValue('23')    // Senin-Jumat
  await pop.getByLabel('Gaji', EX).fill('1000000'); await pop.getByLabel('Uang bensin', EX).fill('10000'); await pop.getByLabel('Insentif', EX).fill('500000')
  await expect(rincian).toContainText('2 SDM × Rp 1.000.000'); await expect(rincian).toContainText('2 SDM × 23 hari × Rp 10.000'); await expect(rincian).toContainText('Rp 460.000')
  await expect(rincian).toContainText('Rp 2.960.000'); await expect(rincian).toContainText('Rp 1.480.000')        // total project dan biaya per SDM; insentif tidak dikalikan
  await pop.getByLabel('Hari kerja', EX).fill('20'); await expect(pop.getByText('Hari kerja diisi manual')).toBeVisible()    // libur nasional
  await expect(rincian).toContainText('2 SDM × 20 hari × Rp 10.000'); await expect(rincian).toContainText('Rp 400.000')
  await pop.getByRole('button', { name: 'Pakai otomatis (23)' }).click(); await expect(pop.getByLabel('Hari kerja', EX)).toHaveValue('23')
  await pop.getByRole('button', { name: /^Periode biaya/ }).click(); await page.getByRole('button', { name: 'Tahun berikutnya' }).click(); await page.getByRole('button', { name: 'Jan', exact: true }).click(); await expect(pop.getByLabel('Hari kerja', EX)).toHaveValue('21')    // ganti bulan: hitung ulang (Jan 2027 Senin-Jumat)
})

test('Project: hari kerja di luar 0-31 ditolak di popup tanpa memanggil server', async ({ page }) => {
  const m = buatMock({ role: 'mdm' }); await pasang(page, m)
  await page.goto('/project'); await page.getByRole('button', { name: 'Buat project' }).click()
  const pop = page.getByRole('dialog', { name: 'Buat project baru' })
  await pop.getByLabel('Nama project').fill('HARI KEBANYAKAN'); await pop.getByRole('button', { name: 'Tambah Sari Wulandari' }).click(); await pop.getByRole('button', { name: 'Tambah produk BONTEH MATCHA' }).click()
  await pop.getByLabel('Hari kerja', EX).fill('99'); await pop.getByRole('button', { name: 'Buat project' }).click()
  await expect(pop.getByRole('alert')).toContainText('antara 0 dan 31'); expect(m.panggilan('project_simpan')).toHaveLength(0)
})

test('Project: daftar SDM bisa dicari (nama atau ID) dan pesan kosongnya rapi', async ({ page }) => {
  const m = buatMock({ role: 'mdm' }); await pasang(page, m)
  await page.goto('/project'); await page.getByRole('button', { name: 'Buat project' }).click()
  const pop = page.getByRole('dialog', { name: 'Buat project baru' }); const cari = pop.getByLabel('Cari SDM')
  await expect(pop.getByText('Belum ada anggota')).toBeVisible()
  await cari.fill('tmtb03'); await expect(pop.getByRole('button', { name: 'Tambah Sari Wulandari' })).toBeVisible(); await expect(pop.getByRole('button', { name: /Tambah Budi/ })).toHaveCount(0)   // cari lewat ID
  await cari.fill('zzz'); await expect(pop.getByText(/Tidak ada SDM yang cocok/)).toBeVisible()
  await cari.fill(''); await expect(pop.getByRole('list', { name: 'Daftar SDM tersedia' }).getByRole('listitem')).toHaveCount(2)
})

test('Project: membatalkan konfirmasi tidak menyimpan apa pun; menutup popup yang sudah diisi menanyakan dulu', async ({ page }) => {
  const m = buatMock({ role: 'mdm' }); await pasang(page, m)
  await page.goto('/project'); await page.getByRole('button', { name: 'Buat project' }).click()
  const pop = page.getByRole('dialog', { name: 'Buat project baru' })
  await pop.getByLabel('Nama project').fill('BELUM JADI')
  await pop.getByRole('button', { name: 'Tambah Sari Wulandari' }).click()
  await pop.getByRole('button', { name: 'Tambah produk BONTEH MATCHA' }).click()
  await pop.getByRole('button', { name: 'Buat project' }).click()
  await page.getByRole('alertdialog', { name: 'Buat project ini?' }).getByRole('button', { name: 'Batal' }).click()
  expect(m.panggilan('project_simpan')).toHaveLength(0); await expect(pop).toBeVisible()
  await pop.getByRole('button', { name: 'Tutup' }).click()
  await expect(page.getByRole('alertdialog', { name: 'Buang perubahan?' })).toBeVisible()
  await page.getByRole('button', { name: 'Buang' }).click(); await expect(pop).toHaveCount(0)
  await expect(page.getByRole('button', { name: /BELUM JADI/ })).toHaveCount(0)
})

test('Project: mengeluarkan SDM dan melepas produk meminta konfirmasi (fokus produk ikut lepas)', async ({ page }) => {
  const m = buatMock({ role: 'mdm' }); await pasang(page, m)
  await page.goto('/project'); await page.getByRole('button', { name: 'Buka detail project TASKFORCE BONTEH SUNTER' }).click()
  const pop = page.getByRole('dialog', { name: 'TASKFORCE BONTEH SUNTER' })
  await pop.getByRole('button', { name: 'Keluarkan Adin Shandi dari project' }).click()
  await expect(pop.getByRole('list', { name: 'Daftar SDM tersedia' }).getByText('Adin Shandi')).toBeVisible()          // kembali tersedia untuk dipilih lagi
  await pop.getByRole('button', { name: 'Lepas BONTEH MATCHA dari project' }).click(); await page.getByRole('alertdialog', { name: 'Lepas produk?' }).getByRole('button', { name: 'Lepas' }).click(); await expect(pop.getByRole('switch', { name: 'Fokus BONTEH MATCHA' })).toHaveCount(0); await expect(pop.getByRole('button', { name: 'Tambah produk BONTEH MATCHA' })).toBeVisible()
  await pop.getByRole('button', { name: 'Simpan' }).click()
  const k = page.getByRole('alertdialog', { name: 'Simpan perubahan project?' }); await expect(k).toContainText('1 SDM dikeluarkan'); await expect(k).toContainText('1 produk dilepas')
  await k.getByRole('button', { name: 'Simpan' }).click()
  await expect(page.getByText('Project "TASKFORCE BONTEH SUNTER" disimpan.')).toBeVisible()
  const a = m.panggilan('project_simpan')[0].args
  expect(a.p_project).toBe('proj-1'); expect(a.p_sdm).toEqual([]); expect(a.p_produk).toEqual(['pr-2', 'pr-3']); expect(a.p_fokus).toEqual([])
  expect(a.p_biaya).toEqual({ periode: '2026-12', hari_kerja: 26, gaji: 3000000, uang_bensin: 20000, uang_makan: 30000, sewa_motor: 200000, insentif: 0 })   // biaya project tetap terkirim
})

test('Project: SDM yang sudah ada di project lain tidak ditawarkan sama sekali', async ({ page }) => {
  const m = buatMock({ role: 'mdm' }); m.frontliners[1].project_id = 'proj-lain'; m.projects.push({ id: 'proj-lain', name: 'PROJECT LAIN', cabang_id: 'cab-1' }); await pasang(page, m)
  await page.goto('/project'); await page.getByRole('button', { name: 'Buat project' }).click()
  const pop = page.getByRole('dialog', { name: 'Buat project baru' })
  await expect(pop.getByRole('list', { name: 'Daftar SDM tersedia' }).getByRole('listitem')).toHaveCount(1); await expect(pop.getByRole('button', { name: /Tambah Budi/ })).toHaveCount(0)   // Budi di PROJECT LAIN
  await pop.getByLabel('Cari SDM').fill('budi'); await expect(pop.getByText(/Tidak ada SDM yang cocok/)).toBeVisible()
})

test('Project: tanpa migrasi 26 atau 27 halaman memberi petunjuk dan tombol Buat project mati', async ({ page }) => {
  const m = buatMock({ role: 'mdm' }); m.tanpaMigrasi26 = true; await pasang(page, m)
  await page.goto('/project'); await expect(page.getByText('Database belum diperbarui')).toBeVisible(); await expect(page.getByText('26_migration.sql').first()).toBeVisible()
  await expect(page.getByRole('button', { name: 'Buat project' })).toBeDisabled()
  const m2 = buatMock({ role: 'mdm' }); m2.tanpaMigrasi27 = true; const p2 = await page.context().newPage(); await pasang(p2, m2)
  await p2.goto('/project'); await expect(p2.getByText('Database belum diperbarui')).toBeVisible(); await expect(p2.getByText('27_migration.sql').first()).toBeVisible()
  await expect(p2.getByRole('button', { name: 'Buat project' })).toBeDisabled()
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
