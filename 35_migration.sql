-- 35_migration.sql: Pantau > kunjungan hari ini per frontliner. Jalankan setelah 34. Aman dijalankan ulang.
-- Hak akses sama dengan checkout_atasan (boleh_checkout_atasan).
create or replace function pantau_frontliner()
returns table (id uuid, user_id text, nama text, berjalan boolean)
language sql stable security definer set search_path = public as $$
  select f.id, f.user_id::text, f.nama::text,
    exists (select 1 from visits v where v.frontliner_id = f.id and v.checkout_at is null)
  from profiles f where f.role = 'frontliner' and boleh_checkout_atasan(f.id, f.cabang_id)
  order by 4 desc, f.nama $$;

-- Kunjungan hari ini (menurut zona waktu cabang), ditambah yang belum check-out dari hari sebelumnya.
create or replace function pantau_kunjungan(p_fl uuid)
returns table (id uuid, checkin_at timestamptz, checkout_at timestamptz, tz text, outlet text, outlet_code text, checkout_oleh text)
language sql stable security definer set search_path = public as $$
  select v.id, v.checkin_at, v.checkout_at, coalesce(c.tz, 'Asia/Jakarta')::text, o.name::text, o.code::text, v.checkout_oleh
  from visits v left join cabang c on c.id = v.cabang_id left join outlets o on o.id = v.outlet_id
  where v.frontliner_id = p_fl and boleh_checkout_atasan(v.frontliner_id, v.cabang_id)
    and (v.checkout_at is null or (v.checkin_at at time zone coalesce(c.tz, 'Asia/Jakarta'))::date = (now() at time zone coalesce(c.tz, 'Asia/Jakarta'))::date)
  order by v.checkin_at $$;

revoke execute on function pantau_frontliner(), pantau_kunjungan(uuid) from public, anon;
grant execute on function pantau_frontliner(), pantau_kunjungan(uuid) to authenticated;
