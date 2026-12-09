// Uji lokasi dan jarak: seberapa cepat jarak ke outlet mengikuti posisi GPS?
// Chromium meniru GPS lewat context.setGeolocation, jadi yang diukur di sini adalah KETERLAMBATAN DARI SISI APLIKASI.
// Keterlambatan dari perangkat keras (cold start GPS, di dalam gedung, akurasi rendah) tidak bisa ditiru dan harus diuji di HP sungguhan.
import { test, expect, type Page } from '@playwright/test'
import { buatMock, pasang } from './mock'

const OUTLET = { lat: -6.2, lng: 106.8 }                 // Warung Sumber Rejeki (data tiruan)
const SELATAN = (m: number) => ({ latitude: OUTLET.lat - m / 111_320, longitude: OUTLET.lng })   // m meter ke selatan outlet
const jarakWarung = (page: Page) => page.locator('.item', { hasText: 'Warung Sumber Rejeki' }).locator('.dist')
const angka = async (page: Page) => { const t = (await jarakWarung(page).innerText()).trim(); const n = parseFloat(t.replace(',', '.')); return /km/.test(t) ? n * 1000 : n }

test('browser sendiri melaporkan posisi baru seketika (pembanding: keterlambatan bukan dari browser)', async ({ page, context }) => {
  await page.goto('/login')   // localhost = origin aman, geolocation boleh dipakai
  const baca = () => page.evaluate(() => new Promise<number>((ok, no) => navigator.geolocation.getCurrentPosition(p => ok(p.coords.latitude), e => no(e.message), { maximumAge: 0, timeout: 5000 })))
  await context.setGeolocation({ latitude: -6.2, longitude: 106.8 }); expect(await baca()).toBeCloseTo(-6.2, 5)
  const t0 = Date.now(); await context.setGeolocation({ latitude: -6.25, longitude: 106.8 }); expect(await baca()).toBeCloseTo(-6.25, 5)
  expect(Date.now() - t0).toBeLessThan(1500)
})

test('jarak di daftar outlet adalah foto sesaat: tidak ikut berubah saat HP berpindah, baru berubah setelah "Perbarui lokasi"', async ({ page, context }) => {
  const m = buatMock(); await pasang(page, m)
  await context.setGeolocation(SELATAN(0))
  await page.goto('/m'); await expect(page.getByText('Warung Sumber Rejeki')).toBeVisible()
  await expect.poll(() => angka(page)).toBeLessThan(5)                                   // tepat di outlet

  await context.setGeolocation(SELATAN(500))                                             // frontliner berjalan 500 m menjauh
  await page.waitForTimeout(12_000)                                                      // tunggu 12 detik tanpa menyentuh apa pun
  const diam = await angka(page); console.log(`[GPS] 12 dtk setelah pindah 500 m, jarak yang tampil: ${diam} m`)
  expect(diam).toBeLessThan(5)                                                           // TIDAK realtime: masih angka lama

  const t0 = Date.now()
  await page.getByRole('button', { name: 'Menu' }).click(); await page.getByText('Perbarui lokasi').click()
  await expect.poll(() => angka(page), { timeout: 10_000, intervals: [50] }).toBeGreaterThan(450)
  console.log(`[GPS] setelah "Perbarui lokasi", jarak benar dalam ${Date.now() - t0} ms: ${await angka(page)} m`)
})

test('check-in: tanda "dekat" (toast Batalkan) memakai posisi segar, bukan posisi lama saat halaman dibuka', async ({ page, context }) => {
  const m = buatMock(); await pasang(page, m)
  await context.setGeolocation(SELATAN(3000))                                            // halaman dibuka saat masih 3 km dari outlet
  await page.goto('/m'); await expect(page.getByText('Warung Sumber Rejeki')).toBeVisible()
  await expect.poll(() => angka(page)).toBeGreaterThan(2500)

  await context.setGeolocation(SELATAN(0))                                               // lalu tiba di outlet, tanpa memperbarui lokasi
  await page.getByText('Warung Sumber Rejeki').click()
  await page.getByRole('dialog', { name: 'Check-in di outlet ini?' }).getByRole('button', { name: 'Check-in', exact: true }).click()
  await expect(page.getByText(/Kunjungan berjalan · sejak/)).toBeVisible()
  expect(m.panggilan('checkin')[0].args.p_lat).toBeCloseTo(OUTLET.lat, 4)                // server menerima posisi segar (di outlet)
  await expect(page.getByText('Check-in di Warung Sumber Rejeki')).toBeVisible()          // toast "dekat" harus muncul
})
