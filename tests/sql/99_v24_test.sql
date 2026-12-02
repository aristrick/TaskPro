\set QUIET on
\pset format unaligned
\pset tuples_only on
-- Outlet ganda antar rayon (migrasi 24)
-- Pelaku (dari 10_test dan 96_v19_test): 1111 MDM, 2222 MDS cabang 0300, 4444 F1 (0300-TMTB01), 5555 F2 (0300-TMTB05),
-- eeee RMDM yang mencover 0300, ffff RMDM yang tidak mencover cabang mana pun.

-- keadaan awal yang bersih untuk F1 dan F2
update visits set checkout_at = now() where checkout_at is null;
update profiles set schedule_locked = false where id in ('44444444-4444-4444-4444-444444444444','55555555-5555-5555-5555-555555555555');
delete from schedule_taskforce where frontliner_id in ('44444444-4444-4444-4444-444444444444','55555555-5555-5555-5555-555555555555');
-- hari ini dikunci ke Minggu 1 hari Selasa (hasil tidak bergantung pada hari tes dijalankan)
create or replace function schedule_posisi(p_cabang uuid, p_tgl date default null) returns table (minggu int, hari int)
language sql stable as $$ select 1, 2 $$;
insert into outlets(cabang_id,name,address,lat,long,kode_md,rayon) values
 ('cccccccc-cccc-cccc-cccc-cccccccccccc','Wr Ganda','x',-6.2,106.9,'0300-TMTB01',1),
 ('cccccccc-cccc-cccc-cccc-cccccccccccc','Wr Biasa','x',-6.2,106.9,'0300-TMTB01',2),
 ('cccccccc-cccc-cccc-cccc-cccccccccccc','Wr Milik F2','x',-6.2,106.9,'0300-TMTB05',3),
 ('cccccccc-cccc-cccc-cccc-cccccccccccc','Wr Sementara','x',-6.2,106.9,'0300-TMTB01',4);
select id as og from outlets where name = 'Wr Ganda' \gset
select id as ob from outlets where name = 'Wr Biasa' \gset
select id as of2 from outlets where name = 'Wr Milik F2' \gset
select id as os from outlets where name = 'Wr Sementara' \gset
select id as oa from outlets where name = 'Outlet A' \gset

-- ===== Y1. wewenang admin =====
set role authenticated; select set_config('request.jwt.claim.sub','22222222-2222-2222-2222-222222222222',false) \gset
select 'Y1 MDS menambah Wr Ganda ke R03: ' || outlet_rayon_tambah(array[:og], 3) || ' outlet';
select 'Y2 menambah lagi (tidak digandakan): ' || outlet_rayon_tambah(array[:og], 3) || ' outlet';
select 'Y3 menambah ke rayon utamanya sendiri R01 (dilewati): ' || outlet_rayon_tambah(array[:og], 1) || ' outlet';
\echo --- Y4 rayon 25 (harus ditolak):
select outlet_rayon_tambah(array[:og], 25);
select 'Y5 daftar kosong: ' || outlet_rayon_tambah('{}', 3) || ' outlet';
select set_config('request.jwt.claim.sub','ffffffff-ffff-ffff-ffff-ffffffffffff',false) \gset
\echo --- Y6 RMDM yang tidak mencover cabang itu (harus ditolak):
select outlet_rayon_tambah(array[:og], 9);
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111',false) \gset
select 'Y7 MDM menambah Wr Ganda ke R05: ' || outlet_rayon_tambah(array[:og], 5) || ' outlet';
select 'Y8 MDM menambah dua outlet sekaligus ke R07: ' || outlet_rayon_tambah(array[:og, :ob], 7) || ' outlet';
reset role;
select 'Y9 baris rayon tambahan: ' || count(*) || ' (Wr Ganda: R03, R05, R07; Wr Biasa: R07)' from outlet_rayon_tambahan;

-- ===== Y2. frontliner (jadwal tidak dikunci) =====
set role authenticated; select set_config('request.jwt.claim.sub','44444444-4444-4444-4444-444444444444',false) \gset
select 'Y10 F1 menambah outlet miliknya ke R01: ' || outlet_rayon_tambah(array[:ob], 1) || ' outlet';
\echo --- Y11 F1 menambah outlet milik F2 (harus ditolak):
select outlet_rayon_tambah(array[:of2], 1);
\echo --- Y12 F1 menulis langsung ke tabel (harus ditolak):
insert into outlet_rayon_tambahan(outlet_id, rayon) values (:ob, 9);
select 'Y13 F1 melihat rayon tambahan outletnya: ' || count(*) from outlet_rayon_tambahan;
select 'Y14 F1 melepas rayon yang dibuat admin (tidak berlaku): ' || outlet_rayon_lepas(array[:og], 3) || ' outlet';
select 'Y15 F1 melepas rayon yang ia buat sendiri: ' || outlet_rayon_lepas(array[:ob], 1) || ' outlet';
\echo --- Y16 F1 melepas rayon outlet milik F2 (harus ditolak):
select outlet_rayon_lepas(array[:of2], 1);
select set_config('request.jwt.claim.sub','55555555-5555-5555-5555-555555555555',false) \gset
select 'Y17 F2 tidak melihat rayon tambahan outlet F1: ' || count(*) from outlet_rayon_tambahan;
select set_config('request.jwt.claim.sub','22222222-2222-2222-2222-222222222222',false) \gset
select 'Y18 MDS melepas rayon yang dibuat MDM: ' || outlet_rayon_lepas(array[:og, :ob], 7) || ' outlet';
select 'Y19 melepas yang tidak ada: ' || outlet_rayon_lepas(array[:og], 20) || ' outlet';
reset role;
select 'Y20 sisa: ' || string_agg(o.name || '/R' || t.rayon, ', ' order by o.name, t.rayon) from outlet_rayon_tambahan t join outlets o on o.id = t.outlet_id;

-- ===== Y3. jadwal dikunci dan check-in outlet ganda =====
update profiles set schedule_locked = true where id = '44444444-4444-4444-4444-444444444444';
insert into schedule_taskforce(frontliner_id, minggu, hari, rayon) values ('44444444-4444-4444-4444-444444444444', 1, 2, 3);
set role authenticated; select set_config('request.jwt.claim.sub','44444444-4444-4444-4444-444444444444',false) \gset
\echo --- Y21 terkunci: menambah ke rayon yang bukan jadwal hari ini (harus ditolak):
select outlet_rayon_tambah(array[:ob], 8);
select 'Y22 terkunci: menambah ke rayon jadwal hari ini R03: ' || outlet_rayon_tambah(array[:ob], 3) || ' outlet';
select checkin(:og,null,null,null) as v1 \gset
select checkout(:'v1');
select 'Y23 check-in outlet R01 yang juga R03 saat jadwal R03 diterima: ' || count(*) from visits where id = :'v1';
select checkin(:ob,null,null,null) as v2 \gset
select checkout(:'v2');
select 'Y24 check-in outlet R02 yang ditambah ke R03 diterima: ' || count(*) from visits where id = :'v2';
\echo --- Y25 terkunci: check-in outlet yang tidak ada di rayon jadwal (harus ditolak):
select checkin(:oa,null,null,null);
select 'Y26 terkunci: F1 melepas rayon tambahan yang ia buat: ' || outlet_rayon_lepas(array[:ob], 3) || ' outlet';
\echo --- Y27 terkunci: setelah dilepas, check-in outlet itu ditolak lagi (harus ditolak):
select checkin(:ob,null,null,null);
reset role;

-- pesan penolakan menyebut semua rayon outlet ganda
set role authenticated; select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111',false) \gset
select outlet_rayon_tambah(array[:og], 5);
reset role;
update schedule_taskforce set rayon = 9 where frontliner_id = '44444444-4444-4444-4444-444444444444';
set role authenticated; select set_config('request.jwt.claim.sub','44444444-4444-4444-4444-444444444444',false) \gset
\echo --- Y28 jadwal R09, outlet ganda R01, R03, R05 (pesan harus menyebut ketiganya):
select checkin(:og,null,null,null);
reset role;

-- ===== Y4. kebersihan data dan jejak audit =====
update profiles set schedule_locked = false where id = '44444444-4444-4444-4444-444444444444';
set role authenticated; select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111',false) \gset
select 'Y29 outlet sementara ditambah ke R10: ' || outlet_rayon_tambah(array[:os], 10) || ' outlet';
reset role;
delete from outlets where id = :os;
select 'Y30 outlet dihapus, rayon tambahannya ikut terhapus: ' || count(*) from outlet_rayon_tambahan where outlet_id = :os;
select 'Y31 audit tambah/lepas: ' || (select string_agg(action || ' ' || n, ', ' order by action) from (select action, count(*) n from audit_log where action like 'OUTLET_RAYON%' group by action) x);
select 'Y32 anon tidak boleh memanggil fungsi: ' || (not has_function_privilege('anon', 'outlet_rayon_tambah(bigint[], int)', 'execute'))::text;
select 'Y33 authenticated boleh: ' || has_function_privilege('authenticated', 'outlet_rayon_lepas(bigint[], int)', 'execute')::text;
select 'Y34 pemicu check-in tetap tertutup untuk authenticated: ' || (not has_function_privilege('authenticated', 'visits_cek_jadwal()', 'execute'))::text;
set role anon;
