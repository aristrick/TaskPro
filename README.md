# TaskPro
## Instalasi baru
1. Supabase → SQL Editor: jalankan `database.sql` (sudah memuat migrasi 01–15), lalu `16_migration.sql` sampai `36_migration.sql` (semuanya, urut). Tabel lengkap dan cara mengecek versi: `docs/VERSI-DATABASE.md`.
2. Authentication → Users → Add user `mdm01@taskpro.app` (Auto Confirm), lalu jalankan `seed_mdm.sql`.
3. `.env.example` → `.env.local`, isi 3 nilai (Project Settings → API). Jangan di-commit.
4. `npm install` → `npm run dev`. Login `MDM01`.
## Database yang sudah berjalan
Jalankan hanya migrasi yang belum terpasang, urut dari yang terkecil. Cara mengeceknya ada di `docs/VERSI-DATABASE.md`. Catatan lama per migrasi: migrasi 14 (batas minimal check-out per frontliner): jalankan `14_migration.sql`. Migrasi 11 (produk fokus per project): jalankan `11_migration.sql`. Migrasi 10 (Project): jalankan `10_migration.sql`. Jalankan hanya migrasi yang belum: `06_migration.sql`, `07_migration.sql`, lalu **`08_migration.sql`** (MDS 1 cabang + sesi perangkat/logout paksa; jika ada MDS yang memegang >1 cabang, hanya cabang berkode terkecil yang dipertahankan) (Outlet ID 9 angka acak untuk semua outlet). Opsional `06b_ubah_data_lama.sql`: ubah kode outlet hasil import lama ke format baru.
## Urutan pemakaian
MDM: Cabang → MDS & RMDM → Produk (katalog; hanya MDM/RMDM yang membuat nama produk). MDS: Frontliner (TL/Kormot dulu, lalu Frontliner) → Outlet > Import DMP → Project (isi SDM, biaya, dan produk project dari katalog). Frontliner: buka di HP.
## Deploy (GitHub + Vercel)
1. Buat repo GitHub, push folder ini (`.env.local` sudah masuk .gitignore).
2. vercel.com → Add New Project → pilih repo. Framework Next.js terdeteksi otomatis.
3. Environment Variables: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`. Deploy.
4. Domain: Project → Settings → Domains. HTTPS otomatis (wajib agar GPS jalan di HP).

## Aturan akun & sesi
- MDS = tepat 1 cabang (wajib dipilih saat membuat akun). RMDM = boleh banyak cabang (diatur MDM).
- Sesi login tersimpan di browser: refresh tidak logout. Logout hanya lewat tombol Log out (dengan konfirmasi) atau logout paksa.
- Frontliner hanya bisa aktif di 1 perangkat. Login dari perangkat lain ditolak selama akunnya aktif (terlihat dalam 10 menit terakhir).
- MDM/RMDM/MDS melihat penanda Aktif di daftar akun dan bisa menekan Logout paksa. Perangkat yang bersangkutan keluar dalam maksimal 45 detik.

## Migrasi 09 (keamanan + stok pembawaan)
Jalankan `09_migration.sql` sekali. Isinya: fungsi internal database tidak lagi bisa dipanggil tanpa login; frontliner hanya membaca outlet
milik Kode MD-nya; dan **stok pembawaan harian** (frontliner: Profile > Tambahkan stok pembawaan). Penjualan tidak bisa melebihi stok yang dibawa
pada hari itu (WIB). MDM bisa mematikan aturan ini dari halaman Home selama masa peralihan.
Draf penjualan tersimpan otomatis di perangkat selama kunjungan berjalan, sehingga tidak hilang jika halaman dimuat ulang.

## Menguji SQL
`pip install pgserver` lalu `python tests/sql/run.py` (Postgres tertanam, tidak menyentuh Supabase Anda).

## Migrasi 12 dan seterusnya (jalankan `12_migration.sql` sekali)
Indeks, zona waktu per cabang (WIB/WITA/WIT), bukti lokasi check-in dan penanda kunjungan mencurigakan, jejak audit, pindah outlet massal,
stok oleh MDS dan laporan stok, rekap harian di SQL, log error, cache alamat, dan pemantau kapasitas. Halaman baru: **Stok**, **Pantau**;
**Project** dan **Cabang** (zona waktu) diperluas; **Outlet** punya "Pindahkan outlet".

## Variabel lingkungan tambahan (Vercel)
- `GEOCODE_CONTACT`: email/URL Anda, dikirim sebagai identitas ke layanan alamat gratis.
- `NEXT_PUBLIC_SITE_URL`: alamat situs (opsional).
- `NEXT_PUBLIC_DB_LIMIT_MB`: batas penyimpanan untuk kartu kapasitas (bawaan 500; ubah jika paket naik).

## Tes, CI, dan backup
- `npm run typecheck` (mode strict), `npm test` (tes unit), `npm run test:sql` (tes aturan database; butuh `pip install pgserver`).
- `.github/workflows/ci.yml` menjalankan semuanya tiap push. `.github/workflows/backup.yml` membuat backup harian: lihat `docs/PEMULIHAN.md`.
- Paket gratis Supabase: lihat `docs/PAKET-GRATIS.md`.

## Pasang di layar HP
Buka situs lewat HTTPS di Chrome Android: menu ⋮ > *Tambahkan ke layar utama*. Di iPhone: Safari > Bagikan > *Tambah ke Layar Utama*.

## Migrasi 13 (jalankan `13_migration.sql` sekali)
- **Hapus paksa outlet frontliner** (khusus MDM): halaman Outlet > *Hapus paksa outlet*. Pilih frontliner dan rayon (kosong = semua). Ada mode aman (outlet yang pernah dikunjungi dilewati)
  dan mode permanen (kunjungan dan penjualannya ikut terhapus), dikunci dengan mengetik Kode MD. Outlet yang dihapus diarsipkan 90 hari dan tercatat di audit.
- **Edit penjualan** (khusus MDM): menu Edit Penjualan. Ubah waktu check-in/check-out dan baris penjualan (produk, pcs, harga). Wajib beralasan; nilai lama dan baru tercatat di Jejak Audit.
- **Cetak struk**: lihat `docs/CETAK-STRUK.md`. Tidak butuh migrasi.

## Migrasi 14 (jalankan `14_migration.sql` sekali)
**Batas minimal check-out per frontliner**: halaman Frontliner, kolom *Min. check-out* (menit). 0 = tanpa batas. Bisa diatur MDS, RMDM, dan MDM untuk cabang yang menjadi wewenangnya.
Aturan dijaga di database. Di HP, tombol Check-out menampilkan hitung mundur sampai batas terlewati.

## Migrasi 15 (jalankan `15_migration.sql` sekali): performa untuk 45+ frontliner
Kebijakan akses dibungkus agar dihitung sekali per query (Home, Report, Stok, dan daftar jauh lebih cepat) dan tab Rekap di HP mengirim data ±10x lebih kecil.
Aplikasi tetap berjalan tanpa migrasi ini (otomatis memakai cara lama), hanya lebih lambat dan lebih boros kuota. Angka ukur: `docs/KAPASITAS.md`.

## Import DMP
Format file diperiksa sebelum diproses (jenis file, kolom wajib, nama kolom yang hampir sama, STATUS, baris contoh), dan ada tombol **Unduh format contoh** (sheet DMP, CONTOH, PETUNJUK) yang memakai kode cabang terpilih. Penjelasan lengkap aturan dan pemilihan sheet: `docs/IMPORT-DMP.md`.

## Keamanan sesi dan fitur admin
- **Keluar otomatis:** akun MDS, RMDM, dan MDM yang tidak beraktivitas (klik, ketik, gulir, sentuh) selama 30 menit keluar otomatis. Satu menit sebelumnya muncul peringatan dengan hitung mundur dan tombol "Tetap masuk". Setelah keluar, halaman login menjelaskan alasannya. Waktu aktivitas disimpan di perangkat (dibagi antar tab), jadi sesi yang dibuka lagi setelah lama langsung diminta login. Frontliner, TL, dan Kormot tidak terkena. Batasnya ada di `lib/inaktif.ts` (`BATAS_MENIT`).
- **Hapus (khusus MDM):** menu Edit Penjualan, tombol Hapus pada baris kunjungan, lalu pilih **penjualan saja** (kunjungan tetap ada, migrasi 17) atau **seluruh kunjungan** (kunjungan dan penjualannya hilang, termasuk yang masih berjalan, migrasi 18). Alasan wajib dan tercatat di Jejak Audit.
- **Jumlah penjualan di HP** bisa diketik bebas ("20", "02", dikosongkan lalu ketik ulang); nilainya dirapikan saat kolom ditinggalkan dan dibatasi sisa stok.
- **Dialog check-in:** mengetuk outlet selalu membuka dialog berisi nama, alamat, kecamatan, dan kelurahan, masing-masing dengan tombol **Salin** untuk ditempel ke aplikasi kantor.
- **Saklar cetak (khusus MDM):** Aturan & Sistem > *Cetak struk penjualan frontliner* (jalankan `23_migration.sql`). Mati = semua fitur cetak di HP frontliner hilang.
- **Batas minimal check-out:** diubah dari menu Frontliner lewat dialog (pilih menit, lihat ringkasan, Simpan) dan ada tombol Urungkan. Nilai 0 sampai 120 menit.

## Mode sinyal lemah (layar frontliner)
Aplikasi tetap bisa dibuka tanpa sinyal setelah pernah dibuka online sekali, dan check-out yang gagal karena jaringan disimpan di HP lalu dikirim otomatis. Check-in tetap butuh internet. Penjelasan, batasan, dan cara mengujinya: `docs/SINYAL-LEMAH.md`. Butuh migrasi 16 agar jam check-out tercatat tepat (tanpa 16 tetap berjalan).

## Schedule Taskforce (jalankan `19_migration.sql` sekali)
Menu **Schedule** (MDS, RMDM, MDM): jadwal rayon per frontliner untuk Senin–Sabtu selama Minggu ke 1–4 (24 rayon). Tekan **+** pada sebuah hari untuk memilih rayon; daftar outlet (nama dan Outlet ID) mengikuti rayon itu.
Siklus berputar 1 → 4 → 1; MDM/RMDM mengatur **awal siklus** (Senin Minggu ke 1) per cabang. **Kunci jadwal** (hanya MDM dan RMDM): jika menyala, frontliner tidak bisa memilih rayon di HP dan check-in di luar rayon jadwal hari itu ditolak oleh database. Aplikasi tetap jalan tanpa migrasi 19 (jadwal dianggap tidak ada). Detail: `docs/VERSI-DATABASE.md`.

## Tracking Go (jalankan `22_migration.sql` sekali)
Menu **Tracking Go**: **Back Tracking** (rute kunjungan, konfirmasi outlet di lokasi maksimal 50 m, unduh Report Back Track), **OTJ** (penilaian 3 tahap, Taskforce dan MD GT), dan **Riwayat**. Memakai data kunjungan, penjualan, dan outlet TaskPro, tanpa upload data. Penjelasan lengkap: `docs/TRACKING-GO.md`.

## Pengujian
| Perintah | Isi |
|---|---|
| `npm run typecheck` | Pemeriksaan tipe |
| `npm run lint` | ESLint. Jumlah peringatan dibatasi (ratchet di `package.json`): boleh turun, tidak boleh naik |
| `npm test` | Tes unit |
| `npm run test:sql` | Tes aturan database (Postgres tertanam, tidak menyentuh Supabase Anda) |
| `npm run test:e2e` | Aplikasi dijalankan di browser sungguhan dengan Supabase tiruan (`tests/e2e/mock.ts`), termasuk pemeriksaan aksesibilitas otomatis (axe, WCAG A dan AA, nol pelanggaran). Pertama kali: `npx playwright install chromium` |

## Excel
Impor dan ekspor memakai ExcelJS (`lib/excel.ts`), menggantikan paket `xlsx` yang punya kerentanan tanpa perbaikan di npm. File unggahan dibatasi 10 MB. `package.json` memuat `overrides` untuk `uuid` dan `postcss` agar `npm audit` bersih; jangan dihapus tanpa memeriksa ulang.

## Logo dan animasi loading
Logo dilacak dari berkas resmi `TaskPro_Logo.png` menjadi vektor (`lib/logo.ts`, jangan diedit tangan) dan dipakai lewat komponen `Logo` (`components/Logo.tsx`). Detail berkas, warna, dan cara mengganti logo: `docs/LOGO.md`.

## Migrasi 24 (jalankan `24_migration.sql` sekali, setelah 19)
**Outlet ganda antar rayon**: satu outlet bisa masuk ke beberapa rayon di Schedule (tombol *Outlet dari rayon lain*) dan di HP frontliner, dengan tanda Ganda dan warna per rayon. Satu outlet tetap satu baris sehingga riwayat penjualannya utuh. Lihat `docs/SCHEDULE.md`.

## Project: produk dan biaya per project (jalankan `26_migration.sql` lalu `27_migration.sql`, masing-masing sekali)
- **Katalog produk** (menu Produk) hanya bisa dibuat/diubah/dihapus oleh **MDM dan RMDM**, supaya nama produk sama di semua cabang. MDS hanya melihat katalog.
- **Menu Project** menampilkan daftar nama project. Klik nama (atau **Buat project**) untuk membuka popup berisi nama project, SDM (daftar tersedia dengan pencarian dan daftar anggota), **biaya project** (periode, hari kerja, gaji, uang bensin, uang makan, sewa motor, insentif; diisi sekali untuk seluruh project dan dikalikan jumlah SDM dan hari kerja), produk project (pilih dari katalog), dan produk fokus. Project baru selalu meminta konfirmasi sebelum dibuat.
- Tiap project punya **daftar produk sendiri**, jadi tiap cabang bisa membawa produk berbeda. Frontliner hanya melihat dan menjual produk project-nya.
- **Satu SDM satu project** dan hanya dari cabang yang sama; SDM yang sudah di project lain tidak muncul di daftar tambah.
- **Biaya hanya terlihat oleh MDS, RMDM, dan MDM** (dijaga di database). Frontliner, TL, dan Kormot tidak bisa melihatnya. **Cost ratio** = biaya per SDM / omzet bulan periode, tampil di popup project.
- Penjelasan lengkap: `docs/PROJECT.md`.

## Migrasi 46 (jalankan `46_migration.sql` sekali, setelah 45): sistem Rayon atau Sisir
MDM memilih per cabang di **Pengaturan > Aturan & Sistem** (bawaan: Rayon). Mode Sisir: frontliner tidak memilih rayon, semua outlet miliknya tampil terdekat dulu dengan saringan kecamatan, outlet baru tanpa rayon, kunci jadwal tidak berlaku, dan Schedule menampilkan kalender tagging serta kunjungan per tanggal. Tagging hanya tercatat untuk outlet yang dibuat setelah migrasi ini. Saat kembali ke Rayon, outlet tanpa rayon perlu diberi rayon agar tampil.

## Migrasi 47 (jalankan `47_migration.sql` sekali, setelah 46): daftar harian Sisir
Daftar HP berisi outlet baru hari ini (paling atas), outlet lama yang dipanggil lewat tombol +, dan yang sudah dikunjungi hari ini. Keesokan harinya daftar kosong lagi. Data outlet tidak berubah.

## Migrasi 48 (setelah 47): pilihan "Rayon hari ini" saat Sisir
Jalankan `48_migration.sql`. Di HP ada pilihan Rayon hari ini dan Sisir; outlet rayon hari ini tidak diulang di daftar Sisir maupun Outlet lama.

## Migrasi 49 (setelah 48): kalender Schedule
Jalankan `49_migration.sql`. Schedule menampilkan kalender bulanan; klik tanggal untuk melihat outlet atau mengubah rayon dan kecamatan khusus tanggal itu.

## Migrasi 50 (setelah 49): penanda outlet Sisir
Jalankan `50_migration.sql`. Outlet yang dibuat frontliner saat Sisir bertanda titik hijau di halaman Outlet, bisa disaring (Hasil Sisir), dan ada di kolom Penanda serta Tanggal Sisir pada unduhan Excel.

## Migrasi 51 (setelah 50): titik koordinat cabang
Jalankan `51_migration.sql`. Isi titik di halaman Cabang (Edit cabang), lalu di halaman Outlet pilih cabang dan tekan **Dekat cabang**.


## Migrasi 52 (setelah 51): Rayon, Rayon + Sisir, Sisir
Jalankan `52_migration.sql`, lalu deploy. Cabang "Sisir" lama otomatis menjadi Rayon + Sisir. Sisir saja: HP hanya menampilkan outlet Sisir (tanpa rayon) milik Kode MD tersebut.
