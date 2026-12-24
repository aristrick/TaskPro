import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import ExcelJS from 'exceljs'
import { KOLOM_DMP } from '../../lib/dmp'
import { buatMock, pasang } from './mock'

// Pemeriksaan aksesibilitas otomatis (axe-core, aturan WCAG 2.0/2.1 level A dan AA). Aturannya ketat: nol pelanggaran, apa pun tingkatnya.
// Yang tertangkap: kolom tanpa label, kontras warna kurang, ARIA salah pakai, dan semacamnya. Tidak menggantikan uji manual dengan pembaca layar.
async function periksa(page: Page, nama: string) {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).disableRules(['meta-viewport']).analyze()   // zoom sengaja dimatikan (keputusan desain)
  const ringkas = r.violations.map(v => `${v.impact} ${v.id}: ${v.help} -> ${v.nodes.slice(0, 3).map(n => n.target.join(' ')).join(' | ')}`)
  expect(ringkas, `Pelanggaran aksesibilitas di ${nama}`).toEqual([])
}
const HALAMAN_ADMIN = ['/', '/frontliner', '/project', '/outlet', '/import', '/stok', '/report', '/produk', '/pantau', '/cabang', '/mds', '/penjualan']

test.describe('admin (desktop)', () => {
  test.use({ viewport: { width: 1280, height: 800 } })
  test('halaman login', async ({ page }) => { await pasang(page, buatMock({ role: 'mdm' }), { masuk: false }); await page.goto('/login'); await expect(page.getByLabel('User ID')).toBeVisible(); await periksa(page, '/login') })
  for (const u of HALAMAN_ADMIN) test(`halaman ${u}`, async ({ page }) => {
    await pasang(page, buatMock({ role: 'mdm' })); await page.goto(u); await expect(page.locator('.pagehead h2')).toBeVisible(); await page.waitForTimeout(700); await periksa(page, u)
  })
  test('dialog batas check-out (pilihan cepat dan isian)', async ({ page }) => {
    await pasang(page, buatMock({ role: 'mdm' })); await page.goto('/frontliner'); await page.getByRole('button', { name: /Ubah batas check-out Adin/ }).click()
    await expect(page.getByRole('dialog', { name: 'Batas minimal check-out' })).toBeVisible(); await periksa(page, 'dialog batas check-out')
  })
  test('dialog pilihan hapus dan formulir alasan', async ({ page }) => {
    await pasang(page, buatMock({ role: 'mdm' })); await page.goto('/penjualan'); await page.getByRole('button', { name: /Hapus kunjungan Warung/ }).click()
    await expect(page.getByRole('dialog', { name: 'Apa yang ingin dihapus?' })).toBeVisible(); await periksa(page, 'dialog pilih hapus')
    await page.getByRole('button', { name: /Hapus penjualan saja/ }).click(); await expect(page.getByRole('dialog', { name: 'Hapus penjualan ini?' })).toBeVisible(); await periksa(page, 'dialog alasan hapus')
  })
  test('formulir tambah akun dan popup project (daftar SDM dengan pencarian)', async ({ page }) => {
    await pasang(page, buatMock({ role: 'mdm' })); await page.goto('/frontliner'); await page.getByRole('button', { name: 'Tambah akun' }).click(); await periksa(page, 'formulir tambah akun')
    await page.goto('/project'); await page.getByRole('button', { name: 'Buat project' }).click(); await expect(page.getByRole('list', { name: 'Daftar SDM tersedia' })).toBeVisible(); await page.getByRole('button', { name: 'Tambah Budi Santoso' }).click(); await periksa(page, 'popup project: daftar SDM, biaya, dan produk')
  })
  test('import DMP: hasil pemeriksaan format yang salah, dan yang sesuai beserta tinjauannya', async ({ page }) => {
    await pasang(page, buatMock({ role: 'mdm' })); await page.goto('/import'); await page.getByLabel('Cabang tujuan impor').click(); await page.getByRole('option', { name: /Pulogadung/ }).click()
    const buat = async (rows: unknown[][]) => { const wb = new ExcelJS.Workbook(); const ws = wb.addWorksheet('DMP'); rows.forEach(r => ws.addRow(r)); return { name: 'dmp.xlsx', mimeType: 'application/octet-stream', buffer: Buffer.from(await wb.xlsx.writeBuffer()) } }
    await page.getByLabel('File DMP (.xlsx)').setInputFiles(await buat([['Code Outlet', 'Nama', 'kode_md']])); await expect(page.getByRole('alert').filter({ hasText: 'Format file belum sesuai' })).toBeVisible(); await periksa(page, 'import: format salah')
    const baris = KOLOM_DMP.map(k => ({ 'code outlet': 'A1', name: 'Warung A', full_address: 'Jl. A', latitude: '-6.2', longitude: '106.9', 'kode md': '0300-TMTB01', rayon: 'R01' })[k.nama as 'name'] ?? '')
    await page.getByLabel('File DMP (.xlsx)').setInputFiles(await buat([KOLOM_DMP.map(k => k.judul), baris])); await expect(page.getByText('Format sesuai.')).toBeVisible(); await expect(page.getByText('1 outlet siap disimpan')).toBeVisible(); await periksa(page, 'import: format sesuai')
  })
  test('peringatan sesi akan berakhir', async ({ page }) => {
    await page.clock.install(); await pasang(page, buatMock({ role: 'mdm' })); await page.goto('/project'); await expect(page.getByText('TASKFORCE BONTEH SUNTER')).toBeVisible()
    await page.clock.fastForward('29:30'); await expect(page.getByRole('alertdialog', { name: 'Sesi akan berakhir' })).toBeVisible(); await periksa(page, 'peringatan sesi')
  })
})

test.describe('frontliner (HP)', () => {
  test.use({ viewport: { width: 390, height: 800 } })
  test('daftar outlet, kunjungan berjalan, dan kolom jumlah', async ({ page }) => {
    await pasang(page, buatMock()); await page.goto('/m'); await expect(page.getByText('Warung Sumber Rejeki')).toBeVisible(); await periksa(page, '/m daftar outlet')
    await page.getByText('Warung Sumber Rejeki').click(); await page.getByRole('button', { name: 'Check-in' }).click(); await expect(page.getByText(/Kunjungan berjalan/)).toBeVisible()
    await page.getByRole('button', { name: 'Tambah BONTEH MATCHA' }).click(); await page.waitForTimeout(400); await periksa(page, '/m kunjungan berjalan')
  })
})
