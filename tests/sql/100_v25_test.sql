\set QUIET on
\pset format unaligned
\pset tuples_only on
-- Nomor faktur berurutan (migrasi 25)
update visits set checkout_at = now() where checkout_at is null;
select coalesce(max(substr(no_faktur, 11, 7)::int), 0) as mx from visits where cabang_id = 'cccccccc-cccc-cccc-cccc-cccccccccccc' \gset
insert into visits(outlet_id, frontliner_id, cabang_id, checkin_at, checkout_at)
  select o.id, '44444444-4444-4444-4444-444444444444'::uuid, 'cccccccc-cccc-cccc-cccc-cccccccccccc', now() - interval '1 hour' + (g || ' minutes')::interval, now()
  from outlets o, generate_series(1, 3) g where o.name = 'Outlet A';
select 'U1 semua kunjungan punya nomor faktur berformat 9 digit_7 digit.4 digit: ' || (count(*) = count(*) filter (where no_faktur ~ '^[0-9]{9}_[0-9]{7}\.[0-9]{4}$')) from visits;
select 'U2 tidak ada nomor kembar: ' || (count(*) = count(distinct no_faktur)) from visits;
select 'U3 awalan cabang 0300 memakai kode cabang: ' || (count(*) = count(*) filter (where no_faktur like '100300000\_%')) from visits where cabang_id = 'cccccccc-cccc-cccc-cccc-cccccccccccc';
select 'U4 tiga kunjungan baru dapat nomor urut berikutnya tanpa lompat: ' || (count(*) = 3 and min(substr(no_faktur, 11, 7)::int) = :mx + 1 and max(substr(no_faktur, 11, 7)::int) = :mx + 3) from visits where cabang_id = 'cccccccc-cccc-cccc-cccc-cccccccccccc' and substr(no_faktur, 11, 7)::int > :mx;
select 'U5 penghitung cabang sama dengan nomor terbesar: ' || ((select faktur_seq from cabang where id = 'cccccccc-cccc-cccc-cccc-cccccccccccc') = :mx + 3);
-- cabang lain: awalan berbeda, urutan mulai dari 1
insert into cabang(id,kode,nama,alamat) values ('eeeeeeee-0000-0000-0000-00000000aaaa','5200','Sukmajaya','z');
insert into outlets(cabang_id,name,address,lat,long,kode_md,rayon) values ('eeeeeeee-0000-0000-0000-00000000aaaa','Wr Roby','x',-6.2,106.9,'5200-TMTB03',1);
insert into visits(outlet_id, frontliner_id, cabang_id, checkin_at) select id, '44444444-4444-4444-4444-444444444444', 'eeeeeeee-0000-0000-0000-00000000aaaa', now() from outlets where name = 'Wr Roby';
select 'U6 cabang baru: nomor pertama berawalan kodenya dan urutan 1: ' || (no_faktur = '105200000_0000001.1001') from visits where cabang_id = 'eeeeeeee-0000-0000-0000-00000000aaaa';
-- awalan khusus dan seri khusus per cabang
update cabang set faktur_prefix = '101178799', faktur_seri = '1002' where id = 'eeeeeeee-0000-0000-0000-00000000aaaa';
update visits set checkout_at = now() where cabang_id = 'eeeeeeee-0000-0000-0000-00000000aaaa';
insert into visits(outlet_id, frontliner_id, cabang_id, checkin_at) select id, '44444444-4444-4444-4444-444444444444', 'eeeeeeee-0000-0000-0000-00000000aaaa', now() from outlets where name = 'Wr Roby';
select 'U7 awalan dan seri khusus, urutan lanjut: ' || (no_faktur = '101178799_0000002.1002') from visits where cabang_id = 'eeeeeeee-0000-0000-0000-00000000aaaa' and checkout_at is null;
-- frontliner tidak bisa memanggil pembuat nomor langsung
set role authenticated; select set_config('request.jwt.claim.sub','44444444-4444-4444-4444-444444444444',false) \gset
select 'U8 frontliner memanggil faktur_nomor_baru langsung (harus ditolak): ' || faktur_nomor_baru('cccccccc-cccc-cccc-cccc-cccccccccccc');
reset role;
