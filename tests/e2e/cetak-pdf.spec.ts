// Tata letak struk saat dicetak lewat dialog sistem / disimpan PDF. Memakai HTML yang sama dengan aplikasi (htmlSistem).
import { test, expect } from '@playwright/test'
import { barisStruk, type Struk } from '../../lib/escpos'
import { htmlSistem } from '../../lib/printer'

const struk: Struk = { judul: 'FAKTUR PENJUALAN', footer: '', nomor: '80B29EB2', waktu: '08-12-2026 / 10:14', outlet: 'Wr agnes', alamat: 'Jalan percetakan negara II Makam No.23', frontliner: 'X', userId: '0100-TMTB01',
  kodePelanggan: '0100-TMTB01-000000019', cetakan: 2, total: 39500, cabang: 'Jl. Danau Sunter Utara No.15-16 Blok N 1, RT.10/RW.11, Sunter Agung, Kec. Tj. Priok, Jkt Utara',
  items: [{ nama: 'BONTEH MATCHA', qty: 1, harga: 19500 }, { nama: 'BONTEH TEH TARIK', qty: 1, harga: 20000 }] }

for (const w of [32, 48] as const) {
  test(`PDF ${w === 32 ? '58' : '80'} mm: semua baris di dalam satu kotak, tengah benar-benar di tengah, tidak ada yang meluap`, async ({ page }) => {
    await page.setViewportSize({ width: 900, height: 1200 })     // seperti halaman A4 lebar: kotak harus tetap sempit dan di tengah
    await page.setContent(htmlSistem(barisStruk(struk, w), w))
    const kotak = await page.locator('.s').boundingBox(); expect(kotak).toBeTruthy()
    expect(kotak!.width).toBeLessThan(450)                                                    // bukan selebar halaman
    expect(Math.abs(kotak!.x + kotak!.width / 2 - 450)).toBeLessThan(3)                      // kotak di tengah halaman
    const meluap = await page.evaluate(() => { const s = document.querySelector('.s')!.getBoundingClientRect(); return Array.from(document.querySelectorAll('.s > div:not(.qr)')).filter(d => { const r = document.createRange(); r.selectNodeContents(d); const b = r.getBoundingClientRect(); return b.width > 0 && (b.right > s.right + 1 || b.left < s.left - 1) }).length })
    expect(meluap).toBe(0)
    const qr = await page.locator('.s .qr svg').boundingBox(); expect(qr).toBeTruthy()
    expect(Math.abs(qr!.x + qr!.width / 2 - (kotak!.x + kotak!.width / 2))).toBeLessThan(3)    // QR di tengah kotak
    const lebarKarakter = await page.evaluate(() => { const d = document.querySelector('.s > div:nth-child(3)')!; const r = document.createRange(); r.selectNodeContents(d); return r.getBoundingClientRect().width / (d.textContent || '').length })
    expect(lebarKarakter * w).toBeLessThanOrEqual(kotak!.width + 1)                          // font monospace pas dengan jumlah kolom
  })
}
