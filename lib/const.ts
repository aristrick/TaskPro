export const KATEGORI = ['General Trade']
export const ACCOUNTS = ['Retail', 'Pengecer / Retailer / Rombong', 'Warung Seduh', 'Warung Nasi', 'Warung Kopi', 'Kantin']
export const PREFIX = ['Tk', 'Wr', 'Wrn', 'Wrk', 'Rb']   // Toko, Warung, Warung Nasi, Warung Kopi, Rombong
// Nama lengkap hanya untuk tampilan; yang disimpan di data tetap singkatan. `account` = isian awal, tetap bisa diubah.
export const JENIS: Record<string, { nama: string; account: string }> = {
  Tk: { nama: 'Toko', account: 'Retail' },
  Wr: { nama: 'Warung', account: 'Retail' },
  Wrn: { nama: 'Warung Nasi', account: 'Warung Nasi' },
  Wrk: { nama: 'Warung Kopi', account: 'Warung Kopi' },
  Rb: { nama: 'Rombong', account: 'Pengecer / Retailer / Rombong' },
}
export const HP_MENYUSUL = '085000000000'   // nomor pengganti bila No. HP baru diisi di kunjungan berikutnya
