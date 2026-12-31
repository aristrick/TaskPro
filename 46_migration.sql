-- 46_migration.sql: sistem kunjungan per cabang, RAYON (bawaan) atau SISIR. Jalankan sekali setelah 45.
-- SISIR: frontliner tidak memilih rayon, semua outlet Kode MD-nya tampil (terdekat dulu), dan kunci jadwal tidak berlaku.
-- Data rayon, jadwal, dan status kunci TIDAK dihapus, jadi cabang bisa kembali ke RAYON kapan saja.

alter table cabang add column if not exists sistem_kunjungan text not null default 'RAYON' check (sistem_kunjungan in ('RAYON', 'SISIR'));
-- Pencatat outlet hasil tagging. Hanya berlaku untuk outlet yang dibuat setelah migrasi ini.
alter table outlets alter column created_by set default auth.uid();
create index if not exists outlets_tagging_idx on outlets (created_by, created_at);

create or replace function cabang_sisir(p_cabang uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select sistem_kunjungan = 'SISIR' from cabang where id = p_cabang), false) $$;

-- Khusus MDM. p_cabang kosong = semua cabang.
create or replace function sistem_kunjungan_set(p_cabang uuid, p_sistem text) returns int
language plpgsql security definer set search_path = public as $$
declare au text; n int;
begin
  if (select role from profiles where id = auth.uid()) is distinct from 'mdm' then raise exception 'Hanya MDM yang dapat mengganti sistem kunjungan.'; end if;
  if p_sistem is null or p_sistem not in ('RAYON', 'SISIR') then raise exception 'Sistem harus RAYON atau SISIR.'; end if;
  update cabang set sistem_kunjungan = p_sistem where (p_cabang is null or id = p_cabang) and sistem_kunjungan <> p_sistem;
  get diagnostics n = row_count;
  select user_id into au from profiles where id = auth.uid();
  insert into audit_log (actor, actor_user_id, action, tabel, row_id, detail) values (auth.uid(), au, 'ATUR_SISTEM_KUNJUNGAN', 'cabang',
    coalesce(p_cabang::text, 'SEMUA'), jsonb_build_object('sistem', p_sistem, 'cabang_berubah', n));
  return n;
end $$;

create or replace function jadwal_hari_ini() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare f profiles; m int; h int;
begin
  select * into f from profiles where id = auth.uid();
  if f.role is distinct from 'frontliner' then return jsonb_build_object('locked', false, 'minggu', null, 'hari', null, 'rayon', '[]'::jsonb); end if;
  if cabang_sisir(f.cabang_id) then return jsonb_build_object('sistem', 'SISIR', 'locked', false, 'minggu', null, 'hari', null, 'rayon', '[]'::jsonb); end if;
  select p.minggu, p.hari into m, h from schedule_posisi(f.cabang_id) p;
  return jsonb_build_object('locked', f.schedule_locked, 'minggu', m, 'hari', h, 'rayon',
    coalesce((select jsonb_agg(rayon order by rayon) from schedule_taskforce where frontliner_id = f.id and minggu = m and hari = h), '[]'::jsonb));
end $$;

create or replace function visits_cek_jadwal() returns trigger
language plpgsql security definer set search_path = public as $$
declare f profiles; o outlets; m int; h int; ada text; milik text; ray int; c outlet_clone;
begin
  select * into f from profiles where id = new.frontliner_id;
  if not coalesce(f.schedule_locked, false) or cabang_sisir(f.cabang_id) then return new; end if;
  select * into o from outlets where id = new.outlet_id;
  select * into c from outlet_clone where outlet_id = o.id and kode_md = f.user_id;
  ray := coalesce(case when c.outlet_id is not null then c.rayon end, o.rayon);
  select p.minggu, p.hari into m, h from schedule_posisi(f.cabang_id) p;
  select string_agg('R' || lpad(rayon::text, 2, '0'), ', ' order by rayon) into ada from schedule_taskforce where frontliner_id = f.id and minggu = m and hari = h;
  if ada is null then raise exception 'Jadwal dikunci dan hari ini tidak ada jadwal kunjungan untuk Anda.'; end if;
  if not exists (select 1 from schedule_taskforce s where s.frontliner_id = f.id and s.minggu = m and s.hari = h
      and (s.rayon = ray or exists (select 1 from outlet_rayon_tambahan t where t.outlet_id = o.id and t.rayon = s.rayon))) then
    select string_agg('R' || lpad(r::text, 2, '0'), ', ' order by r) into milik
      from (select ray as r where ray is not null union select rayon from outlet_rayon_tambahan where outlet_id = o.id) x;
    raise exception 'Jadwal dikunci. Hari ini jadwal Anda rayon %, outlet ini rayon %.', ada, coalesce(milik, '(kosong)');
  end if;
  return new;
end $$;

create or replace function outlets_cek_kunci_rayon() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.rayon is distinct from old.rayon and exists (select 1 from profiles where id = auth.uid() and role = 'frontliner' and schedule_locked and not cabang_sisir(cabang_id)) then
    raise exception 'Jadwal dikunci. Rayon outlet hanya bisa diubah oleh admin.';
  end if;
  return new;
end $$;

revoke execute on function cabang_sisir(uuid), sistem_kunjungan_set(uuid, text) from public, anon;
grant execute on function cabang_sisir(uuid), sistem_kunjungan_set(uuid, text) to authenticated;
