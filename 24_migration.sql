-- 24_migration.sql: Outlet ganda antar rayon (satu outlet boleh masuk ke lebih dari satu rayon).
-- Jalankan sekali di Supabase > SQL Editor, SETELAH 19_migration.sql. Aman dijalankan ulang.
--
-- Hanya MENAMBAH: 1 tabel baru, 2 fungsi baru, dan 1 indeks. Tidak ada data lama yang diubah atau dihapus.
-- Satu-satunya yang DIGANTI adalah fungsi pemicu visits_cek_jadwal (dari migrasi 19), supaya check-in di outlet ganda
-- diterima untuk frontliner yang jadwalnya dikunci. Perilaku untuk outlet biasa (satu rayon) sama persis seperti sebelumnya.
--
-- Mengapa tabel tambahan, bukan baris outlet yang digandakan:
--   * Outlet ID unik (outlets_ext_id_uq), dan seluruh riwayat kunjungan, penjualan, serta stok menempel pada SATU baris outlet.
--     Jika dibuat dua baris, riwayatnya terpecah dan Outlet ID harus berbeda.
--   * Jadi outlets.rayon tetap menjadi "rayon utama", dan rayon lainnya dicatat di outlet_rayon_tambahan.
--     Outlet tampil di semua rayonnya (rayon utama + tambahan) dengan satu riwayat penjualan yang sama.
--
-- Wewenang (dijaga di database, bukan hanya di layar):
--   * MDM: semua outlet. RMDM dan MDS: outlet di cabang yang menjadi wewenangnya.
--   * Frontliner: hanya outlet milik Kode MD-nya. Jika jadwalnya dikunci, hanya boleh menambah ke rayon jadwal HARI INI.
--     Frontliner hanya boleh melepas rayon tambahan yang ia buat sendiri (yang dibuat admin hanya bisa dilepas admin).
--   * Perubahan tercatat di audit_log (OUTLET_RAYON_TAMBAH dan OUTLET_RAYON_LEPAS).

create table if not exists outlet_rayon_tambahan (
  outlet_id  bigint   not null references outlets(id) on delete cascade,
  rayon      smallint not null check (rayon between 1 and 24),
  created_by uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (outlet_id, rayon));
create index if not exists outlet_rayon_tambahan_rayon_idx on outlet_rayon_tambahan (rayon);

alter table outlet_rayon_tambahan enable row level security;
-- Baca: siapa pun yang boleh membaca outlet itu (kebijakan outlets_read berlaku di dalam subquery ini).
-- Tidak ada kebijakan tulis: perubahan hanya lewat fungsi di bawah, yang memeriksa wewenang.
drop policy if exists ort_read on outlet_rayon_tambahan;
create policy ort_read on outlet_rayon_tambahan for select using (exists (select 1 from outlets o where o.id = outlet_rayon_tambahan.outlet_id));

-- Tambah rayon tambahan untuk beberapa outlet sekaligus (maksimal 200). Mengembalikan jumlah yang benar-benar ditambahkan.
-- Dilewati tanpa error: outlet yang tidak aktif, yang rayon utamanya sudah sama, atau yang sudah punya rayon tambahan itu.
create or replace function outlet_rayon_tambah(p_outlets bigint[], p_rayon int) returns int
language plpgsql security definer set search_path = public as $$
declare me profiles; o outlets; n int := 0; m int; h int; baru bigint[] := '{}'; au text;
begin
  select * into me from profiles where id = auth.uid();
  if me.id is null then raise exception 'Silakan login dulu.'; end if;
  if p_rayon is null or p_rayon not between 1 and 24 then raise exception 'Rayon harus 1 sampai 24.'; end if;
  if coalesce(array_length(p_outlets, 1), 0) = 0 then return 0; end if;
  if array_length(p_outlets, 1) > 200 then raise exception 'Maksimal 200 outlet sekali tambah.'; end if;
  if me.role = 'frontliner' and coalesce(me.schedule_locked, false) then
    select p.minggu, p.hari into m, h from schedule_posisi(me.cabang_id) p;
    if not exists (select 1 from schedule_taskforce where frontliner_id = me.id and minggu = m and hari = h and rayon = p_rayon) then
      raise exception 'Jadwal dikunci. Outlet hanya bisa ditambahkan ke rayon jadwal hari ini.';
    end if;
  end if;
  for o in select * from outlets where id = any(p_outlets) order by id loop
    if me.role = 'mdm' then null;
    elsif me.role in ('rmdm', 'mds') and o.cabang_id in (select my_cabang_ids()) then null;
    elsif me.role = 'frontliner' and o.kode_md = me.user_id then null;
    else raise exception 'Anda tidak berwenang atas outlet %.', o.name; end if;
    continue when o.status is distinct from 'AKTIF' or o.rayon is not distinct from p_rayon;
    insert into outlet_rayon_tambahan (outlet_id, rayon, created_by) values (o.id, p_rayon, me.id) on conflict do nothing;
    if found then n := n + 1; baru := baru || o.id; end if;
  end loop;
  if n > 0 then
    au := me.user_id;
    insert into audit_log (actor, actor_user_id, action, tabel, row_id, detail) values (auth.uid(), au, 'OUTLET_RAYON_TAMBAH', 'outlet_rayon_tambahan', p_rayon::text,
      jsonb_build_object('rayon', p_rayon, 'jumlah', n, 'outlet_id', to_jsonb(baru)));
  end if;
  return n;
end $$;

-- Lepas rayon tambahan dari beberapa outlet. Rayon utama (outlets.rayon) tidak bisa dilepas lewat fungsi ini.
-- Mengembalikan jumlah yang terlepas. Frontliner hanya bisa melepas yang ia tambahkan sendiri.
create or replace function outlet_rayon_lepas(p_outlets bigint[], p_rayon int) returns int
language plpgsql security definer set search_path = public as $$
declare me profiles; o outlets; n int := 0; lepas bigint[] := '{}'; au text;
begin
  select * into me from profiles where id = auth.uid();
  if me.id is null then raise exception 'Silakan login dulu.'; end if;
  if p_rayon is null or p_rayon not between 1 and 24 then raise exception 'Rayon harus 1 sampai 24.'; end if;
  if coalesce(array_length(p_outlets, 1), 0) = 0 then return 0; end if;
  if array_length(p_outlets, 1) > 200 then raise exception 'Maksimal 200 outlet sekali lepas.'; end if;
  for o in select * from outlets where id = any(p_outlets) order by id loop
    if me.role = 'mdm' then null;
    elsif me.role in ('rmdm', 'mds') and o.cabang_id in (select my_cabang_ids()) then null;
    elsif me.role = 'frontliner' and o.kode_md = me.user_id then null;
    else raise exception 'Anda tidak berwenang atas outlet %.', o.name; end if;
    delete from outlet_rayon_tambahan t where t.outlet_id = o.id and t.rayon = p_rayon
      and (me.role <> 'frontliner' or t.created_by = me.id);
    if found then n := n + 1; lepas := lepas || o.id; end if;
  end loop;
  if n > 0 then
    au := me.user_id;
    insert into audit_log (actor, actor_user_id, action, tabel, row_id, detail) values (auth.uid(), au, 'OUTLET_RAYON_LEPAS', 'outlet_rayon_tambahan', p_rayon::text,
      jsonb_build_object('rayon', p_rayon, 'jumlah', n, 'outlet_id', to_jsonb(lepas)));
  end if;
  return n;
end $$;

-- Penjaga check-in untuk jadwal terkunci (menggantikan versi migrasi 19): outlet diterima jika rayon utamanya
-- ATAU salah satu rayon tambahannya termasuk rayon jadwal hari ini. Pesan penolakan menyebut semua rayon outlet itu.
create or replace function visits_cek_jadwal() returns trigger
language plpgsql security definer set search_path = public as $$
declare f profiles; o outlets; m int; h int; ada text; milik text;
begin
  select * into f from profiles where id = new.frontliner_id;
  if not coalesce(f.schedule_locked, false) then return new; end if;
  select * into o from outlets where id = new.outlet_id;
  select p.minggu, p.hari into m, h from schedule_posisi(f.cabang_id) p;
  select string_agg('R' || lpad(rayon::text, 2, '0'), ', ' order by rayon) into ada from schedule_taskforce where frontliner_id = f.id and minggu = m and hari = h;
  if ada is null then raise exception 'Jadwal dikunci dan hari ini tidak ada jadwal kunjungan untuk Anda.'; end if;
  if not exists (select 1 from schedule_taskforce s where s.frontliner_id = f.id and s.minggu = m and s.hari = h
      and (s.rayon = o.rayon or exists (select 1 from outlet_rayon_tambahan t where t.outlet_id = o.id and t.rayon = s.rayon))) then
    select string_agg('R' || lpad(r::text, 2, '0'), ', ' order by r) into milik
      from (select o.rayon as r where o.rayon is not null union select rayon from outlet_rayon_tambahan where outlet_id = o.id) x;
    raise exception 'Jadwal dikunci. Hari ini jadwal Anda rayon %, outlet ini rayon %.', ada, coalesce(milik, '(kosong)');
  end if;
  return new;
end $$;

revoke execute on function outlet_rayon_tambah(bigint[], int), outlet_rayon_lepas(bigint[], int) from public, anon;
grant execute on function outlet_rayon_tambah(bigint[], int), outlet_rayon_lepas(bigint[], int) to authenticated;
-- visits_cek_jadwal tetap fungsi internal (pemicu): izin eksekusinya tidak berubah dari migrasi 19.
