# Cetak struk dengan printer portable

Setelah check-out yang ada penjualannya, muncul pratinjau struk dengan dua pilihan: **Cetak** atau **Tidak cetak** (dilewati).
Struk terakhir juga bisa dicetak ulang dari **Profile > Cetak ulang struk terakhir**. Pengaturan ada di **Profile > Printer dan struk**
dan tersimpan di perangkat itu saja.

## Pilih cara mencetak (tidak ada satu cara yang cocok untuk semua perangkat)
| Perangkat | Cara yang disarankan | Catatan |
|---|---|---|
| **Android** + printer Bluetooth klasik (kebanyakan printer portable murah) | **RawBT** | Pasang aplikasi RawBT dari Play Store, pasangkan printer di RawBT. Versi gratis menambahkan satu baris keterangan pada hasil cetak. |
| **Android** + printer Bluetooth LE | **Bluetooth langsung** | Browser Chrome/Edge/Samsung Internet. Tekan *Pasangkan printer* dan pilih dari daftar. |
| **iPhone / iPad** | **Dialog cetak sistem** | Safari di iPhone tidak mendukung Bluetooth langsung. Perlu printer AirPrint. Alternatif: browser Bluefy untuk printer Bluetooth LE. |
| **Laptop** | Bluetooth langsung atau dialog cetak sistem | Printer yang terpasang di sistem bisa dipakai lewat dialog cetak. |

Bagaimana mengetahui printer Anda Bluetooth klasik atau LE? Jika *Bluetooth langsung* gagal dengan pesan "tidak punya jalur tulis", printer itu
kemungkinan Bluetooth klasik: gunakan RawBT. Selalu pakai **Tes cetak** setelah memilih cara.

## Urutan struk di kertas
Struk mengikuti format **Faktur Penjualan PT. Fastrata Buana**, dari atas ke bawah: `** ASLI **` dan `Cetakan ke N` (naik setiap cetak ulang), kop perusahaan,
PUSAT/CABANG, judul faktur, info faktur (No.Faktur, Tanggal, Wiraniaga, Pelanggan, Alamat, Kredit/TEMPO), tabel produk (Qty, Harga, Potongan, Jumlah),
ringkasan total (Total(Inc PPN) dicetak tinggi dua kali), kode QR berisi nomor faktur, saran & keluhan, lalu kolom tanda terima dan kode form.
Baris CABANG memakai alamat cabang frontliner (kolom `alamat` tabel `cabang`); teks kop dan kontak lain ada di `KOP` pada `lib/escpos.ts`. Kode QR memakai perintah bawaan printer; di pratinjau dan dialog cetak sistem tampil sebagai penanda `[ QR ... ]`.
Sebagian printer portable mengeluarkan kertas dengan baris pertama di bagian bawah, sehingga hasilnya terbaca terbalik. Karena itu ada saklar
**Profile > Printer dan struk > Balik urutan cetak** (aktif secara bawaan untuk Bluetooth langsung dan RawBT). Jika hasil cetak di printer Anda sudah benar
tanpa pembalikan, matikan saklar itu. Dialog cetak sistem tidak terpengaruh. Pratinjau di layar selalu berurutan normal.

## Kertas
Pilih 58 mm (32 kolom) atau 80 mm (48 kolom). Teks dicetak sebagai ASCII (aksen dihapus) karena printer thermal murah tidak mendukung huruf lain.

## Catatan
- Struk hanya dibuat di perangkat; tidak ada data struk yang disimpan di server.
- Pelanggan menerima struk berisi nama outlet, waktu, daftar produk, jumlah, harga, dan total. Nomor faktur berurutan per cabang dan tidak pernah kembar, formatnya seperti faktur Fastrata: `101178799_0007602.1001` = `<9 digit awalan cabang>_<7 digit urutan>.<4 digit seri>` (butuh `25_migration.sql`). Nomor dibuat database saat check-in, jadi sudah ada di HP sebelum check-out. Awalan bawaan `10` + kode cabang + `000` (cabang 5200 -> `105200000`); awalan dan seri bisa diubah per cabang di kolom `cabang.faktur_prefix` dan `cabang.faktur_seri`. Kunjungan yang dibatalkan atau dihapus meninggalkan satu nomor kosong. Tanpa migrasi 25, nomor memakai 8 karakter pertama ID kunjungan seperti sebelumnya.
- Jika dialog cetak muncul tetapi tidak mencetak, buka *Pengaturan printer* dan coba cara lain.

## Mematikan semua fitur cetak (khusus MDM)
MDM bisa mematikan cetak untuk semua frontliner di **Aturan & Sistem > Cetak struk penjualan frontliner** (butuh `23_migration.sql`). Saat mati, struk tidak ditawarkan setelah check-out dan menu printer di Profile disembunyikan; penjualan tetap tersimpan. HP membaca saklar ini saat aplikasi dibuka atau kembali ke layar depan, dan menyimpan nilai terakhir untuk saat sinyal lemah.

## Simpan PDF dari PC / laptop
Pada **Dialog cetak sistem**, semua baris struk diletakkan dalam satu kotak selebar 32 (58 mm) atau 48 (80 mm) karakter, sehingga teks kiri, tengah, dan kanan
sejajar di kertas thermal maupun di halaman A4 saat memilih *Simpan sebagai PDF* (kotak berada di tengah halaman). Ukuran huruf dihitung dari lebar kertas
supaya semua kolom muat. Kode QR digambar sebagai gambar SVG.
