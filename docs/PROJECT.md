# Project: SDM, biaya, produk, dan cost ratio

Berlaku sejak migrasi 26.

## Siapa boleh apa

| | MDM | RMDM | MDS | TL / Kormot | Frontliner |
|---|---|---|---|---|---|
| Membuat/mengubah/menghapus **nama produk** di katalog | ya | ya | tidak | tidak | tidak |
| Memilih produk untuk project (dari katalog) | ya | ya (cabangnya) | ya (cabangnya) | tidak | tidak |
| Membuat/mengubah project, SDM, biaya | ya | ya (cabangnya) | ya (cabangnya) | tidak | tidak |
| **Melihat gaji, bensin, makan, sewa motor, insentif, cost ratio** | ya | ya (cabangnya) | ya (cabangnya) | tidak | tidak |
| Menjual produk | | | | | hanya produk project-nya |

Aturan biaya dijaga di database (tabel `project_biaya`), bukan hanya disembunyikan di layar: frontliner yang memanggil API langsung pun tidak mendapat datanya.

## Alur

1. **MDM/RMDM** mengisi katalog di menu **Produk** (nama, SKU, brand, kategori, harga). Nama sama di semua cabang.
2. **MDS** membuka menu **Project** > **Buat project**. Di popup:
   - isi **Nama project**;
   - **SDM dan biaya**: tambah SDM (hanya SDM cabangnya yang belum masuk project lain), lalu isi gaji, uang bensin, uang makan, sewa motor, insentif tiap SDM;
   - **Produk project**: nyalakan *Dibawa* untuk produk yang dibawa cabang ini di project ini, dan *Fokus* untuk produk fokus. Bisa juga menyalin daftar dari project lain di cabang yang sama;
   - tekan **Buat project**, baca ringkasan di popup konfirmasi, lalu konfirmasi. Semua tersimpan dalam satu transaksi: jika ada yang salah (mis. nama kembar, SDM sudah di project lain), tidak ada yang tersimpan setengah jalan.
3. Menu **Project** hanya memuat daftar nama project. **Klik nama** untuk melihat semua keterangannya dan mengubahnya.

## Aturan SDM
- Satu SDM hanya di **satu project**. SDM yang sudah di project lain tidak muncul di daftar tambah, dan server menolak jika dipaksa. Untuk memindahkan: buka project asalnya, **Keluarkan**, simpan, lalu tambahkan di project baru.
- SDM hanya dari **cabang yang sama** dengan project.
- Mengeluarkan SDM dari project menghapus biayanya di project itu (popup konfirmasi memperingatkan ini).

## Cost ratio
`cost ratio = total biaya SDM / omzet penjualan SDM itu`. Omzet dihitung dari kunjungan yang tercatat pada project itu (kolom project dicatat saat check-in, jadi riwayat tidak berubah jika SDM pindah). Tanpa penjualan, rasio tampil "-". Warna: sampai 20% hijau, sampai 35% kuning, di atasnya merah (angka batas ada di `lib/project.ts`, fungsi `nilaiRatio`).

Biaya yang diisi dianggap **total untuk masa project** (mis. satu bulan). Cost ratio dibandingkan dengan omzet seluruh kunjungan di project itu.

## Masa peralihan
- Project yang sudah ada otomatis membawa semua produk aktif; MDS merapikannya.
- Frontliner yang **belum masuk project** tetap bisa menjual semua produk aktif (supaya kerja lapangan tidak terhenti). Begitu masuk project, hanya produk project itu. Untuk membuatnya ketat (tanpa project = tidak bisa jual), ubah `save_sales` dan `stok_tambah` agar menolak `project_id` kosong.
