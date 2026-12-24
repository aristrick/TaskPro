# Bot Telegram TaskPro

Akun TaskPro (MDM, RMDM, MDS, TL, Kormot) bisa dihubungkan ke bot Telegram untuk menerima notifikasi dan mengecek informasi lewat perintah.
Frontliner belum didukung.

## Yang didapat pengguna

**Perintah** (hanya di chat pribadi dengan bot; di grup bot menolak demi keamanan data):

| Perintah | Fungsi |
|---|---|
| `/daftar <ID>` | Mulai menghubungkan akun, contoh `/daftar 0300-TMTB01`. Bot memberi kode 6 angka. |
| `/rekap` | Rekap hari ini per cabang: kunjungan, effective call, jumlah frontliner, omzet. `/rekap kemarin`, `/rekap 14-12-2026`. |
| `/belum` | Frontliner yang belum check-in hari ini. |
| `/akun` | Akun yang terhubung dan jumlah cabang dalam wewenangnya. |
| `/notif` | Lihat atau ubah notifikasi: `/notif backtrack off`, `/notif audit on` (audit khusus MDM). |
| `/putus` | Putuskan akun dari Telegram ini. |
| `/bantuan` | Daftar perintah. |

**Notifikasi** (masuk otomatis ke chat pribadi):

- *Temuan Back Tracking*: konfirmasi yang menemukan toko tidak ada, penjualan tidak sesuai, atau butir TS. Penerima: MDM, MDS dan RMDM cabang itu, serta TL/Kormot di cabang itu. Pengisi konfirmasi tidak diberi tahu tentang isiannya sendiri.
- *Perubahan data penting* (khusus MDM): penjualan diedit/dihapus, kunjungan dihapus, outlet dihapus massal, akun dibuat/dihapus, logout paksa, cabang MDS diubah. Pelaku tidak diberi tahu tentang tindakannya sendiri.

Data yang tampil di bot mengikuti wewenang akun, sama seperti di aplikasi: MDM semua cabang, RMDM cabang yang dicover, MDS cabangnya, TL/Kormot cabangnya.

## Cara menghubungkan akun

Ada dua jalur; keduanya sama amannya.

1. **Dari TaskPro:** Aturan & Sistem > Telegram > *Hubungkan Telegram* > *Buka Telegram, lalu tekan Start*.
2. **Dari bot:** ketik `/daftar ID_TASKPRO`, lalu masukkan kode 6 angka dari bot di Aturan & Sistem > Telegram.

Mengapa tidak cukup dengan ID saja? ID akun bukan rahasia. Kalau bot hanya meminta ID, siapa pun yang tahu ID Anda bisa menerima data Anda. Karena itu pendaftaran selalu diselesaikan dari akun yang sedang login di TaskPro. Kode berlaku 10 menit dan sekali pakai.
Satu akun hanya bisa punya satu chat Telegram, dan satu chat hanya untuk satu akun (menghubungkan ulang memindahkan tautan).

## Pemasangan (sekali saja)

1. **Buat bot:** di Telegram buka `@BotFather` > `/newbot`. Simpan token dan nama pengguna bot (tanpa `@`).
2. **Database:** Supabase > SQL Editor, jalankan `37_migration.sql` (setelah 36).
3. **Environment Variables di Vercel** (lihat `.env.example`):
   - `TELEGRAM_BOT_TOKEN`: token dari BotFather.
   - `TELEGRAM_WEBHOOK_SECRET`: teks acak panjang buatan Anda (huruf dan angka saja).
   - `TELEGRAM_CRON_SECRET`: teks acak panjang lain.
   - `NEXT_PUBLIC_TELEGRAM_BOT`: nama pengguna bot, contoh `TaskProBot`.
   Deploy ulang setelah mengisi.
4. **Pasang webhook dan daftar perintah:** buka sekali di browser
   `https://SITUS-ANDA/api/telegram/pasang?kunci=<TELEGRAM_CRON_SECRET>`
   Hasilnya JSON dengan `"ok": true` untuk `webhook` dan `perintah`.
5. **Pengiriman notifikasi terjadwal.** Setelah Back Tracking disimpan, aplikasi langsung memicu pengiriman. Notifikasi lain (perubahan data penting) dikirim oleh penjadwal. Pilih salah satu:
   - GitHub Actions (sudah disiapkan di `.github/workflows/notif.yml`): isi Secrets `SITUS_URL` dan `TELEGRAM_CRON_SECRET`. Jalan tiap 5 menit, kadang terlambat.
   - Lebih rapat (tiap 1 menit): layanan cron gratis seperti cron-job.org. Buat tugas `POST https://SITUS-ANDA/api/telegram/kirim` dengan header `x-cron-secret: <TELEGRAM_CRON_SECRET>`.

## Keamanan

- Webhook hanya menerima permintaan dengan header rahasia dari Telegram (`TELEGRAM_WEBHOOK_SECRET`).
- Tabel kode dan antrean tidak bisa dibaca atau diubah dari aplikasi; hanya server (service role) dan fungsi database yang menyentuhnya.
- Pesan Telegram tersimpan di server Telegram. Notifikasi sengaja tidak memuat koordinat GPS maupun rincian penjualan; `/rekap` hanya menampilkan angka ringkasan untuk akun yang berwenang.
- Pengguna yang memblokir bot otomatis dilepas dari daftar penerima.
- Gagal mengirim notifikasi tidak pernah menggagalkan aksi di aplikasi: antrean ditulis oleh pemicu database yang menelan kesalahannya sendiri.

## Menguji

- `npm test` (pengurai perintah, tanggal, dan format pesan) dan `npm run test:sql` (pendaftaran aman, penerima menurut wewenang, pemicu antrean, rekap).
- Manual: hubungkan akun, tekan Start, ketik `/rekap`. Lalu isi Back Tracking dengan satu jawaban "Tidak" pada "Apakah toko ada?" dari akun lain; notifikasi masuk dalam beberapa detik.

## Pemecahan masalah

| Gejala | Penyebab umum |
|---|---|
| Bot diam | Webhook belum dipasang (langkah 4), atau `TELEGRAM_WEBHOOK_SECRET` di Vercel berbeda dari yang dipakai saat memasang. Pasang ulang setelah mengubahnya. |
| Kartu Telegram meminta migrasi | `30_migration.sql` belum dijalankan. |
| Notifikasi audit telat | Penjadwal (langkah 5) belum berjalan atau jarak waktunya lebar. |
| Tombol "Hubungkan Telegram" nonaktif | `NEXT_PUBLIC_TELEGRAM_BOT` belum diisi; pakai jalur kode. |

## Grup (migrasi 39)

Masukkan bot ke grup, lalu RMDM atau MDM (akunnya sudah terhubung) mengetik `/daftargrup 0300`, `/daftargrup region` (RMDM), atau `/daftargrup region ID_RMDM` (MDM). Semua anggota bisa memakai `/rekap` dan `/belum checkin`; pengingat belum input terkirim otomatis. Excel hanya di chat pribadi.
