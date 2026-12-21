\set QUIET on
\pset format unaligned
\pset tuples_only on
-- Migrasi 34: check-out oleh atasan
update visits set checkout_at = now() where checkout_at is null;
insert into auth.users(id,email) values ('d4000000-0000-0000-0000-000000000001','tlx@x'),('d4000000-0000-0000-0000-000000000002','flx@x');
insert into profiles(id,user_id,nama,role,cabang_id) values ('d4000000-0000-0000-0000-000000000001','0300-TLX','TL lain','tl','cccccccc-cccc-cccc-cccc-cccccccccccc');
insert into profiles(id,user_id,nama,role,cabang_id,atasan_id) values ('d4000000-0000-0000-0000-000000000002','0300-FLX','FL X','frontliner','cccccccc-cccc-cccc-cccc-cccccccccccc','33333333-3333-3333-3333-333333333333');
insert into visits(frontliner_id,outlet_id,cabang_id) select 'd4000000-0000-0000-0000-000000000002', id, cabang_id from outlets limit 1;
select id as vx from visits where checkout_at is null \gset
set role authenticated;
select set_config('request.jwt.claim.sub','d4000000-0000-0000-0000-000000000001',false) \gset
select 'C1 TL lain melihat (harus 0): ' || count(*) from kunjungan_berjalan();
\echo --- C2 TL lain check-out (harus ditolak):
select checkout_atasan(:'vx', 'lupa');
select set_config('request.jwt.claim.sub','d4000000-0000-0000-0000-000000000002',false) \gset
\echo --- C3 frontliner sendiri (harus ditolak):
select checkout_atasan(:'vx', 'lupa');
select set_config('request.jwt.claim.sub','33333333-3333-3333-3333-333333333333',false) \gset
select 'C4 atasan melihat (harus 1): ' || count(*) from kunjungan_berjalan();
select checkout_atasan(:'vx', 'lupa check-out');
reset role;
select 'C5 tertutup oleh: ' || checkout_oleh || ', selesai=' || (checkout_at is not null) from visits where id = :'vx';
select 'C6 audit (harus 1): ' || count(*) from audit_log where action = 'CHECKOUT_ATASAN';
set role authenticated;
select 'C7 atasan: kunjungan hari ini (harus >=1): ' || count(*) from pantau_kunjungan('d4000000-0000-0000-0000-000000000002');
select set_config('request.jwt.claim.sub','d4000000-0000-0000-0000-000000000001',false) \gset
select 'C8 TL lain: daftar + kunjungan (harus 0): ' || ((select count(*) from pantau_frontliner()) + (select count(*) from pantau_kunjungan('d4000000-0000-0000-0000-000000000002')));
reset role;
