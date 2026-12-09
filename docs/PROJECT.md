# Project: SDM, biaya, produk, dan cost ratio

Berlaku sejak migrasi 26. Sejak migrasi 27 biaya diisi **per project**, bukan per SDM.

## Siapa boleh apa

| | MDM | RMDM | MDS | TL / Kormot | Frontliner |
|---|---|---|---|---|---|
| Membuat/mengubah/menghapus **nama produk** di katalog | ya | ya | tidak | tidak | tidak |
| Memilih produk untuk project (dari katalog) | ya | ya (cabangnya) | ya (cabangnya) | tidak | tidak |
| Membuat/mengubah project, SDM, biaya | ya | ya (cabangnya) | ya (cabangnya) | tidak | tidak |
| **Melihat gaji, bensin, makan, sewa motor, insentif, cost ratio** | ya | ya (cabangnya) | ya (cabangnya) | tidak | tidak |
| Menjual produk | | | | | hanya produk project-nya |

Aturan biaya dijaga di database (tabel `project_biaya_bulanan`), bukan hanya disembunyikan di layar: frontliner yang memanggil API langsung pun tidak mendapat datanya.

## Alur

1. **MDM/RMDM** mengisi katalog di menu **Produk** (nama, SKU, brand, kategori, harga). Nama sama di semua cabang.
2. **MDS** membuka menu **Project** > **Buat project**. Di popup:
   - isi **Nama project**;
   - **SDM**: cari lewat kolom pencarian (nama atau ID) lalu klik **Tambah**, atau **Tambah semua**. Daftar *Tersedia* hanya memuat SDM cabangnya yang belum masuk project lain; *Anggota project* di sebelahnya, dengan tombol **Keluarkan**;
   - **Biaya project**: pilih **Periode** (bulan), cek **Hari kerja** (otomatis dari kalender, bisa diubah manual untuk libur nasional), lalu isi gaji, uang bensin, uang makan, sewa motor, dan insentif **sekali untuk seluruh project**. Rincian dan totalnya langsung dihitung di bawahnya;
   - **Produk project**: nyalakan *Dibawa* untuk produk yang dibawa cabang ini di project ini, dan *Fokus* untuk produk fokus. Bisa juga menyalin daftar dari project lain di cabang yang sama;
   - tekan **Buat project**, baca ringkasan di popup konfirmasi, lalu konfirmasi. Semua tersimpan dalam satu transaksi: jika ada yang salah (mis. nama kembar, SDM sudah di project lain), tidak ada yang tersimpan setengah jalan.
3. Menu **Project** hanya memuat daftar nama project. **Klik nama** untuk melihat semua keterangannya dan mengubahnya.

## Aturan SDM
- Satu SDM hanya di **satu project**. SDM yang sudah di project lain tidak muncul di daftar tambah, dan server menolak jika dipaksa. Untuk memindahkan: buka project asalnya, **Keluarkan**, simpan, lalu tambahkan di project baru.
- SDM hanya dari **cabang yang sama** dengan project.
- Mengeluarkan SDM tidak menghapus riwayat penjualannya; biaya project dihitung ulang dari jumlah SDM yang tersisa.

## Biaya per project
Biaya diisi satu kali per project, lalu dihitung otomatis:

| Komponen | Diisi sebagai | Dihitung |
|---|---|---|
| Gaji | per SDM per bulan | SDM × gaji |
| Sewa motor | per SDM per bulan | SDM × sewa motor |
| Uang bensin | per SDM per hari kerja | SDM × hari kerja × uang bensin |
| Uang makan | per SDM per hari kerja | SDM × hari kerja × uang makan |
| Insentif | total untuk seluruh project | tidak dikalikan |

**Hari kerja** diisi otomatis dari kalender bulan periode (pilihan *Senin–Sabtu* atau *Senin–Jumat*). Libur nasional tidak dikurangi otomatis: ketik angka hari kerja yang benar di kolomnya, atau tekan *Pakai otomatis* untuk kembali. Mengganti periode atau pilihan kalender menghitung ulang hari kerja.

Contoh: 5 SDM, gaji Rp 3.000.000, sewa motor Rp 500.000, bensin Rp 20.000 dan makan Rp 25.000 per hari, 26 hari kerja, insentif Rp 1.000.000 → 5 × 3.500.000 + 5 × 26 × 45.000 + 1.000.000 = Rp 24.350.000, atau Rp 4.870.000 per SDM.

## Cost ratio
`cost ratio per SDM = (total biaya project / jumlah SDM) / omzet SDM itu pada bulan periode`; `cost ratio project = total biaya / omzet semua SDM`. Insentif dibagi rata ke semua SDM. Omzet dihitung dari kunjungan yang tercatat pada project itu dalam bulan periode (kolom project dicatat saat check-in, jadi riwayat tidak berubah jika SDM pindah). Tanpa penjualan atau biaya yang belum diisi, rasio tampil "-". Warna: sampai 20% hijau, sampai 35% kuning, di atasnya merah.

## Masa peralihan
- Project yang sudah ada otomatis membawa semua produk aktif; MDS merapikannya.
- Frontliner yang **belum masuk project** tetap bisa menjual semua produk aktif (supaya kerja lapangan tidak terhenti). Begitu masuk project, hanya produk project itu. Untuk membuatnya ketat (tanpa project = tidak bisa jual), ubah `save_sales` dan `stok_tambah` agar menolak `project_id` kosong.
