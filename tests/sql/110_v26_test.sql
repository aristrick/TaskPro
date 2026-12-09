\set QUIET on
\pset format unaligned
\pset tuples_only on
-- Migrasi 26: katalog produk hanya MDM/RMDM, produk per project, biaya per SDM (rahasia), SDM satu project, cost ratio
update visits set checkout_at = now() where checkout_at is null;
update profiles set project_id = null where role = 'frontliner';
insert into auth.users(id,email) values ('b1000000-0000-0000-0000-000000000004','f4@x');
insert into profiles(id,user_id,nama,role,cabang_id,atasan_id) values ('b1000000-0000-0000-0000-000000000004','0300-TMTB19','F4','frontliner','cccccccc-cccc-cccc-cccc-cccccccccccc','33333333-3333-3333-3333-333333333333');
insert into outlets(cabang_id,name,address,lat,long,kode_md,rayon) values ('cccccccc-cccc-cccc-cccc-cccccccccccc','Outlet F4','x',-6.2,106.9,'0300-TMTB19',1);
select id as oa from outlets where name='Outlet A' \gset
select id as o4 from outlets where name='Outlet F4' \gset

-- ===== katalog produk =====
set role authenticated; select set_config('request.jwt.claim.sub','22222222-2222-2222-2222-222222222222',false) \gset
\echo --- B1 MDS menambah produk ke katalog (harus ditolak):
insert into products(id,product,price) values ('c3c3c3c3-c3c3-c3c3-c3c3-c3c3c3c3c3c3','P3-MDS',500);
update products set price = 1 where product = 'P1';
select 'B2 harga P1 setelah MDS mencoba mengubah (harus tetap 1000): ' || price from products where product = 'P1';
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111',false) \gset
insert into products(id,product,price) values ('c3c3c3c3-c3c3-c3c3-c3c3-c3c3c3c3c3c3','P3',500);
select 'B3 MDM menambah produk katalog: berhasil';

-- ===== buat project lengkap oleh MDS =====
select set_config('request.jwt.claim.sub','22222222-2222-2222-2222-222222222222',false) \gset
select project_simpan(null, 'cccccccc-cccc-cccc-cccc-cccccccccccc', 'Proyek A',
  '[{"id":"44444444-4444-4444-4444-444444444444","gaji":3000,"uang_bensin":1000,"uang_makan":1000,"sewa_motor":500,"insentif":500},
    {"id":"55555555-5555-5555-5555-555555555555","gaji":2000}]'::jsonb,
  '["aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","c3c3c3c3-c3c3-c3c3-c3c3-c3c3c3c3c3c3"]'::jsonb,
  '["aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"]'::jsonb) as pa \gset
select 'B4 project dibuat: anggota=' || (select count(*) from profiles where project_id=:'pa') || ', produk=' || (select count(*) from project_products where project_id=:'pa')
  || ', fokus=' || (select count(*) from project_focus where project_id=:'pa') || ', biaya=' || (select count(*) from project_biaya where project_id=:'pa');
select 'B5 total biaya F1 (harus 6000): ' || total from project_biaya where frontliner_id='44444444-4444-4444-4444-444444444444';

-- ===== siapa boleh membaca biaya =====
select 'B6 MDS cabang sendiri membaca biaya: ' || count(*) from project_biaya;
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111',false) \gset
select 'B7 MDM membaca biaya: ' || count(*) from project_biaya;
select set_config('request.jwt.claim.sub','66666666-6666-6666-6666-666666666666',false) \gset
select 'B8 MDS cabang lain membaca biaya (harus 0): ' || count(*) from project_biaya;
select set_config('request.jwt.claim.sub','33333333-3333-3333-3333-333333333333',false) \gset
select 'B9 TL membaca biaya (harus 0): ' || count(*) from project_biaya;
select set_config('request.jwt.claim.sub','44444444-4444-4444-4444-444444444444',false) \gset
select 'B10 frontliner membaca biaya (harus 0): ' || count(*) from project_biaya;
\echo --- B11 frontliner memanggil project_cost_ratio (harus ditolak):
select * from project_cost_ratio(:'pa');
\echo --- B12 frontliner memanggil project_simpan (harus ditolak):
select project_simpan(:'pa', null, 'Retas', '[]'::jsonb, '[]'::jsonb, '[]'::jsonb);
with u as (update project_biaya set gaji = 0 returning 1) select 'B13 frontliner mengubah biaya langsung, baris berubah (harus 0): ' || count(*) from u;
select set_config('request.jwt.claim.sub','22222222-2222-2222-2222-222222222222',false) \gset
with u as (update project_biaya set gaji = 0 returning 1) select 'B13b MDS mengubah biaya langsung lewat tabel, baris berubah (harus 0; wajib lewat project_simpan): ' || count(*) from u;
select 'B13c biaya F1 tetap 6000: ' || total from project_biaya where frontliner_id='44444444-4444-4444-4444-444444444444';

-- ===== SDM hanya satu project; tidak lintas cabang =====
select set_config('request.jwt.claim.sub','22222222-2222-2222-2222-222222222222',false) \gset
\echo --- B14 project kedua memasukkan F1 yang sudah di Proyek A (harus ditolak):
select project_simpan(null, 'cccccccc-cccc-cccc-cccc-cccccccccccc', 'Proyek B', '[{"id":"44444444-4444-4444-4444-444444444444"}]'::jsonb, '[]'::jsonb, '[]'::jsonb);
select 'B15 Proyek B tidak tersimpan setengah jalan (harus 0): ' || count(*) from projects where name = 'Proyek B';
\echo --- B16 project_set_member memindahkan F1 langsung ke project lain (harus ditolak):
insert into projects(cabang_id,name) values ('cccccccc-cccc-cccc-cccc-cccccccccccc','Proyek C');
select project_set_member('44444444-4444-4444-4444-444444444444', (select id from projects where name='Proyek C'));
\echo --- B17 MDS cabang lain membuat project dengan SDM cabang 0300 (harus ditolak):
select set_config('request.jwt.claim.sub','66666666-6666-6666-6666-666666666666',false) \gset
select project_simpan(null, 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'Proyek D', '[{"id":"55555555-5555-5555-5555-555555555555"}]'::jsonb, '[]'::jsonb, '[]'::jsonb);
\echo --- B18 MDS cabang lain membuat project di cabang 0300 (harus ditolak):
select project_simpan(null, 'cccccccc-cccc-cccc-cccc-cccccccccccc', 'Proyek E', '[]'::jsonb, '[]'::jsonb, '[]'::jsonb);
select project_simpan(null, 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'Proyek D', '[{"id":"77777777-7777-7777-7777-777777777777","gaji":100}]'::jsonb, '["bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb"]'::jsonb, '[]'::jsonb) as pd \gset
select 'B19 cabang 0400 punya project sendiri dengan produk berbeda: produk=' || (select string_agg(p.product, ',') from project_products pp join products p on p.id=pp.product_id where pp.project_id=:'pd');
select set_config('request.jwt.claim.sub','22222222-2222-2222-2222-222222222222',false) \gset
\echo --- B20 nama project kembar di cabang yang sama (harus ditolak):
select project_simpan(null, 'cccccccc-cccc-cccc-cccc-cccccccccccc', 'Proyek A', '[]'::jsonb, '[]'::jsonb, '[]'::jsonb);
\echo --- B21 produk fokus di luar produk project (harus ditolak):
select project_simpan(:'pa', null, 'Proyek A', '[]'::jsonb, '["aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"]'::jsonb, '["bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb"]'::jsonb);
select 'B21b Proyek A utuh setelah penolakan (anggota 2, produk 2): ' || (select count(*) from profiles where project_id=:'pa') || ', ' || (select count(*) from project_products where project_id=:'pa');

-- ===== frontliner hanya menjual produk project-nya =====
select set_config('request.jwt.claim.sub','44444444-4444-4444-4444-444444444444',false) \gset
select 'B22 frontliner melihat produk project-nya: ' || string_agg(p.product, ',' order by p.product) from project_products pp join products p on p.id=pp.product_id;
\echo --- B23 stok_tambah produk di luar project (harus ditolak):
select stok_tambah('[{"product_id":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","qty":5}]');
select stok_tambah('[{"product_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","qty":10}]');
select checkin(:oa,null,null,null) as v1 \gset
\echo --- B24 jual produk di luar project (harus ditolak):
select save_sales(:'v1','[{"product_id":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","qty":1}]',null,null,null);
select save_sales(:'v1','[{"product_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","qty":3}]',null,null,null);
select 'B25 penjualan produk project tersimpan: ' || sum(qty) from sales where visit_id=:'v1';
select checkout(:'v1');

-- ===== cost ratio =====
select set_config('request.jwt.claim.sub','22222222-2222-2222-2222-222222222222',false) \gset
select 'B26 omzet / biaya / ratio F1 (3000 / 6000 / 2.0000): ' || omzet || ' / ' || total_biaya || ' / ' || cost_ratio from project_cost_ratio(:'pa') where frontliner_id='44444444-4444-4444-4444-444444444444';
select 'B27 ratio F2 tanpa penjualan kosong: ' || coalesce(cost_ratio::text,'kosong') || ', biaya ' || total_biaya from project_cost_ratio(:'pa') where frontliner_id='55555555-5555-5555-5555-555555555555';
select 'B28 rentang tanggal kemarin tidak memuat penjualan hari ini (omzet 0): ' || omzet from project_cost_ratio(:'pa', current_date - 5, current_date - 2) where frontliner_id='44444444-4444-4444-4444-444444444444';
select set_config('request.jwt.claim.sub','66666666-6666-6666-6666-666666666666',false) \gset
\echo --- B29 MDS cabang lain membaca cost ratio Proyek A (harus ditolak):
select * from project_cost_ratio(:'pa');

-- ===== ubah project: keluarkan SDM, lepas produk (fokus ikut lepas), biaya SDM keluar ikut terhapus =====
select set_config('request.jwt.claim.sub','22222222-2222-2222-2222-222222222222',false) \gset
select project_simpan(:'pa', null, 'Proyek A2', '[{"id":"44444444-4444-4444-4444-444444444444","gaji":9000}]'::jsonb,
  '["c3c3c3c3-c3c3-c3c3-c3c3-c3c3c3c3c3c3"]'::jsonb, '[]'::jsonb);
select 'B30 setelah ubah: nama=' || (select name from projects where id=:'pa') || ', anggota=' || (select count(*) from profiles where project_id=:'pa')
  || ', F2 project=' || coalesce((select project_id::text from profiles where id='55555555-5555-5555-5555-555555555555'),'kosong')
  || ', biaya=' || (select count(*) from project_biaya where project_id=:'pa') || ', produk=' || (select count(*) from project_products where project_id=:'pa')
  || ', fokus=' || (select count(*) from project_focus where project_id=:'pa');
select 'B31 biaya F1 diperbarui (harus 9000): ' || total from project_biaya where frontliner_id='44444444-4444-4444-4444-444444444444';
select 'B32 F2 kini bebas dan bisa dimasukkan ke project lain: ' || (project_simpan(null, 'cccccccc-cccc-cccc-cccc-cccccccccccc', 'Proyek F', '[{"id":"55555555-5555-5555-5555-555555555555","gaji":1}]'::jsonb, '[]'::jsonb, '[]'::jsonb) is not null);
select 'B33 riwayat penjualan tetap ada walau produknya dilepas dari project: ' || count(*) from sales where visit_id=:'v1';

-- ===== frontliner tanpa project memakai semua produk aktif (peralihan) =====
select set_config('request.jwt.claim.sub','b1000000-0000-0000-0000-000000000004',false) \gset
select stok_tambah('[{"product_id":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","qty":5}]');
select 'B34 frontliner tanpa project tetap bisa membawa stok produk apa saja: ' || coalesce(sum(dibawa),0) from stok_hari_ini();

-- ===== audit =====
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111',false) \gset
select 'B35 perubahan biaya tercatat di audit: ' || (count(*) > 0) from audit_log where tabel = 'project_biaya';
reset role;
