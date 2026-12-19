\set QUIET on
\pset format unaligned
\pset tuples_only on
-- Migrasi 30: bot Telegram: pendaftaran aman, penerima notifikasi per wewenang, antrean tidak menggagalkan aksi utama
reset role;
select 'G0 siap' where false;

-- ===== jalur bot: /daftar ID -> kode 6 angka =====
select p.user_id as tl_id from profiles p where p.id = '33333333-3333-3333-3333-333333333333' \gset
select telegram_bot_daftar(lower(:'tl_id'), 5551, 'budi') as kode \gset
select 'G1 kode dari bot 6 angka (ID tidak peka huruf besar/kecil): ' || (:'kode' ~ '^[0-9]{6}$');
\echo --- G2 ID frontliner ditolak (belum didukung):
select telegram_bot_daftar('0300-TMTB25', 5551, 'budi');
\echo --- G3 ID tidak ada ditolak:
select telegram_bot_daftar('9999-XXXX99', 5551, 'budi');

-- Kode dibuat untuk akun TL (id 3333...). Siapa pun yang hanya tahu ID tidak bisa menyelesaikan pendaftaran.
select telegram_bot_daftar(:'tl_id', 7001, 'tl_user') as kode_tl \gset
set role authenticated;
select set_config('request.jwt.claim.sub','22222222-2222-2222-2222-222222222222',false) \gset
\echo --- G4 akun lain (MDS) memasukkan kode milik TL harus ditolak:
select telegram_hubungkan(:'kode_tl');
select set_config('request.jwt.claim.sub','33333333-3333-3333-3333-333333333333',false) \gset
select 'G5 pemilik akun memasukkan kode sendiri berhasil: ' || telegram_hubungkan(:'kode_tl');
select 'G6 tertaut ke chat 7001: ' || count(*) from telegram_akun where profile_id = '33333333-3333-3333-3333-333333333333' and chat_id = 7001;
\echo --- G7 kode sekali pakai (kedua kali ditolak):
select telegram_hubungkan(:'kode_tl');
\echo --- G9 pengguna aplikasi tidak bisa membaca telegram_kode langsung:
select count(*) from telegram_kode;
\echo --- G10 pengguna aplikasi tidak bisa memanggil fungsi bot:
select telegram_bot_daftar(:'tl_id', 1, 'x');

-- ===== jalur aplikasi: tautan Start =====
select set_config('request.jwt.claim.sub','22222222-2222-2222-2222-222222222222',false) \gset
select telegram_kode_buat() as kode_app \gset
select 'G11 kode tautan aplikasi 16 karakter: ' || (length(:'kode_app') = 16);
reset role;
select 'G12 Start di bot dengan kode aplikasi menautkan akun MDS: ' || (telegram_bot_start(:'kode_app', 7002, 'mds_user') ->> 'role');
select 'G13 chat MDS tersimpan: ' || count(*) from telegram_akun where profile_id = '22222222-2222-2222-2222-222222222222' and chat_id = 7002;
\echo --- G14 kode tautan dipakai ulang ditolak:
select telegram_bot_start(:'kode_app', 7003, 'penyusup');
\echo --- G15 kode 6 angka buatan bot tidak bisa dipakai lewat /start (butuh login pemilik):
select telegram_bot_daftar(:'tl_id', 7004, 'x') as kode_bot \gset
select telegram_bot_start(:'kode_bot', 7004, 'x');

-- MDM juga tertaut; satu chat hanya untuk satu akun
select telegram_tautkan('11111111-1111-1111-1111-111111111111', 7000, 'mdm_user');
select telegram_tautkan('33333333-3333-3333-3333-333333333333', 7002, 'tl_user');
select 'G16 chat 7002 dipindah ke TL: MDS terlepas (0) dan TL memegang 7002 (1): ' || (select count(*) from telegram_akun where profile_id = '22222222-2222-2222-2222-222222222222') || '/' || (select count(*) from telegram_akun where profile_id = '33333333-3333-3333-3333-333333333333' and chat_id = 7002);
select telegram_tautkan('33333333-3333-3333-3333-333333333333', 7001, 'tl_user');
select telegram_tautkan('22222222-2222-2222-2222-222222222222', 7002, 'mds_user');
select 'G17 TL kembali di 7001, MDS di 7002: ' || (select count(*) from telegram_akun where profile_id = '33333333-3333-3333-3333-333333333333' and chat_id = 7001) || '/' || (select count(*) from telegram_akun where profile_id = '22222222-2222-2222-2222-222222222222' and chat_id = 7002);

-- ===== penerima notifikasi =====
select 'G18 backtrack cabang CCCC: penerima = ' || (select string_agg(chat_id::text, ',' order by chat_id) from notif_penerima('backtrack', 'cccccccc-cccc-cccc-cccc-cccccccccccc', null));
select 'G19 audit: hanya MDM = ' || (select string_agg(chat_id::text, ',' order by chat_id) from notif_penerima('audit', null, null));
select 'G20 pelaku dikecualikan (MDS tidak menerima kabar tindakannya sendiri): ' || (select coalesce(string_agg(chat_id::text, ',' order by chat_id), '-') from notif_penerima('backtrack', 'cccccccc-cccc-cccc-cccc-cccccccccccc', '22222222-2222-2222-2222-222222222222'));
update telegram_akun set notif = jsonb_set(notif, '{backtrack}', 'false') where profile_id = '22222222-2222-2222-2222-222222222222';
select 'G21 MDS mematikan notif backtrack: tidak lagi menerima: ' || (select string_agg(chat_id::text, ',' order by chat_id) from notif_penerima('backtrack', 'cccccccc-cccc-cccc-cccc-cccccccccccc', null));
update telegram_akun set notif = '{"backtrack": true, "audit": true}' where profile_id = '22222222-2222-2222-2222-222222222222';

-- ===== pemicu: temuan Back Tracking masuk antrean; konfirmasi bersih tidak =====
delete from notif_antrean;
insert into backtrack_konfirmasi (cabang_id, visit_date, toko_ada, penjualan_sesuai, jam_kunjungan, on_rayon, kunjungan_manual, pv_satu, outlet_nama, outlet_kode, frontliner_nama, oleh_nama, oleh_id)
 values ('cccccccc-cccc-cccc-cccc-cccccccccccc', current_date, true, true, '{"status":"Sesuai"}', '{"status":"Sesuai"}', '{"status":"N/A"}', '{"status":"Sesuai"}', 'Toko A', '0300-0000001', 'F1', 'Budi', '33333333-3333-3333-3333-333333333333');
select 'G22 konfirmasi tanpa temuan tidak membuat notifikasi: ' || count(*) from notif_antrean;
insert into backtrack_konfirmasi (cabang_id, visit_date, toko_ada, penjualan_sesuai, jam_kunjungan, on_rayon, kunjungan_manual, pv_satu, outlet_nama, outlet_kode, frontliner_nama, oleh_nama, oleh_id)
 values ('cccccccc-cccc-cccc-cccc-cccccccccccc', current_date, false, true, '{"status":"Sesuai"}', '{"status":"TS"}', '{"status":"N/A"}', '{"status":"Sesuai"}', 'Toko B', '0300-0000002', 'F1', 'Budi', '33333333-3333-3333-3333-333333333333');
select 'G23 temuan masuk antrean: ' || count(*) || ', memuat "toko tidak ada" dan "On Rayon": ' || bool_and(teks like '%toko tidak ada%' and teks like '%On Rayon%') from notif_antrean where jenis = 'backtrack';

-- ===== pemicu audit =====
insert into audit_log (actor, actor_user_id, action, tabel, row_id) values ('11111111-1111-1111-1111-111111111111', 'MDM01', 'LOGOUT_PAKSA', 'profiles', '0300-TMTB01');
insert into audit_log (actor, actor_user_id, action, tabel, row_id) values ('11111111-1111-1111-1111-111111111111', 'MDM01', 'UPDATE', 'outlets', '1');
select 'G24 aksi sensitif masuk antrean audit, UPDATE biasa tidak: ' || count(*) from notif_antrean where jenis = 'audit';

-- ===== klaim antrean =====
select 'G25 ambil antrean: ' || count(*) from notif_ambil(10);
select 'G26 klaim kedua langsung (belum 2 menit) tidak mengambil lagi: ' || count(*) from notif_ambil(10);

-- ===== rekap dan belum check-in sesuai wewenang =====
select 'G27 rekap MDS hanya cabang sendiri: ' || jsonb_array_length(telegram_rekap('22222222-2222-2222-2222-222222222222') -> 'cabang');
select 'G28 rekap MDS cabang ber-kode benar: ' || (telegram_rekap('22222222-2222-2222-2222-222222222222') -> 'cabang' -> 0 ->> 'kode');
select 'G29 rekap MDM mencakup lebih banyak/sama cabang dari MDS: ' || (jsonb_array_length(telegram_rekap('11111111-1111-1111-1111-111111111111') -> 'cabang') >= jsonb_array_length(telegram_rekap('22222222-2222-2222-2222-222222222222') -> 'cabang'));
select 'G30 /belum menghitung frontliner cabang MDS: ' || ((telegram_belum('22222222-2222-2222-2222-222222222222') ->> 'total')::int > 0);

-- ===== putus dan matikan notifikasi oleh pemilik =====
set role authenticated;
select set_config('request.jwt.claim.sub','22222222-2222-2222-2222-222222222222',false) \gset
select telegram_notif_set('backtrack', false);
select 'G31 MDS mematikan notif lewat fungsi aplikasi: ' || ((notif ->> 'backtrack')::boolean) from telegram_akun where profile_id = '22222222-2222-2222-2222-222222222222';
\echo --- G32 jenis notifikasi asing ditolak:
select telegram_notif_set('apa-saja', true);
select telegram_putus();
select 'G33 putus tautan: ' || count(*) from telegram_akun where profile_id = '22222222-2222-2222-2222-222222222222';
reset role;
