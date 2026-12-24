# Schedule Taskforce

Menu **Schedule** (MDS, RMDM, MDM). Jadwal rayon per frontliner untuk siklus 4 minggu x 6 hari (Senin sampai Sabtu) = 24 hari, sesuai 24 rayon. **Satu hari diisi satu rayon**, dan outlet yang dikunjungi hari itu adalah outlet rayon tersebut milik KODE MD si frontliner. Daftar outlet dibaca langsung dari data outlet (tidak disalin), jadi outlet baru atau yang berpindah rayon otomatis ikut.

Butuh **`19_migration.sql`**. Tanpa itu halaman menampilkan pesan "Fitur Schedule belum aktif di database" dan HP frontliner berjalan seperti biasa (tidak terkunci).

## Halaman admin

1. Pilih frontliner dari dropdown; di dalamnya ada kotak cari (nama atau User ID). Kartu info menampilkan ID/nama, project aktif, dan check-in terakhir.
2. Empat bagian "Minggu ke 1" sampai "Minggu ke 4", masing-masing enam kartu hari. Kartu hari yang sama dengan hari ini (di zona waktu cabang) diberi tanda **Hari ini**.
3. Tombol **+** pada hari kosong membuka dialog pilih rayon: tombol cepat R01 sampai R24, ringkasan jumlah outlet rayon itu, dan peringatan jika rayon yang sama sudah dijadwalkan di hari lain (tidak dilarang). Tombol pensil mengganti rayon, tombol **Hapus** mengosongkan hari. Semua perubahan memberi tombol **Urungkan**.
4. Kartu yang sudah berisi menampilkan rayon, jumlah outlet aktif, dan daftar outlet dengan **Outlet ID di sebelah nama** (bisa dicari dan digulir).

## Outlet ganda (butuh `24_migration.sql`)

Satu outlet (Outlet ID sama) bisa dikunjungi di lebih dari satu rayon, misalnya untuk dikunjungi lagi karena ada pesanan. Outlet tetap **satu outlet**: Outlet ID, riwayat kunjungan, dan penjualannya tidak terpecah. Rayon aslinya (kolom Rayon di halaman Outlet) menjadi rayon utama, dan rayon lain dicatat sebagai rayon tambahan.

**Admin (halaman Schedule):**
1. Buka sebuah hari yang sudah punya rayon, tekan **Outlet dari rayon lain**.
2. Pilih rayon tujuan (jika hari itu punya beberapa rayon), saring dengan *Ambil dari* atau kolom cari, centang outlet, lalu **Tambahkan**. Ada tombol **Urungkan**.
3. Di tabel outlet, outlet ganda diberi tanda **Ganda**, garis oranye, dan chip warna untuk **semua** rayonnya. Chip yang terisi penuh adalah rayon hari itu. Tombol **Saring: Ganda** menampilkan outlet ganda saja, dan ubin hari menunjukkan jumlah gandanya.
4. **Lepas** muncul hanya untuk rayon tambahan. Rayon utama diubah lewat halaman Outlet.

**HP frontliner:** tombol **Outlet dari rayon lain** di atas daftar membuka pencarian outlet milik frontliner itu (nama atau Outlet ID). Outlet yang ditambahkan masuk ke rayon yang sedang dibuka dan diberi tanda **Ganda** dengan chip warna tiap rayonnya (juga tampil di dialog check-in). Tab *Sudah ditambahkan* menampilkan yang ditambah frontliner dan bisa dilepas olehnya; yang ditambah admin hanya bisa dilepas admin. Jika jadwal **dikunci**, outlet hanya bisa dimasukkan ke rayon jadwal hari ini, dan check-in di outlet ganda diterima selama salah satu rayonnya adalah rayon jadwal hari ini.

Satu outlet ganda yang rayonnya sama-sama jatuh pada satu hari hanya dihitung dan ditampilkan sekali. Warna selalu didampingi kode teks (R03), jadi bukan satu-satunya penanda.

## Kunci schedule (khusus MDM dan RMDM)

Saklar **Kunci schedule** pada kartu info. Jika aktif, di HP frontliner itu:
- pilihan rayon diganti penanda terkunci (mis. "R05"), dan daftar outlet hanya rayon jadwal hari ini;
- jika hari ini belum ada rayon (atau hari Minggu), muncul pesan "Tidak ada jadwal rayon hari ini" dan daftar outlet kosong;
- perubahan kunci atau jadwal berlaku saat aplikasi kembali ke layar atau paling lama 5 menit, tanpa muat ulang.

MDS bisa mengatur jadwal tetapi tidak bisa mengunci. RMDM hanya untuk frontliner di cabang yang dicovernya. Hak ini dijaga di database. Dialog kunci menyebut jadwal hari ini dan memperingatkan jika hari ini belum ada rayon.

## Aturan "Minggu ke berapa"

Satu-satunya tempat aturan ini ditulis: `slotDariTanggal` di `lib/schedule.ts` (dengan tes di `tests/unit/schedule.test.ts`).

- Minggu dihitung **Senin sampai Sabtu**, mulai dari **Senin pertama setiap bulan**. Minggu 1 = minggu yang berisi Senin pertama.
- Tanggal **sebelum** Senin pertama dianggap lanjutan **Minggu 4** (minggu terakhir bulan sebelumnya).
- Senin ke-5 dan seterusnya dalam bulan tetap **Minggu 4**.
- **Hari Minggu** tidak punya jadwal.

Contoh Oktober 2026 (Senin pertama = 5): 1–3 Okt = Minggu 4; 5–10 Okt = Minggu 1; 12–17 = Minggu 2; 19–24 = Minggu 3; 26–31 = Minggu 4. **Periksa dengan cara tim menghitung minggu sebelum mengunci frontliner sungguhan.** Kartu "Hari ini" di halaman admin menunjukkan slot yang dipakai HP hari ini, jadi mudah dicocokkan.

## Batasan yang perlu diketahui

- Kunci bekerja di **tampilan HP**: rayon tidak bisa dipilih dan outlet yang tampil hanya rayon jadwal. Database belum menolak check-in di outlet rayon lain (frontliner yang sengaja mengakali aplikasi masih bisa). Jika dibutuhkan, penolakan di sisi database bisa ditambahkan.
- Jika jadwal gagal dimuat di HP (mis. tanpa sinyal atau migrasi belum dijalankan), frontliner dianggap tidak terkunci supaya pekerjaan lapangan tidak terhenti.
- Satu hari hanya satu rayon (dijaga database). Satu frontliner satu jadwal 24 hari.

## Data

| Tabel | Isi |
|---|---|
| `schedule_rayon` | satu baris = satu hari (frontliner, minggu 1–4, hari 1–6, rayon 1–24), unik per frontliner dan hari |
| `schedule_status` | status kunci per frontliner |
| `outlet_rayon_tambahan` | rayon tambahan sebuah outlet (outlet ganda, migrasi 24): satu baris = satu outlet di satu rayon tambahan |

Perubahan jadwal tercatat otomatis di `audit_log` (INSERT/UPDATE/DELETE pada `schedule_rayon`), dan perubahan kunci tercatat sebagai `SCHEDULE_KUNCI` atau `SCHEDULE_BUKA`. Kedua tabel baru, tidak menyentuh tabel lama.

## Pengujian

`tests/sql/97_v19_test.sql` (hak akses, batas nilai, satu hari satu rayon, lingkup RMDM/MDS, audit), `tests/unit/schedule.test.ts` (aturan minggu), `tests/e2e/schedule.spec.ts` (halaman admin dan layar HP), `tests/sql/99_v24_test.sql` (outlet ganda: wewenang, kunci jadwal, check-in, audit), `tests/unit/ganda-ui.test.ts`, serta pemeriksaan aksesibilitas di `tests/e2e/aksesibilitas.spec.ts`.
