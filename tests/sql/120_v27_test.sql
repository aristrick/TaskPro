\set QUIET on
\pset format unaligned
\pset tuples_only on
-- Migrasi 27: biaya per PROJECT (gaji/sewa motor x SDM, bensin/makan x SDM x hari kerja, insentif total), rahasia, cost ratio per SDM
update visits set checkout_at = now() where checkout_at is null;
insert into auth.users(id,email) values ('b1000000-0000-0000-0000-000000000005','f5@x'), ('b1000000-0000-0000-0000-000000000006','f6@x');
insert into profiles(id,user_id,nama,role,cabang_id,atasan_id) values
 ('b1000000-0000-0000-0000-000000000005','0300-TMTB25','F5','frontliner','cccccccc-cccc-cccc-cccc-cccccccccccc','33333333-3333-3333-3333-333333333333'),
 ('b1000000-0000-0000-0000-000000000006','0300-TMTB26','F6','frontliner','cccccccc-cccc-cccc-cccc-cccccccccccc','33333333-3333-3333-3333-333333333333');
select to_char(now() at time zone cabang_tz('cccccccc-cccc-cccc-cccc-cccccccccccc'), 'YYYY-MM') as bln \gset
select to_char((now() at time zone cabang_tz('cccccccc-cccc-cccc-cccc-cccccccccccc')) - interval '1 month', 'YYYY-MM') as bln_lalu \gset
select id as pa from projects where name = 'Proyek A2' \gset
set role authenticated;

-- ===== MDS membuat project dengan biaya per project =====
select set_config('request.jwt.claim.sub','22222222-2222-2222-2222-222222222222',false) \gset
select project_simpan(null, 'cccccccc-cccc-cccc-cccc-cccccccccccc', 'Proyek G',
  '["b1000000-0000-0000-0000-000000000005","b1000000-0000-0000-0000-000000000006"]'::jsonb,
  '["aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"]'::jsonb, '[]'::jsonb,
  ('{"periode":"' || :'bln' || '","hari_kerja":26,"gaji":3000,"uang_bensin":10,"uang_makan":20,"sewa_motor":500,"insentif":400}')::jsonb) as pg \gset
select 'Q1 project dibuat: anggota=' || (select count(*) from profiles where project_id=:'pg') || ', produk=' || (select count(*) from project_products where project_id=:'pg')
  || ', baris biaya=' || (select count(*) from project_biaya_bulanan where project_id=:'pg') || ', biaya per SDM lama tidak dipakai=' || (select count(*) from project_biaya where project_id=:'pg');
select 'Q2 biaya tersimpan: hari ' || hari_kerja || ', gaji ' || gaji || ', bensin ' || uang_bensin || ', makan ' || uang_makan || ', motor ' || sewa_motor || ', insentif ' || insentif
  || ', periode bulan ini ' || (to_char(periode,'YYYY-MM') = :'bln') from project_biaya_bulanan where project_id=:'pg';

-- ===== siapa boleh membaca biaya =====
select 'Q3 MDS cabang sendiri membaca biaya project: ' || count(*) from project_biaya_bulanan where project_id=:'pg';
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111',false) \gset
select 'Q4 MDM membaca biaya project: ' || count(*) from project_biaya_bulanan where project_id=:'pg';
select set_config('request.jwt.claim.sub','66666666-6666-6666-6666-666666666666',false) \gset
select 'Q5 MDS cabang lain membaca biaya (harus 0): ' || count(*) from project_biaya_bulanan;
select set_config('request.jwt.claim.sub','33333333-3333-3333-3333-333333333333',false) \gset
select 'Q6 TL membaca biaya (harus 0): ' || count(*) from project_biaya_bulanan;
select set_config('request.jwt.claim.sub','b1000000-0000-0000-0000-000000000005',false) \gset
select 'Q7 frontliner membaca biaya (harus 0): ' || count(*) from project_biaya_bulanan;
\echo --- Q8 frontliner memanggil project_cost_ratio_bulan (harus ditolak):
select * from project_cost_ratio_bulan(:'pg');
\echo --- Q9 frontliner memanggil project_simpan (harus ditolak):
select project_simpan(:'pg', null, 'Retas', '[]'::jsonb, '[]'::jsonb, '[]'::jsonb, '{"periode":"2026-01","hari_kerja":1}'::jsonb);
with u as (update project_biaya_bulanan set gaji = 0 returning 1) select 'Q10 frontliner mengubah biaya langsung, baris berubah (harus 0): ' || count(*) from u;
select set_config('request.jwt.claim.sub','22222222-2222-2222-2222-222222222222',false) \gset
with u as (update project_biaya_bulanan set gaji = 0 returning 1) select 'Q10b MDS mengubah biaya langsung lewat tabel, baris berubah (harus 0; wajib lewat project_simpan): ' || count(*) from u;
select 'Q10c gaji tetap 3000: ' || gaji from project_biaya_bulanan where project_id=:'pg';

-- ===== penolakan: tidak ada yang tersimpan setengah jalan =====
\echo --- Q11 SDM yang sudah di project lain (harus ditolak):
select project_simpan(null, 'cccccccc-cccc-cccc-cccc-cccccccccccc', 'Proyek H', '["44444444-4444-4444-4444-444444444444"]'::jsonb, '[]'::jsonb, '[]'::jsonb, ('{"periode":"' || :'bln' || '","hari_kerja":20}')::jsonb);
select 'Q11b Proyek H tidak tersimpan (harus 0): ' || count(*) from projects where name = 'Proyek H';
\echo --- Q12 hari kerja 40 (harus ditolak):
select project_simpan(null, 'cccccccc-cccc-cccc-cccc-cccccccccccc', 'Proyek I', '[]'::jsonb, '[]'::jsonb, '[]'::jsonb, ('{"periode":"' || :'bln' || '","hari_kerja":40}')::jsonb);
\echo --- Q13 nominal negatif (harus ditolak):
select project_simpan(null, 'cccccccc-cccc-cccc-cccc-cccccccccccc', 'Proyek I', '[]'::jsonb, '[]'::jsonb, '[]'::jsonb, ('{"periode":"' || :'bln' || '","hari_kerja":20,"gaji":-5}')::jsonb);
\echo --- Q14 periode bukan tanggal (harus ditolak):
select project_simpan(null, 'cccccccc-cccc-cccc-cccc-cccccccccccc', 'Proyek I', '[]'::jsonb, '[]'::jsonb, '[]'::jsonb, '{"periode":"bukan-bulan","hari_kerja":20}'::jsonb);
select 'Q14b Proyek I tidak tersimpan (harus 0): ' || count(*) from projects where name = 'Proyek I';
select set_config('request.jwt.claim.sub','66666666-6666-6666-6666-666666666666',false) \gset
\echo --- Q15 MDS cabang lain mengubah biaya project cabang 0300 (harus ditolak):
select project_simpan(:'pg', null, 'Proyek G', '[]'::jsonb, '[]'::jsonb, '[]'::jsonb, '{"periode":"2026-01","hari_kerja":1}'::jsonb);
\echo --- Q16 MDS cabang lain membaca cost ratio Proyek G (harus ditolak):
select * from project_cost_ratio_bulan(:'pg');
select set_config('request.jwt.claim.sub','22222222-2222-2222-2222-222222222222',false) \gset

-- ===== p_biaya kosong: biaya tidak berubah; ubah anggota =====
select project_simpan(:'pg', null, 'Proyek G2', '["b1000000-0000-0000-0000-000000000005"]'::jsonb, '["aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"]'::jsonb, '[]'::jsonb, null);
select 'Q17 nama=' || (select name from projects where id=:'pg') || ', anggota=' || (select count(*) from profiles where project_id=:'pg')
  || ', F6 bebas=' || ((select project_id from profiles where id='b1000000-0000-0000-0000-000000000006') is null)
  || ', gaji tetap ' || (select gaji from project_biaya_bulanan where project_id=:'pg');
select project_simpan(:'pg', null, 'Proyek G2', '["b1000000-0000-0000-0000-000000000005","b1000000-0000-0000-0000-000000000006"]'::jsonb, '["aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"]'::jsonb, '[]'::jsonb, null);

-- ===== cost ratio: Proyek A2 berisi F1 yang punya omzet 3000 hari ini =====
select project_simpan(:'pa', null, 'Proyek A2', '["44444444-4444-4444-4444-444444444444","b1000000-0000-0000-0000-000000000004"]'::jsonb, '["c3c3c3c3-c3c3-c3c3-c3c3-c3c3c3c3c3c3"]'::jsonb, '[]'::jsonb,
  ('{"periode":"' || :'bln' || '","hari_kerja":26,"gaji":3000,"uang_bensin":10,"uang_makan":20,"sewa_motor":500,"insentif":400}')::jsonb);
select 'Q18 total biaya project = 2 x 3500 + 2 x 26 x 30 + 400 (8960): ' || (select count(*) * round(max(total_biaya),2) from project_cost_ratio_bulan(:'pa'));
select 'Q19 F1 biaya per SDM 4480, omzet 3000, ratio 1.4933: ' || round(total_biaya,2) || ' / ' || omzet || ' / ' || cost_ratio from project_cost_ratio_bulan(:'pa') where frontliner_id='44444444-4444-4444-4444-444444444444';
select 'Q20 SDM tanpa penjualan: ratio ' || coalesce(cost_ratio::text,'kosong') || ', biaya ' || round(total_biaya,2) from project_cost_ratio_bulan(:'pa') where frontliner_id='b1000000-0000-0000-0000-000000000004';
select project_simpan(:'pa', null, 'Proyek A2', '["44444444-4444-4444-4444-444444444444","b1000000-0000-0000-0000-000000000004"]'::jsonb, '["c3c3c3c3-c3c3-c3c3-c3c3-c3c3c3c3c3c3"]'::jsonb, '[]'::jsonb,
  ('{"periode":"' || :'bln_lalu' || '","hari_kerja":26,"gaji":3000,"uang_bensin":10,"uang_makan":20,"sewa_motor":500,"insentif":400}')::jsonb);
select 'Q21 periode bulan lalu tidak memuat penjualan hari ini (omzet 0): ' || omzet from project_cost_ratio_bulan(:'pa') where frontliner_id='44444444-4444-4444-4444-444444444444';
select 'Q22 periode diterima format YYYY-MM-DD juga: ' || (project_simpan(:'pa', null, 'Proyek A2', '["44444444-4444-4444-4444-444444444444","b1000000-0000-0000-0000-000000000004"]'::jsonb, '["c3c3c3c3-c3c3-c3c3-c3c3-c3c3c3c3c3c3"]'::jsonb, '[]'::jsonb,
  ('{"periode":"' || :'bln' || '-17","hari_kerja":0}')::jsonb) is not null) || ', periode disimpan tanggal 1: ' || (select to_char(periode,'DD') from project_biaya_bulanan where project_id=:'pa');

-- ===== hapus project ikut menghapus biaya; audit =====
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111',false) \gset
select 'Q23 perubahan biaya project tercatat di audit: ' || (count(*) > 0) from audit_log where tabel = 'project_biaya_bulanan';
reset role;
