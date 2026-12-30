'use client'
import { useState, type ReactNode } from 'react'
import Icon from './Icon'

// Panduan dan ketentuan penggunaan TaskPro, ditulis seperti dokumen syarat dan ketentuan: bab bernomor, tiap bab berisi pasal bernomor.
// Semua penjelasan cara kerja dipusatkan di sini supaya halaman kerja tetap bersih.
type Bab = { judul: string; pasal: ReactNode[] }

const BAB: Bab[] = [
  { judul: 'Peran dan hak akses', pasal: [
    <>Akses menu dan data mengikuti peran akun: MDM, RMDM, MDS, TL, Kormot, dan Frontliner. Data yang tampil dibatasi sesuai wewenang peran dan cabang akun tersebut.</>,
    <>Pengaturan sistem pada halaman ini hanya dapat diubah oleh MDM. Peran lain hanya melihat statusnya.</>,
    <>Katalog produk (nama, SKU, brand, kategori, harga) hanya dapat dibuat dan diubah oleh MDM dan RMDM. MDS memilih produk dari katalog tersebut untuk project cabangnya.</>,
  ] },
  { judul: 'Project', pasal: [
    <>Nama project dipakai pada kolom <b>Project</b> di Excel Kunjungan, Selling, dan Stok Pembawaan.</>,
    <>Satu frontliner hanya dapat berada di <b>satu project</b>, dan hanya frontliner dari cabang yang sama yang dapat dimasukkan. Untuk memindahkan, keluarkan terlebih dahulu dari project asalnya.</>,
    <>Setiap project memiliki daftar produk sendiri yang dipilih dari katalog. Frontliner hanya dapat menjual produk yang terdaftar pada project-nya. Urutan produk pada daftar adalah urutan yang dilihat frontliner di HP.</>,
    <>Produk dapat ditandai sebagai <b>produk fokus</b>. Produk fokus harus termasuk produk project.</>,
    <>Biaya diisi per project untuk satu periode (bulan): gaji dan sewa motor dikalikan jumlah frontliner; uang bensin dan uang makan dikalikan jumlah frontliner dan hari kerja; insentif adalah total untuk seluruh project.</>,
    <>Hari kerja dihitung otomatis dari kalender (Senin–Sabtu atau Senin–Jumat). Libur nasional tidak dikurangi otomatis, sehingga hari kerja dapat diisi manual.</>,
    <><b>Cost ratio</b> dihitung dari biaya per frontliner dibanding omzet frontliner tersebut pada periode yang tersimpan. Rincian biaya dan cost ratio hanya terlihat oleh MDS, RMDM, dan MDM.</>,
    <>Project dan produk fokus dicatat pada saat transaksi. Riwayat lama tidak berubah ketika frontliner berpindah project atau fokus diganti.</>,
    <>Project yang sudah tercatat pada data kunjungan tidak dapat dihapus. Ubah namanya agar riwayat tetap utuh.</>,
  ] },
  { judul: 'Schedule', pasal: [
    <>Jadwal disusun per frontliner untuk 4 minggu, Senin sampai Sabtu (24 rayon, R01–R24). Setiap hari dapat berisi satu atau beberapa rayon, dan daftar outlet hari itu mengikuti rayon yang dipilih.</>,
    <>Siklus berputar dari Minggu ke 1 sampai Minggu ke 4 lalu kembali ke Minggu ke 1. Awal siklus (Senin Minggu ke 1) diatur per cabang oleh MDM dan RMDM.</>,
    <>Untuk mengatur rayon, klik kartu hari atau tombol <b>Atur rayon</b>, pilih satu atau beberapa rayon, lalu simpan. Rayon yang sama boleh dijadwalkan lagi di hari lain.</>,
    <><b>Isi urut R01–R24</b> hanya mengisi hari yang masih kosong; hari yang sudah terisi tidak diubah.</>,
    <><b>Outlet ganda</b>: outlet yang sama (Outlet ID sama) dapat dimasukkan ke rayon lain untuk dikunjungi kembali, misalnya karena ada pesanan. Outlet tetap satu sehingga riwayat penjualannya tidak terpecah, dan ditandai dengan lingkaran nomor rayon asal serta rayon tambahannya.</>,
    <>Kolom <b>Jarak</b> menampilkan jarak antara lokasi perangkat yang sedang dipakai dan lokasi outlet. Fitur ini memerlukan izin lokasi pada peramban, dan outlet tanpa koordinat tidak memiliki jarak.</>,
    <><b>Kunci jadwal</b> hanya dapat diubah oleh MDM dan RMDM. Bila aktif, frontliner tidak dapat memilih rayon sendiri; layar HP mengikuti jadwal hari itu dan check-in di luar rayon terjadwal ditolak. Hari tanpa jadwal berarti tidak ada kunjungan. Bila nonaktif, jadwal hanya berfungsi sebagai petunjuk.</>,
  ] },
  { judul: 'Outlet', pasal: [
    <>Outlet dikelola per cabang dan KODE MD: dicari, diubah, dipindahkan, diunduh ke Excel, atau diimpor dari DMP.</>,
    <>Outlet tanpa koordinat ditandai <b>Belum ada lokasi</b> dan dapat disaring dengan <b>Tanpa koordinat</b>. Latitude dan longitude harus diisi keduanya atau dikosongkan keduanya.</>,
    <>Kolom <b>Jarak</b> aktif setelah tombol <b>Hitung jarak</b> ditekan. Jarak yang sangat dekat dengan lokasi kantor patut dicek, karena dapat berarti outlet dibuat di kantor dan bukan di lapangan.</>,
    <><b>Cloning</b> memungkinkan lebih dari satu frontliner mengcover outlet yang sama dengan kode outlet tetap satu. Bila frontliner membawa produk yang sama, sistem menampilkan peringatan dan pengguna memilih untuk melanjutkan atau membatalkan.</>,
    <>Outlet yang sudah memiliki riwayat kunjungan tidak dapat dihapus agar laporan tetap utuh; sistem menawarkan untuk menonaktifkannya.</>,
    <>Fitur <b>Hapus paksa outlet</b> hanya tersedia untuk MDM. Sebelum menghapus, unduh datanya lebih dulu lewat <b>Download Excel</b>. Outlet yang dihapus disimpan di arsip selama 90 hari dan tindakan ini tercatat di Jejak Audit.</>,
    <>Memindahkan outlet hanya dapat dilakukan ke akun frontliner di cabang yang sama. Sebelum menghapus akun frontliner, pindahkan dulu semua outletnya.</>,
    <>Outlet ID dan kode outlet dibuat otomatis saat outlet baru disimpan.</>,
  ] },
  { judul: 'Import DMP', pasal: [
    <>Unggah file DMP berformat <b>.xlsx</b> ke cabang tujuan. Format file diperiksa lebih dulu; outlet baru, duplikat, dan baris yang ditolak ditampilkan sebelum data disimpan.</>,
    <>Format contoh berisi sheet <b>DMP</b> (kosong, untuk diisi), <b>CONTOH</b> (pola pengisian), dan <b>PETUNJUK</b> (aturan tiap kolom). Format contoh memakai kode cabang yang dipilih, sehingga cabang harus dipilih lebih dulu.</>,
    <>KODE MD pada file harus diawali kode cabang tujuan, misalnya <b>0300-</b> untuk cabang 0300.</>,
  ] },
  { judul: 'Akun dan Frontliner', pasal: [
    <>Akun frontliner, TL, dan Kormot dikelola per cabang. User ID dipakai untuk login dan tidak dapat diubah setelah akun dibuat. Password sementara minimal 6 karakter.</>,
    <><b>Check-out min.</b> adalah jarak waktu minimal dari check-in sampai frontliner boleh check-out. Nilai 0 berarti tanpa batas.</>,
    <><b>GPS wajib</b> berlaku per frontliner. Hanya MDM yang dapat mengecualikan frontliner dari GPS wajib dan batas radius 50 meter.</>,
    <><b>Logout paksa</b> mengeluarkan akun dari perangkatnya dalam hitungan detik.</>,
    <>Seorang MDS hanya dapat memegang 1 cabang; memindahkannya ke cabang lain melepas cabang lamanya. Cabang yang dicover RMDM diatur setelah akun dibuat, boleh lebih dari satu, dan hanya dapat diatur oleh MDM.</>,
    <>Zona waktu cabang (WIB, WITA, atau WIT) diatur pada menu Cabang dan menjadi acuan tanggal serta jam di seluruh laporan cabang tersebut.</>,
  ] },
  { judul: 'Produk dan harga', pasal: [
    <>Nama produk hanya dapat dibuat oleh MDM atau RMDM agar sama di semua cabang. Produk yang belum ada dapat diminta ke MDM/RMDM, lalu dipilih pada menu Project.</>,
    <>Harga yang diubah hanya berlaku untuk penjualan berikutnya.</>,
    <>Produk yang sudah pernah terjual tidak dapat dihapus. Nonaktifkan produk agar riwayat tetap utuh.</>,
    <>Kategori produk hanya mengelompokkan tampilan katalog (misalnya Food, HC, Dishwash).</>,
  ] },
  { judul: 'Stok pembawaan', pasal: [
    <>Stok diisi frontliner lewat menu Profile di HP dan berlaku untuk hari itu saja.</>,
    <>Penjualan tidak dapat melebihi stok yang dibawa. Sisa negatif berarti ada penjualan melebihi stok, yang dapat terjadi bila aturan batas stok dimatikan.</>,
    <>Koreksi stok oleh MDS, RMDM, dan MDM wajib disertai alasan dan tercatat di Jejak Audit.</>,
  ] },
  { judul: 'Edit Penjualan', pasal: [
    <>Menu ini khusus MDM. Tanggal, produk, jumlah, dan harga pada kunjungan dapat dikoreksi, atau penjualan maupun seluruh kunjungannya dihapus.</>,
    <>Setiap perubahan wajib disertai alasan dan tercatat di Jejak Audit.</>,
    <>Mengubah tanggal memindahkan penjualan ke hari yang baru di Rekap dan Report.</>,
    <>Daftar hanya memuat kunjungan terbaru dalam jumlah terbatas. Persempit tanggal, pilih cabang, atau pilih frontliner; untuk data lengkap gunakan menu Report.</>,
  ] },
  { judul: 'Tracking Go', pasal: [
    <><b>Back Tracking</b>: pilih frontliner dan tanggal, lalu ketuk outlet untuk mengisi konfirmasi. Urutan outlet mengikuti kunjungan frontliner.</>,
    <>Konfirmasi Back Tracking hanya dapat disimpan saat pengisi berada di outlet (maksimal 50 meter). Lokasi dicek saat tombol Simpan ditekan.</>,
    <>Hasil konfirmasi tidak dapat diubah. Bila keliru, MDM atau RMDM menghapusnya di menu Riwayat, lalu konfirmasi diisi ulang.</>,
    <>Format Back Track (.xlsx) mengekspor outlet yang belum dikonfirmasi dengan kolom indikator kosong.</>,
    <><b>OTJ</b> diisi bertahap: Pra-Kunjungan, Selama Kunjungan (per toko), lalu Pasca-Kunjungan. Setiap tahap terkunci setelah dikonfirmasi selesai dan tidak dapat diedit lagi.</>,
    <>Draf OTJ yang belum selesai tersimpan di perangkat yang dipakai, sehingga isian tidak hilang bila halaman dimuat ulang. Setelah disimpan, hasil OTJ tidak dapat diedit.</>,
    <><b>Riwayat</b> menampilkan hasil Back Tracking dan OTJ yang pernah disimpan, sesuai cabang yang menjadi wewenang akun.</>,
  ] },
  { judul: 'Pantau', pasal: [
    <>Pantau memuat kunjungan mencurigakan, jejak audit perubahan data, dan error aplikasi. Hanya data terbaru dalam jumlah terbatas yang ditampilkan.</>,
  ] },
  { judul: 'Report', pasal: [
    <>Report menghasilkan file Excel: Kunjungan (Check-in), Selling (Penjualan), dan Stok Pembawaan. Kolom mengikuti contoh file CHECKIN dan SELLING.</>,
    <>Tanggal dipilih pada satu kolom, baik satu hari maupun rentang dari tanggal awal sampai tanggal akhir. Saat halaman dibuka, tanggal yang terpilih adalah hari ini. Rentang maksimal adalah 92 hari.</>,
    <>Tanggal dan jam mengikuti zona waktu cabang (WIB, WITA, atau WIT).</>,
    <>Cabang, project, dan frontliner yang dikosongkan berarti semua. Bila project dipilih, daftar frontliner dan datanya hanya yang masuk project itu. Pilihan cabang tersedia untuk MDM dan RMDM.</>,
    <>Bila satu frontliner dipilih, rekap Call, OC, EC per produk, qty, value, dan outlet yang bertransaksi tampil di bawah panel unduhan.</>,
  ] },
  { judul: 'Check-in, penjualan, dan stok', pasal: [
    <>Bila aturan radius aktif, check-in dan input penjualan hanya dapat dilakukan maksimal 50 meter dari outlet, pada jam berlaku yang ditentukan MDM (sepanjang hari atau rentang jam tertentu menurut zona waktu cabang).</>,
    <>Bila batas stok aktif, frontliner wajib mengisi stok pembawaan harian dan penjualan tidak dapat melebihi stok yang dibawa pada hari itu.</>,
    <>Bila fitur cetak aktif, frontliner dapat mencetak struk setelah check-out dan mengatur printer di menu Profile. Bila dinonaktifkan, seluruh fitur cetak di HP frontliner dimatikan, sedangkan penjualan dan check-out tetap berjalan.</>,
    <>Mematikan salah satu aturan di atas berlaku untuk semua frontliner, sehingga sistem meminta konfirmasi terlebih dahulu.</>,
  ] },
]

export default function KetentuanSistem() {
  const [buka, setBuka] = useState<number[]>([])
  const semua = buka.length === BAB.length
  const ubah = (i: number) => setBuka(b => (b.includes(i) ? b.filter(x => x !== i) : [...b, i]))
  return (
    <section className="tnc" aria-labelledby="tnc-judul">
      <div className="tnc-head">
        <div><h3 id="tnc-judul">Ketentuan &amp; Panduan Penggunaan</h3><p className="muted">Cara kerja setiap menu TaskPro.</p></div>
        <button type="button" className="ghost small" onClick={() => setBuka(semua ? [] : BAB.map((_, i) => i))}>{semua ? 'Tutup semua' : 'Buka semua'}</button>
      </div>
      <div className="tnc-list">
        {BAB.map((b, i) => {
          const on = buka.includes(i)
          return <article key={b.judul} className={`tnc-bab ${on ? 'on' : ''}`}>
            <h4><button type="button" aria-expanded={on} aria-controls={`tnc-${i}`} onClick={() => ubah(i)}>
              <span className="tnc-no">{i + 1}</span><span className="tnc-jd">{b.judul}</span><Icon name="chevron" size={18} /></button></h4>
            {on && <ol id={`tnc-${i}`} className="tnc-pasal">{b.pasal.map((p, j) => <li key={j}><span className="tnc-pn">{i + 1}.{j + 1}</span><span className="tnc-tx">{p}</span></li>)}</ol>}
          </article>
        })}
      </div>
    </section>)
}
