# Lokasi GPS dan jarak ke outlet

## Cara kerja sekarang
- Posisi dibaca **satu kali** saat layar `/m` dibuka (`useGps` di `components/hp/hooks.ts`), lalu hanya diperbarui lewat **Perbarui lokasi** (menu), tarik-untuk-muat-ulang, atau saat check-in.
- Jarak di daftar outlet dihitung dari posisi terakhir itu (`meters` di `lib/hp.ts`, rumus haversine), jadi **bukan realtime**: berjalan 500 m tidak mengubah angkanya sampai lokasi diperbarui.
- Saat check-in (dan check-out, simpan penjualan) aplikasi meminta posisi **segar** (`fresh()`: `maximumAge: 0`, akurasi tinggi, batas 15 detik). Server menilai jarak dari titik segar itu, bukan dari angka di daftar.
- Tanda "dekat" (toast Batalkan) memakai posisi segar tersebut (diperbaiki; sebelumnya memakai posisi lama saat halaman dibuka).

## Hasil uji (`tests/e2e/gps.spec.ts`, Chromium dengan GPS tiruan)
- Browser melaporkan posisi baru seketika (< 1,5 detik), jadi keterlambatan tidak datang dari browser.
- 12 detik setelah berpindah 500 m tanpa menyentuh apa pun: jarak tetap 0 m.
- Setelah **Perbarui lokasi**: jarak benar (≈ 499 m) dalam ± 0,6 detik.

## Yang tidak bisa ditiru uji ini
Keterlambatan perangkat keras: GPS dingin, di dalam gedung, atau akurasi rendah bisa memakan beberapa detik sampai timeout 15 detik di HP sungguhan. Uji di lapangan dengan HP frontliner.

## Jika ingin realtime
Gunakan `navigator.geolocation.watchPosition` (dihentikan saat aplikasi tidak terlihat, dibatasi ± 1 pembaruan per 3–5 detik). Konsekuensi: baterai lebih boros, dan urutan daftar outlet (diurut menurut jarak) akan bergeser sendiri saat berjalan.

## Alamat otomatis: kecamatan dari tabel wilayah

OpenStreetMap sering tidak punya data kecamatan di Indonesia. Karena itu `/api/geocode` melengkapi Kecamatan dari daftar kode wilayah Kemendagri (`lib/wilayah-data.json`, dicari lewat `lib/wilayah-cari.ts`) memakai nama kelurahan, kota, dan provinsi. Hanya dipakai bila Nominatim tidak memberi kecamatan, dan hanya bila hasilnya pasti satu (nama kelurahan ganda di kota yang sama dibiarkan kosong). Tidak perlu migrasi database.

- Cache `geocode_cache` kini menyimpan jawaban mentah Nominatim. Baris lama otomatis diambil ulang saat titiknya dipakai lagi.
- Memperbarui data wilayah: unduh `db/wilayah.sql` dari github.com/cahyadsn/wilayah, lalu `node scripts/bangun-wilayah.mjs path/ke/wilayah.sql`.
