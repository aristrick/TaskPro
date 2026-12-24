# Versi database dan urutan migrasi

Satu sumber kebenaran agar tidak ragu mana yang perlu dijalankan.

## Aturan singkat

- **Instalasi baru:** jalankan `database.sql`, lalu `16_migration.sql` sampai `26_migration.sql`. File `database.sql` **sudah memuat migrasi 03 sampai 15** (diperiksa otomatis terhadap isi tiap file migrasi), jadi 03 sampai 15 tidak perlu dijalankan lagi.
- **Database yang sudah berjalan:** jalankan hanya migrasi yang belum terpasang, urut dari yang terkecil. Gunakan kolom "Cek terpasang" di bawah untuk memastikan; hasilnya `true` berarti sudah ada.
- Semua migrasi aman dijalankan ulang dan hanya menambah (tidak menghapus atau mengubah data). Migrasi 16 tidak mengubah apa pun yang sudah ada.
- `06b_ubah_data_lama.sql` bersifat **opsional** dan **mengubah data lama** (format kode outlet). Jalankan hanya jika memang ingin memigrasi kode outlet lama, setelah 06 dan sebelum menambah outlet baru.
- `seed_mdm.sql` hanya untuk membuat akun MDM pertama pada instalasi baru.

## Tabel migrasi

| Migrasi | Isi | Sudah di `database.sql` | Cek terpasang (SQL Editor) |
|---|---|---|---|
| 03 | RMDM hanya melihat cabang yang dia cover | ya | `select to_regproc('public.my_cabang_ids') is not null;` |
| 04 | Produk, kunjungan (check-in/out), penjualan, radius 50 m | ya | `select to_regproc('public.jarak_m') is not null;` |
| 05 | Hak edit outlet frontliner, akses kunjungan TL/Kormot | ya | `(tidak ada objek baru; berupa perubahan kebijakan akses)` |
| 06 | Outlet ID acak 9 digit, kode outlet baru, pengecualian GPS | ya | `select to_regproc('public.set_outlet_code') is not null;` |
| 07 | Outlet ID 9 angka acak untuk semua outlet (src_id) | ya | `select exists(select 1 from information_schema.columns where table_name='outlets' and column_name='src_id');` |
| 08 | MDS hanya 1 cabang; sesi 1 perangkat dan logout paksa | ya | `select to_regproc('public.sesi_klaim') is not null;` |
| 09 | Fungsi internal tertutup, stok pembawaan harian | ya | `select to_regproc('public.stok_hari_ini') is not null;` |
| 10 | Project (kolom Project di Excel) | ya | `select to_regproc('public.project_set_member') is not null;` |
| 11 | Produk fokus per project | ya | `select to_regproc('public.save_sales') is not null;` |
| 12 | Indeks, zona waktu per cabang, audit, rekap di SQL, log error, pemantau kapasitas | ya | `select to_regproc('public.cabang_tz') is not null;` |
| 13 | Hapus paksa outlet, edit kunjungan/penjualan, arsip outlet | ya | `select to_regproc('public.outlet_hapus_massal') is not null;` |
| 14 | Batas minimal waktu check-in ke check-out | ya | `select to_regproc('public.checkout') is not null;` |
| 15 | Performa RLS dan rekap untuk 45+ frontliner | ya | `select to_regproc('public.rekap_saya') is not null;` |
| 16 | Check-out tertunda untuk sinyal lemah (checkout_tertunda) | tidak | `select to_regproc('public.checkout_tertunda') is not null;` |
| 17 | Hapus penjualan khusus MDM (penjualan_hapus) | tidak | `select to_regproc('public.penjualan_hapus') is not null;` |
| 18 | Hapus seluruh kunjungan khusus MDM (kunjungan_hapus) | tidak | `select to_regproc('public.kunjungan_hapus') is not null;` |
| 19 | Schedule Taskforce: jadwal rayon per frontliner dan kunci jadwal | tidak | `select to_regproc('public.jadwal_hari_ini') is not null;` |
| 20 | Pembatalan check-in (batal_checkin) | tidak | `select to_regproc('public.batal_checkin') is not null;` |
| 21 | Jam berlaku aturan radius 50 m | tidak | `select exists(select 1 from settings where key='radius_jam');` |
| 22 | Tracking Go: Back Tracking, OTJ, Riwayat | tidak | `select to_regproc('public.backtrack_simpan') is not null;` |
| 23 | Saklar cetak struk frontliner (khusus MDM) | tidak | `select exists(select 1 from settings where key='cetak_aktif');` |
| 24 | Outlet ganda: satu outlet di beberapa rayon (Schedule dan HP) | tidak | `select to_regproc('public.outlet_rayon_tambah') is not null;` |
| 25 | Nomor faktur berurutan per cabang | tidak | `select exists(select 1 from information_schema.columns where table_name='visits' and column_name='no_faktur');` |
| 26 | Produk per project, biaya per SDM (cost ratio), katalog produk hanya MDM/RMDM, SDM satu project | tidak | `select to_regproc('public.project_simpan') is not null;` |
| 27 | Biaya dihitung per project (gaji, bensin, makan, sewa motor x SDM x hari kerja; insentif total), periode bulanan | tidak | `select to_regclass('public.project_biaya_bulanan') is not null;` |
| 28 | Urutan produk project | tidak | lihat 28_migration.sql |
| 29 | Tema tampilan | tidak | lihat 29_migration.sql |
| 30 | Kategori produk | tidak | lihat 30_migration.sql |
| 31 | DMP cloning | tidak | lihat 31_migration.sql |
| 32 | Perbaikan rincian Rekap | tidak | lihat 32_migration.sql |
| 33 | Cloning tanpa batas frontliner | tidak | lihat 33_migration.sql |
| 34 | Check-out oleh atasan | tidak | lihat 34_migration.sql |
| 35 | Pantau kunjungan hari ini | tidak | lihat 35_migration.sql |
| 36 | Penerima notifikasi Telegram | tidak | lihat 36_migration.sql |
| 40 | Alarm pengingat belum input | tidak | `select to_regproc('public.telegram_alarm_ambil') is not null;` |
| 39 | Grup Telegram per region dan per cabang | tidak | `select to_regclass('public.telegram_grup') is not null;` |
| 38 | Rekap Telegram per frontliner dan notifikasi belum input | tidak | `select to_regproc('public.notif_report_buat') is not null;` |
| 37 | Bot Telegram: akun, kode, antrean, fungsi, dan pemicu | tidak | `select to_regclass('public.telegram_akun') is not null;` |

## Migrasi 16 (opsional, disarankan untuk frontliner di area sinyal lemah)

Aplikasi tetap berjalan tanpa migrasi ini. Tanpa 16, check-out yang tertunda karena sinyal tetap terkirim otomatis, tetapi jam check-out yang tercatat adalah jam saat terkirim (memakai `checkout()` biasa). Dengan 16, yang tercatat adalah jam saat frontliner menekan tombol. Pagar keamanannya: hanya kunjungan milik sendiri yang masih berjalan, waktu tidak boleh sebelum check-in atau di masa depan, tidak boleh lebih tua dari 48 jam, dan batas minimal check-out dihitung dari waktu yang dikirim.

## Migrasi 17 (wajib jika ingin memakai tombol Hapus di menu Edit Penjualan)

Menambah fungsi `penjualan_hapus`. Tanpa migrasi ini, tombol Hapus menampilkan pesan gagal dari server dan tidak ada data yang berubah. Aturannya: hanya MDM, alasan wajib (minimal 3 huruf), kunjungan harus sudah check-out dan memang punya penjualan. Yang dihapus hanya baris penjualannya: kunjungan tetap ada (jam check-in dan check-out utuh) dan menjadi kunjungan tanpa penjualan. Nilai lama dan alasan dicatat di `audit_log` dengan aksi `HAPUS_PENJUALAN`, jadi bisa dilihat di Pantau > Jejak audit. Stok pembawaan otomatis kembali karena stok dihitung dari penjualan.

## Migrasi 18 (untuk tombol "Hapus seluruh kunjungan" di Edit Penjualan)

Menambah fungsi `kunjungan_hapus`. Menghapus **satu kunjungan beserta seluruh penjualannya** (penjualan ikut terhapus lewat `on delete cascade`). Cocok untuk check-in salah outlet atau kunjungan ganda, termasuk kunjungan yang masih berjalan (frontliner lalu bisa check-in lagi). Aturannya sama dengan migrasi 17: hanya MDM, alasan wajib (minimal 3 huruf), dan seluruh isinya dicatat di `audit_log` dengan aksi `HAPUS_KUNJUNGAN` (termasuk penanda apakah kunjungan masih berjalan). Untuk hanya menghapus penjualan dan mempertahankan kunjungannya, pakai migrasi 17. Tanpa migrasi 18, pilihan ini menampilkan pesan gagal dan tidak ada data yang berubah.

## Migrasi 19 (untuk menu Schedule dan kunci jadwal)

Menambah tabel `schedule_taskforce` (frontliner, minggu 1–4, hari Senin–Sabtu, rayon 1–24), kolom `profiles.schedule_locked` dan `cabang.schedule_start`, serta fungsi `schedule_tambah`, `schedule_lepas`, `schedule_isi_urut`, `schedule_kunci`, `schedule_set_start`, `schedule_posisi`, dan `jadwal_hari_ini`. Tidak mengubah data yang ada.

- **Siapa melakukan apa:** MDS, RMDM, dan MDM mengisi jadwal frontliner di cabang wewenangnya. Hanya **MDM dan RMDM** yang bisa mengunci jadwal dan mengatur awal siklus. Perubahan kunci dan awal siklus tercatat di Jejak Audit (`KUNCI_JADWAL`, `BUKA_KUNCI_JADWAL`, `ATUR_SIKLUS_JADWAL`).
- **Siklus:** Minggu ke 1 → 4 lalu kembali ke 1, dihitung dari Senin awal siklus cabang (zona waktu cabang). Selama belum diatur dipakai patokan bawaan Senin 1 Jan 2024; sebaiknya MDM/RMDM mengaturnya agar Minggu ke 1 sesuai lapangan. Hari Minggu tidak punya jadwal.
- **Saat terkunci:** layar HP hanya menampilkan outlet rayon jadwal hari itu, tanpa pilihan rayon. Dijaga juga di database: check-in di luar rayon jadwal ditolak, dan frontliner terkunci tidak bisa memindahkan outlet ke rayon lain. Hari tanpa jadwal berarti tidak ada kunjungan. Kunci hanya bisa dinyalakan jika jadwal frontliner sudah terisi, dan rayon terakhir tidak bisa dilepas selama terkunci.
- **Tanpa migrasi 19:** aplikasi tetap berjalan; halaman Schedule menampilkan petunjuk menjalankan migrasi, dan HP frontliner bekerja seperti biasa (tidak ada kunci).

## Migrasi 22 (untuk menu Tracking Go)

Menambah tabel `backtrack_konfirmasi` dan `otj_penilaian`, serta fungsi `backtrack_simpan` dan `otj_simpan`. Tidak mengubah data yang ada. Konfirmasi Back Tracking wajib dalam radius 50 m dari outlet (dihitung di database), hanya sekali per kunjungan, dan hanya MDM/RMDM yang bisa menghapus (tercatat di Jejak Audit). Tanpa migrasi ini aplikasi tetap berjalan; halaman Tracking Go menampilkan petunjuk menjalankannya. Detail: `docs/TRACKING-GO.md`.

## Migrasi 23 (saklar cetak struk, khusus MDM)

Menambah satu baris `cetak_aktif` di tabel `settings` (bawaan aktif). MDM mematikannya dari **Aturan & Sistem > Cetak struk penjualan frontliner**: tawaran cetak setelah check-out, menu *Printer dan struk*, dan *Cetak ulang struk terakhir* hilang di semua HP frontliner. Penjualan dan check-out tidak berubah. Tanpa migrasi ini aplikasi tetap jalan (cetak dianggap aktif), tetapi saklar tidak bisa disimpan. Perubahan tercatat di Jejak Audit.

## Migrasi 24 (outlet ganda antar rayon, jalankan setelah 19)

Menambah tabel `outlet_rayon_tambahan` serta fungsi `outlet_rayon_tambah` dan `outlet_rayon_lepas`. Satu outlet tetap **satu baris** (Outlet ID unik dan riwayat penjualannya tidak terpecah); `outlets.rayon` tetap rayon utama, dan rayon lain dicatat di tabel baru. Tidak ada data lama yang diubah.

- **Satu hal yang diganti:** fungsi pemicu `visits_cek_jadwal` (dari migrasi 19) agar check-in di outlet ganda diterima untuk frontliner yang jadwalnya dikunci. Untuk outlet biasa perilakunya sama persis.
- **Wewenang:** MDM semua outlet; RMDM dan MDS outlet di cabang wewenangnya; frontliner hanya outletnya sendiri. Jadwal terkunci: frontliner hanya boleh menambah ke rayon jadwal hari ini, dan hanya melepas rayon yang ia tambahkan sendiri. Tercatat di Jejak Audit (`OUTLET_RAYON_TAMBAH`, `OUTLET_RAYON_LEPAS`).
- **Tanpa migrasi 24:** aplikasi tetap berjalan seperti biasa; tombol *Outlet dari rayon lain* di Schedule memberi petunjuk menjalankan migrasi, dan di HP daftar outlet tampil tanpa tanda ganda.

## Migrasi 25 (nomor faktur berurutan)

Menambah kolom `cabang.faktur_seq`, `cabang.faktur_prefix`, `cabang.faktur_seri` dan `visits.no_faktur` (unik), serta pemicu yang memberi nomor `101178799_0007602.1001` pada setiap kunjungan baru. Kunjungan lama diberi nomor berurutan menurut waktu check-in per cabang. Tidak mengubah penjualan. Tanpa migrasi ini aplikasi tetap berjalan dan struk memakai nomor cadangan dari ID kunjungan.

## Migrasi 26 (produk per project, biaya per SDM, katalog hanya MDM/RMDM)

Menambah tabel `project_products` (produk yang dibawa tiap project) dan `project_biaya` (gaji, uang bensin, uang makan, sewa motor, insentif per SDM per project), serta fungsi `project_simpan` dan `project_cost_ratio`. Mengganti `project_set_member`, `save_sales`, dan `stok_tambah`. Tidak menghapus data penjualan atau riwayat. Detail pemakaian: `docs/PROJECT.md`.

- **Katalog produk hanya MDM dan RMDM.** Kebijakan tulis tabel `products` tidak lagi mengizinkan MDS. MDS hanya memilih produk dari katalog untuk project-nya, jadi nama produk sama di semua cabang.
- **Produk per project.** Project yang sudah ada otomatis diberi semua produk aktif (perilaku lama tidak berubah) ditambah produk fokusnya; MDS lalu merapikan daftar per project. Produk fokus wajib bagian dari produk project (kunci asing), dan melepas produk dari project ikut melepas fokusnya. `save_sales` dan `stok_tambah` menolak produk di luar project frontliner. Frontliner yang belum masuk project tetap memakai semua produk aktif selama masa peralihan.
- **Biaya per SDM bersifat rahasia.** Hanya MDM, RMDM, dan MDS (cabang wewenangnya) yang bisa membaca `project_biaya`. Frontliner, TL, dan Kormot tidak. Tabel ini tidak punya kebijakan tulis: perubahan hanya lewat `project_simpan` (satu transaksi, dicatat di Jejak Audit).
- **SDM hanya di satu project.** `project_set_member` dan `project_simpan` menolak SDM yang sudah ada di project lain; keluarkan dulu dari project asalnya. SDM juga harus dari cabang yang sama dengan project. Mengeluarkan SDM menghapus biayanya di project itu.
- **Cost ratio** = total biaya SDM dibagi omzet penjualan SDM itu pada kunjungan yang tercatat di project (`project_cost_ratio`, opsional dibatasi tanggal menurut zona waktu cabang).
- **Tanpa migrasi 26:** HP frontliner tetap berjalan (memakai semua produk aktif). Halaman Project menampilkan petunjuk menjalankan migrasi dan tombol Buat project nonaktif.

## Migrasi 27 (biaya per project)

Menambah tabel `project_biaya_bulanan` (satu baris per project: periode bulan, hari kerja, gaji, uang bensin, uang makan, sewa motor, insentif), fungsi `project_simpan` versi tujuh parameter (menambah `p_biaya`), dan `project_cost_ratio_bulan`. Hanya menambah: tabel `project_biaya` dan fungsi migrasi 26 tidak diubah atau dihapus, tetapi aplikasi tidak lagi memakainya.

- **Perhitungan.** Total = SDM × (gaji + sewa motor) + SDM × hari kerja × (uang bensin + uang makan) + insentif. Biaya per SDM = total dibagi jumlah SDM.
- **Rahasia seperti sebelumnya.** Hanya MDM, RMDM, dan MDS cabangnya yang bisa membaca `project_biaya_bulanan`; tidak ada kebijakan tulis, perubahan hanya lewat `project_simpan` (satu transaksi, tercatat di jejak audit).
- **Cost ratio** per SDM dihitung dari omzet bulan periode project (zona waktu cabang). Kosong bila omzet 0.
- **Data biaya per SDM dari migrasi 26 tidak dipindahkan.** Project yang sudah ada perlu diisi biayanya sekali lagi di popup (nilai lama tetap tersimpan di `project_biaya`).
- **Tanpa migrasi 27:** halaman Project menampilkan petunjuk dan tombol Buat project nonaktif.

## Migrasi 32 (perbaikan Rekap frontliner)

Mengganti fungsi `rekap_saya` agar daftar outlet per hari menyertakan `id` dan rincian produk (nama, pcs, nilai). Tanpa ini, klik nama outlet di Rekap HP menampilkan "Terjadi kesalahan". Tidak mengubah tabel; aman dijalankan ulang.

## Migrasi 33 (cloning lebih dari 2 frontliner)

Menghapus batas "maksimal 2 frontliner per outlet" pada `outlet_clone_cek` dan `outlet_clone_proses`. Satu outlet boleh dicover 3 frontliner atau lebih. Tidak ada penguncian: bila produk di Project frontliner baru sama dengan frontliner lain di outlet itu (pemilik asli dan semua clone), aplikasi hanya meminta konfirmasi Lanjut atau Batal. Jalankan setelah 31; aman dijalankan ulang. Tanpa migrasi 33, aplikasi tetap bisa menambah frontliner kedua, tetapi yang ketiga ditolak database.

## Migrasi 34 (check-out oleh atasan)

Menambah kolom `visits.checkout_oleh` dan `visits.checkout_alasan`, serta fungsi `kunjungan_berjalan` dan `checkout_atasan`. Dipakai di halaman **Pantau > Kunjungan hari ini**: TL/Kormot (bawahannya), MDS/RMDM (cabangnya), MDM (semua). Tanpa cek radius; jam check-out = saat tombol ditekan; dicatat di Jejak Audit (`CHECKOUT_ATASAN`). Penjualan yang masih berupa draf di HP frontliner tidak ikut tersimpan. Aman dijalankan ulang.

## Migrasi 35 (kunjungan hari ini per frontliner)

Menambah fungsi `pantau_frontliner` dan `pantau_kunjungan` untuk **Pantau > Kunjungan hari ini**. Jalankan setelah 34. Aman dijalankan ulang.
