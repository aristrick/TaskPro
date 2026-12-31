-- 49_migration.sql: kalender Schedule. Jadwal bisa diubah per TANGGAL (rayon diganti, kecamatan dikeluarkan) tanpa mengubah pola 4 minggu.
-- Jalankan sekali setelah 48.
create table if not exists jadwal_tanggal (
  frontliner_id    uuid not null references profiles(id) on delete cascade,
  tanggal          date not null,
  rayon            int[],                         -- kosong (null) = ikut pola 4 minggu; '{}' = tanpa rayon
  kecamatan_keluar text[] not null default '{}',
  updated_by       uuid references profiles(id) on delete set null,
  updated_at       timestamptz not null default now(),
  primary key (frontliner_id, tanggal));
alter table jadwal_tanggal enable row level security;
drop policy if exists jadwal_tanggal_read on jadwal_tanggal;
create policy jadwal_tanggal_read on jadwal_tanggal for select using (frontliner_id in (select id from profiles));
-- Tidak ada kebijakan tulis: perubahan hanya lewat jadwal_tanggal_simpan, yang memeriksa wewenang.

create or replace function jadwal_rayon(p_frontliner uuid, p_tgl date) returns int[]
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select rayon from jadwal_tanggal where frontliner_id = p_frontliner and tanggal = p_tgl),
    (select array_agg(s.rayon::int order by s.rayon) from profiles f cross join lateral schedule_posisi(f.cabang_id, p_tgl) p
       join schedule_taskforce s on s.frontliner_id = f.id and s.minggu = p.minggu and s.hari = p.hari where f.id = p_frontliner),
    '{}'::int[]) $$;

create or replace function jadwal_tanggal_simpan(p_frontliner uuid, p_tanggal date, p_rayon int[], p_keluar text[]) returns void
language plpgsql security definer set search_path = public as $$
declare f profiles; au text; k text[] := coalesce(p_keluar, '{}');
begin
  f := schedule_cek(p_frontliner);
  if p_tanggal is null or p_tanggal < (now() at time zone cabang_tz(f.cabang_id))::date then raise exception 'Tanggal yang sudah lewat tidak bisa diubah.'; end if;
  if exists (select 1 from unnest(p_rayon) x where x is null or x not between 1 and 24) then raise exception 'Rayon harus 1 sampai 24.'; end if;
  if p_rayon is null and cardinality(k) = 0 then
    delete from jadwal_tanggal where frontliner_id = p_frontliner and tanggal = p_tanggal;
  else
    insert into jadwal_tanggal (frontliner_id, tanggal, rayon, kecamatan_keluar, updated_by) values (p_frontliner, p_tanggal, p_rayon, k, auth.uid())
    on conflict (frontliner_id, tanggal) do update set rayon = excluded.rayon, kecamatan_keluar = excluded.kecamatan_keluar, updated_by = excluded.updated_by, updated_at = now();
  end if;
  select user_id into au from profiles where id = auth.uid();
  insert into audit_log (actor, actor_user_id, action, tabel, row_id, detail) values (auth.uid(), au, 'ATUR_JADWAL_TANGGAL', 'jadwal_tanggal', p_frontliner::text,
    jsonb_build_object('frontliner', f.user_id, 'tanggal', p_tanggal, 'rayon', to_jsonb(p_rayon), 'kecamatan_keluar', to_jsonb(k)));
end $$;

create or replace function jadwal_hari_ini() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare f profiles; m int; h int;
begin
  select * into f from profiles where id = auth.uid();
  if f.role is distinct from 'frontliner' then return jsonb_build_object('locked', false, 'minggu', null, 'hari', null, 'rayon', '[]'::jsonb); end if;
  select p.minggu, p.hari into m, h from schedule_posisi(f.cabang_id) p;
  return jsonb_build_object('sistem', case when cabang_sisir(f.cabang_id) then 'SISIR' else 'RAYON' end, 'locked', f.schedule_locked and not cabang_sisir(f.cabang_id), 'minggu', m, 'hari', h, 'rayon',
    to_jsonb(jadwal_rayon(f.id, (now() at time zone cabang_tz(f.cabang_id))::date)),
    'keluar', coalesce((select to_jsonb(kecamatan_keluar) from jadwal_tanggal where frontliner_id = f.id and tanggal = (now() at time zone cabang_tz(f.cabang_id))::date), '[]'::jsonb));
end $$;

create or replace function visits_cek_jadwal() returns trigger
language plpgsql security definer set search_path = public as $$
declare f profiles; o outlets; rs int[]; ada text; milik text; ray int; c outlet_clone;
begin
  select * into f from profiles where id = new.frontliner_id;
  if not coalesce(f.schedule_locked, false) or cabang_sisir(f.cabang_id) then return new; end if;
  select * into o from outlets where id = new.outlet_id;
  select * into c from outlet_clone where outlet_id = o.id and kode_md = f.user_id;
  ray := coalesce(case when c.outlet_id is not null then c.rayon end, o.rayon);
  rs := jadwal_rayon(f.id, (now() at time zone cabang_tz(f.cabang_id))::date);
  select string_agg('R' || lpad(x::text, 2, '0'), ', ' order by x) into ada from unnest(rs) x;
  if ada is null then raise exception 'Jadwal dikunci dan hari ini tidak ada jadwal kunjungan untuk Anda.'; end if;
  if not (coalesce(ray = any(rs), false) or exists (select 1 from outlet_rayon_tambahan t where t.outlet_id = o.id and t.rayon = any(rs))) then
    select string_agg('R' || lpad(r::text, 2, '0'), ', ' order by r) into milik
      from (select ray as r where ray is not null union select rayon from outlet_rayon_tambahan where outlet_id = o.id) x;
    raise exception 'Jadwal dikunci. Hari ini jadwal Anda rayon %, outlet ini rayon %.', ada, coalesce(milik, '(kosong)');
  end if;
  return new;
end $$;

create or replace function outlet_rayon_tambah(p_outlets bigint[], p_rayon int) returns int
language plpgsql security definer set search_path = public as $$
declare me profiles; o outlets; n int := 0; baru bigint[] := '{}'; au text;
begin
  select * into me from profiles where id = auth.uid();
  if me.id is null then raise exception 'Silakan login dulu.'; end if;
  if p_rayon is null or p_rayon not between 1 and 24 then raise exception 'Rayon harus 1 sampai 24.'; end if;
  if coalesce(array_length(p_outlets, 1), 0) = 0 then return 0; end if;
  if array_length(p_outlets, 1) > 200 then raise exception 'Maksimal 200 outlet sekali tambah.'; end if;
  if me.role = 'frontliner' and coalesce(me.schedule_locked, false) and not cabang_sisir(me.cabang_id) then
    if not (p_rayon = any(jadwal_rayon(me.id, (now() at time zone cabang_tz(me.cabang_id))::date))) then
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

revoke execute on function jadwal_rayon(uuid, date), jadwal_tanggal_simpan(uuid, date, int[], text[]) from public, anon, authenticated;
grant execute on function jadwal_tanggal_simpan(uuid, date, int[], text[]) to authenticated;
