\set QUIET on
\pset format unaligned
\pset tuples_only on
-- Sistem kunjungan RAYON / SISIR (migrasi 46). Pelaku: 1111 MDM, 2222 MDS, 4444 frontliner 0300-TMTB01.
update visits set checkout_at = now() where checkout_at is null;
update profiles set schedule_locked = true where id = '44444444-4444-4444-4444-444444444444';
set role authenticated; select set_config('request.jwt.claim.sub','22222222-2222-2222-2222-222222222222',false) \gset
\echo --- T1 MDS mengganti sistem (harus ditolak):
select sistem_kunjungan_set(null, 'SISIR');
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111',false) \gset
select 'T2 MDM mengaktifkan sisir: ' || (sistem_kunjungan_set('cccccccc-cccc-cccc-cccc-cccccccccccc', 'SISIR'));
select set_config('request.jwt.claim.sub','44444444-4444-4444-4444-444444444444',false) \gset
select 'T3 jadwal frontliner terkunci saat sisir: ' || jadwal_hari_ini()::text;
insert into outlets(cabang_id,name,address,lat,long,kode_md) values ('cccccccc-cccc-cccc-cccc-cccccccccccc','Wr Tagging Sisir','x',-6.2,106.9,'0300-TMTB01');
reset role;
select 'T4 outlet tanpa rayon tercatat pembuatnya (harus true): ' || (rayon is null and created_by = '44444444-4444-4444-4444-444444444444') from outlets where name = 'Wr Tagging Sisir';
insert into visits (outlet_id, frontliner_id, cabang_id) select id, '44444444-4444-4444-4444-444444444444', cabang_id from outlets where name = 'Wr Tagging Sisir';
select 'T5 check-in diterima walau jadwal terkunci (harus 1): ' || count(*) from visits v join outlets o on o.id = v.outlet_id where o.name = 'Wr Tagging Sisir';
update visits set checkout_at = now() where checkout_at is null;
set role authenticated; select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111',false) \gset
select 'T6 kembali ke rayon: ' || sistem_kunjungan_set(null, 'RAYON');
reset role;
\echo --- T7 mode rayon, kunci berlaku lagi (harus ditolak):
insert into visits (outlet_id, frontliner_id, cabang_id) select id, '44444444-4444-4444-4444-444444444444', cabang_id from outlets where name = 'Wr Tagging Sisir';
update profiles set schedule_locked = false where id = '44444444-4444-4444-4444-444444444444';
-- Daftar harian sisir (migrasi 47)
set role authenticated; select set_config('request.jwt.claim.sub','44444444-4444-4444-4444-444444444444',false) \gset
insert into daftar_sisir (outlet_id) select id from outlets where name = 'Wr Tagging Sisir';
select 'T8 outlet lama masuk daftar hari ini (harus 1): ' || count(*) from daftar_sisir;
select set_config('request.jwt.claim.sub','55555555-5555-5555-5555-555555555555',false) \gset
select 'T9 frontliner lain tidak melihat daftar itu (harus 0): ' || count(*) from daftar_sisir;
reset role;
-- Jadwal per tanggal (migrasi 49)
set role authenticated; select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111',false) \gset
select jadwal_tanggal_simpan('44444444-4444-4444-4444-444444444444', (now() at time zone 'Asia/Jakarta')::date, array[3], array['Cakung']) \gset
select set_config('request.jwt.claim.sub','44444444-4444-4444-4444-444444444444',false) \gset
select 'T10 rayon hari ini mengikuti ubahan: ' || jadwal_hari_ini()::text;
\echo --- T11 frontliner mengubah jadwal sendiri (harus ditolak):
select jadwal_tanggal_simpan('44444444-4444-4444-4444-444444444444', current_date + 1, array[1], null);
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111',false) \gset
\echo --- T12 mengubah tanggal lampau (harus ditolak):
select jadwal_tanggal_simpan('44444444-4444-4444-4444-444444444444', current_date - 3, array[1], null);
reset role;
-- Penanda outlet Sisir (migrasi 50)
set role authenticated; select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111',false) \gset
select sistem_kunjungan_set(null, 'SISIR') \gset
select set_config('request.jwt.claim.sub','44444444-4444-4444-4444-444444444444',false) \gset
insert into outlets(cabang_id,name,address,lat,long,kode_md) values ('cccccccc-cccc-cccc-cccc-cccccccccccc','Wr Penanda','x',-6.2,106.9,'0300-TMTB01');
reset role;
select 'T13 outlet baru saat sisir bertanda (harus true): ' || (sisir_pada is not null) from outlets where name = 'Wr Penanda';
update outlets set sisir_pada = null where name = 'Wr Penanda';
select 'T14 penanda tidak bisa dihapus lewat edit (harus true): ' || (sisir_pada is not null) from outlets where name = 'Wr Penanda';
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111',false) \gset
insert into outlets(cabang_id,name,address,kode_md) values ('cccccccc-cccc-cccc-cccc-cccccccccccc','Wr Import','x','0300-TMTB01');
select 'T15 outlet dari admin/import tidak bertanda (harus true): ' || (sisir_pada is null) from outlets where name = 'Wr Import';
update cabang set sistem_kunjungan = 'RAYON';
