-- 34_migration.sql: check-out oleh atasan (frontliner lupa check-out dan sudah jauh dari outlet).
-- Jalankan sekali di Supabase > SQL Editor. Aman dijalankan ulang.
-- Berwenang: TL/Kormot (hanya bawahannya), MDS/RMDM (cabang wewenangnya), MDM (semua).
-- Tanpa cek radius dan tanpa batas minimal check-out. Jam check-out = waktu server saat atasan menekan tombol.

-- Sengaja TANPA foreign key ke profiles: relasi kedua visits->profiles membuat embed "fl:profiles(...)" di aplikasi ambigu.
alter table visits add column if not exists checkout_oleh text;    -- User ID atasan; null = check-out oleh frontliner sendiri
alter table visits add column if not exists checkout_alasan text;

create or replace function boleh_checkout_atasan(p_fl uuid, p_cabang uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select case
      when me.role = 'mdm' then true
      when me.role in ('mds','rmdm') then p_cabang in (select my_cabang_ids())
      when me.role in ('tl','kormot') then exists (select 1 from profiles f where f.id = p_fl and f.atasan_id = me.id)
      else false end
    from profiles me where me.id = auth.uid()), false) $$;

create or replace function kunjungan_berjalan()
returns table (id uuid, checkin_at timestamptz, tz text, fl_user_id text, fl_nama text, outlet text, outlet_code text)
language sql stable security definer set search_path = public as $$
  select v.id, v.checkin_at, c.tz::text, f.user_id::text, f.nama::text, o.name::text, o.code::text
  from visits v join profiles f on f.id = v.frontliner_id left join cabang c on c.id = v.cabang_id left join outlets o on o.id = v.outlet_id
  where v.checkout_at is null and boleh_checkout_atasan(v.frontliner_id, v.cabang_id)
  order by v.checkin_at $$;

create or replace function checkout_atasan(p_visit uuid, p_alasan text) returns void
language plpgsql security definer set search_path = public as $$
declare v visits; au text; fl text;
begin
  select * into v from visits where id = p_visit for update;
  if not found or not boleh_checkout_atasan(v.frontliner_id, v.cabang_id) then raise exception 'Kunjungan tidak ditemukan atau bukan wewenang Anda.'; end if;
  if v.checkout_at is not null then raise exception 'Kunjungan ini sudah check-out.'; end if;
  if p_alasan is null or length(trim(p_alasan)) < 3 then raise exception 'Alasan wajib diisi (minimal 3 huruf).'; end if;
  select user_id into au from profiles where id = auth.uid();
  select user_id into fl from profiles where id = v.frontliner_id;
  update visits set checkout_at = now(), effective = exists (select 1 from sales where visit_id = v.id),
    checkout_oleh = au, checkout_alasan = trim(p_alasan) where id = v.id;
  insert into audit_log (actor, actor_user_id, action, tabel, row_id, detail) values (auth.uid(), au, 'CHECKOUT_ATASAN', 'visits', v.id::text,
    jsonb_build_object('frontliner', fl, 'checkin', v.checkin_at, 'checkout', now(), 'alasan', trim(p_alasan)));
end $$;

revoke execute on function boleh_checkout_atasan(uuid, uuid) from public, anon, authenticated;
revoke execute on function kunjungan_berjalan(), checkout_atasan(uuid, text) from public, anon;
grant execute on function kunjungan_berjalan(), checkout_atasan(uuid, text) to authenticated;
