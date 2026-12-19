\set QUIET on
\pset format unaligned
\pset tuples_only on
-- Migrasi 30 (kategori produk) dan 31 (DMP cloning)
update visits set checkout_at = now() where checkout_at is null;
insert into auth.users(id,email) values ('b1000000-0000-0000-0000-000000000007','f7@x');
insert into profiles(id,user_id,nama,role,cabang_id,atasan_id) values
 ('b1000000-0000-0000-0000-000000000007','0300-TMTB27','F7','frontliner','cccccccc-cccc-cccc-cccc-cccccccccccc','33333333-3333-3333-3333-333333333333');
insert into outlets(cabang_id,name,address,lat,long,kode_md,rayon) values ('cccccccc-cccc-cccc-cccc-cccccccccccc','Outlet CL','x',-6.2,106.9,'0300-TMTB25',1);
select id as oc from outlets where name = 'Outlet CL' \gset
-- Project F5 dan F6 sama-sama membawa P1 (dibuat di tes 27); F7 tanpa project.
select count(*) as np from project_products pp join profiles p on p.project_id = pp.project_id where p.user_id = '0300-TMTB25' \gset
set role authenticated;

-- ===== Kategori produk (migrasi 30) =====
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111',false) \gset
insert into product_categories(name) values ('Food'), ('HC');
select 'Q301 MDM membuat 2 kategori: ' || count(*) from product_categories where name in ('Food', 'HC');
update products set category_id = (select id from product_categories where name = 'Food') where product = 'P1';
select 'Q302 teks kategori produk mengikuti kategori: ' || category_product from products where product = 'P1';
update product_categories set name = 'Makanan' where name = 'Food';
select 'Q303 ganti nama kategori ikut mengganti teks di produk: ' || category_product from products where product = 'P1';
\echo --- Q304 nama kategori ganda beda huruf besar (harus ditolak):
insert into product_categories(name) values ('makanan');
delete from product_categories where name = 'Makanan';
select 'Q305 hapus kategori mengosongkan produk, produk tetap ada: ' || coalesce(category_product, 'kosong') || ' / ada=' || count(*) from products where product = 'P1' group by category_product;
select set_config('request.jwt.claim.sub','b1000000-0000-0000-0000-000000000005',false) \gset
select 'Q306 frontliner membaca kategori HC: ' || count(*) from product_categories where name = 'HC';
\echo --- Q307 frontliner membuat kategori (harus ditolak):
insert into product_categories(name) values ('Retas');

-- ===== Cloning (migrasi 31) =====
select set_config('request.jwt.claim.sub','22222222-2222-2222-2222-222222222222',false) \gset
select 'Q310 periksa clone F6: siap=' || (r->>'siap') || ' tersimpan=' || (r->>'tersimpan') || ' bentrok=' || jsonb_array_length(r->'bentrok') || ' produk=' || (r->'bentrok'->0->'produk')::text
  from (select outlet_clone_proses('cccccccc-cccc-cccc-cccc-cccccccccccc', jsonb_build_array(jsonb_build_object('outlet_id', :oc, 'kode_md', '0300-TMTB26', 'rayon', 3)), false) as r) x;
select 'Q311 periksa saja, belum ada yang tersimpan: ' || count(*) from outlet_clone;
select 'Q312 simpan clone (Lanjut walau bentrok): tersimpan=' || (r->>'tersimpan')
  from (select outlet_clone_proses('cccccccc-cccc-cccc-cccc-cccccccccccc', jsonb_build_array(jsonb_build_object('outlet_id', :oc, 'kode_md', '0300-TMTB26', 'rayon', 3)), true) as r) x;
select 'Q313 clone ke-3 diterima, tidak ada batas 2 frontliner (migrasi 33): siap=' || (r->>'siap') || ' ditolak=' || jsonb_array_length(r->'ditolak')
  from (select outlet_clone_proses('cccccccc-cccc-cccc-cccc-cccccccccccc', jsonb_build_array(jsonb_build_object('outlet_id', :oc, 'kode_md', '0300-TMTB27')), false) as r) x;
select 'Q314 pemilik asli tidak bisa jadi clone: ' || (r->'ditolak'->0->>'alasan')
  from (select outlet_clone_proses('cccccccc-cccc-cccc-cccc-cccccccccccc', jsonb_build_array(jsonb_build_object('outlet_id', :oc, 'kode_md', '0300-TMTB25')), false) as r) x;
select 'Q315 info cloning: jumlah=' || jumlah || ' kode=' || kode_mds || ' bentrok=' || coalesce(produk_bentrok, '-') from outlet_cloning_info() where outlet_id = :oc;
select 'Q316 status cloning outlet (rayon clone tersimpan 3): ' || rayon from outlet_clone where outlet_id = :oc;

-- siapa boleh melihat dan check-in
select set_config('request.jwt.claim.sub','b1000000-0000-0000-0000-000000000006',false) \gset
select 'Q320 frontliner clone membaca outlet: ' || count(*) from outlets where id = :oc;
select 'Q321 frontliner clone membaca barisnya sendiri: ' || count(*) from outlet_clone;
select set_config('request.jwt.claim.sub','b1000000-0000-0000-0000-000000000007',false) \gset
select 'Q322 frontliner lain (bukan clone) membaca outlet (harus 0): ' || count(*) from outlets where id = :oc;
\echo --- Q323 frontliner bukan pemilik/clone check-in (harus ditolak):
select checkin(:oc, -6.2, 106.9, 5);
select set_config('request.jwt.claim.sub','b1000000-0000-0000-0000-000000000006',false) \gset
select 'Q324 frontliner clone check-in berhasil: ' || (checkin(:oc, -6.2, 106.9, 5) is not null);
select 'Q325 kunjungan tercatat atas nama clone: ' || count(*) from visits where outlet_id = :oc and frontliner_id = 'b1000000-0000-0000-0000-000000000006';

-- wewenang
\echo --- Q330 frontliner memanggil outlet_clone_proses (harus ditolak):
select outlet_clone_proses('cccccccc-cccc-cccc-cccc-cccccccccccc', '[]'::jsonb, false);
select set_config('request.jwt.claim.sub','33333333-3333-3333-3333-333333333333',false) \gset
\echo --- Q331 TL memanggil outlet_clone_proses (harus ditolak):
select outlet_clone_proses('cccccccc-cccc-cccc-cccc-cccccccccccc', '[]'::jsonb, false);
with d as (delete from outlet_clone returning 1) select 'Q332 TL menghapus clone langsung lewat tabel, baris berubah (harus 0): ' || count(*) from d;
select set_config('request.jwt.claim.sub','66666666-6666-6666-6666-666666666666',false) \gset
\echo --- Q333 MDS cabang lain mengelola cloning cabang 0300 (harus ditolak):
select outlet_clone_proses('cccccccc-cccc-cccc-cccc-cccccccccccc', '[]'::jsonb, false);
select 'Q334 MDS cabang lain melihat cloning (harus 0): ' || count(*) from outlet_clone;
\echo --- Q335 MDS cabang lain melepas clone (harus ditolak):
select outlet_clone_lepas(:oc, '0300-TMTB26');

-- melepas dan memindah pemilik
select set_config('request.jwt.claim.sub','22222222-2222-2222-2222-222222222222',false) \gset
select outlet_clone_lepas(:oc, '0300-TMTB26');
select 'Q340 setelah dilepas, clone 0: ' || count(*) from outlet_clone;
select 'Q341 riwayat kunjungan clone tetap utuh: ' || count(*) from visits where outlet_id = :oc;
select outlet_clone_proses('cccccccc-cccc-cccc-cccc-cccccccccccc', jsonb_build_array(jsonb_build_object('outlet_id', :oc, 'kode_md', '0300-TMTB27')), true) \gset
select 'Q342 clone tanpa project tidak bentrok: ' || coalesce(produk_bentrok, 'kosong') from outlet_cloning_info() where outlet_id = :oc;
reset role;
update outlets set kode_md = '0300-TMTB27' where id = :oc;
select 'Q343 outlet dipindah ke clone: baris clone ikut dibersihkan: ' || count(*) from outlet_clone;
select 'Q344 audit cloning tercatat: ' || (count(*) > 0) from audit_log where tabel = 'outlet_clone';
