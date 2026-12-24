-- Migrasi 36: catat penerima notifikasi Telegram yang sudah berhasil. Hanya menambah kolom, aman dijalankan ulang.
alter table if exists notif_antrean add column if not exists terkirim_ke bigint[] not null default '{}';
