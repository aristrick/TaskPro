-- 38_migration.sql: rekap per frontliner, nama cabang di /belum, notifikasi belum input penjualan (20:00, 22:00, 23:00).
-- Jalankan sekali setelah 37. Aman dijalankan ulang.
create or replace function telegram_rekap_frontliner(p_profile uuid, p_tgl date default null) returns jsonb
language sql stable security definer set search_path = public as $$
  with v as (select v.id, v.frontliner_id, v.outlet_id, coalesce(v.checkout_at, v.checkin_at) as selesai, c.nama as cabang, c.tz
             from visits v join cabang c on c.id = v.cabang_id
             where c.id in (select telegram_cabang_saya(p_profile))
               and (v.checkin_at at time zone c.tz)::date = coalesce(p_tgl, (now() at time zone c.tz)::date)),
  pr as (select v.frontliner_id, p.product as nama, count(distinct v.outlet_id) as ec, sum(s.qty) as qty, sum(s.value) as value
         from v join sales s on s.visit_id = v.id join products p on p.id = s.product_id group by 1, 2),
  f as (select f.user_id, f.nama, v.cabang, v.tz, count(*) as call,
          count(distinct v.outlet_id) filter (where exists (select 1 from sales s where s.visit_id = v.id)) as oc,
          to_char(max(v.selesai) filter (where exists (select 1 from sales s where s.visit_id = v.id)) at time zone v.tz, 'HH24:MI') as selesai,
          coalesce((select jsonb_agg(jsonb_build_object('nama', pr.nama, 'ec', pr.ec, 'qty', pr.qty, 'value', pr.value) order by pr.nama)
                    from pr where pr.frontliner_id = f.id), '[]') as produk
        from v join profiles f on f.id = v.frontliner_id group by f.id, f.user_id, f.nama, v.cabang, v.tz)
  select jsonb_build_object('tanggal', coalesce(p_tgl, (now() at time zone 'Asia/Jakarta')::date),
    'frontliner', coalesce((select jsonb_agg(to_jsonb(f) order by f.cabang, f.user_id) from f), '[]')) $$;

create or replace function telegram_belum(p_profile uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  with f as (select p.id, p.user_id, p.nama, c.nama as cabang, c.tz from profiles p join cabang c on c.id = p.cabang_id
             where p.role = 'frontliner' and c.id in (select telegram_cabang_saya(p_profile))),
  b as (select * from f where not exists (select 1 from visits v where v.frontliner_id = f.id
          and (v.checkin_at at time zone f.tz)::date = (now() at time zone f.tz)::date))
  select jsonb_build_object('total', (select count(*) from f),
    'belum', coalesce((select jsonb_agg(jsonb_build_object('user_id', user_id, 'nama', nama, 'cabang', cabang) order by cabang, user_id) from b), '[]')) $$;

-- Notifikasi "report" baru terkirim bila dinyalakan sendiri; jenis lain tetap aktif secara bawaan.
create or replace function notif_penerima(p_jenis text, p_cabang uuid, p_kecuali uuid) returns table (chat_id bigint)
language sql stable security definer set search_path = public as $$
  select a.chat_id from telegram_akun a join profiles p on p.id = a.profile_id
  where coalesce((a.notif ->> p_jenis)::boolean, p_jenis <> 'report') and p.id is distinct from p_kecuali
    and (case when p_jenis = 'audit' then p.role = 'mdm'
              else p.role = 'mdm' or p_cabang in (select telegram_cabang_saya(p.id)) end) $$;

create or replace function telegram_notif_set(p_jenis text, p_aktif boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_jenis not in ('backtrack', 'audit', 'report') then raise exception 'Jenis notifikasi tidak dikenal.'; end if;
  if p_jenis = 'audit' and (select role from profiles where id = auth.uid()) is distinct from 'mdm' then raise exception 'Jenis notifikasi ini hanya untuk MDM.'; end if;
  update telegram_akun set notif = notif || jsonb_build_object(p_jenis, p_aktif) where profile_id = auth.uid();
end $$;

-- Penanda agar tiap cabang hanya diingatkan sekali per jam jadwal.
create table if not exists notif_report_log (cabang_id uuid references cabang(id) on delete cascade, tgl date, jam int, primary key (cabang_id, tgl, jam));
alter table notif_report_log enable row level security;
revoke all on notif_report_log from anon, authenticated;

create or replace function notif_report_buat(p_kini timestamptz default now()) returns void
language plpgsql security definer set search_path = public as $$
declare c record; daftar text;
begin
  for c in select id, nama, (p_kini at time zone tz)::date as tgl, extract(hour from p_kini at time zone tz)::int as jam, tz from cabang loop
    continue when c.jam not in (20, 22, 23);
    insert into notif_report_log values (c.id, c.tgl, c.jam) on conflict do nothing;
    continue when not found;
    select string_agg('- ' || upper(c.nama || '-' || p.user_id || '-' || p.nama) || '-BELUM INPUT PENJUALAN', E'\n' order by p.user_id) into daftar
    from profiles p where p.role = 'frontliner' and p.cabang_id = c.id and not exists (
      select 1 from visits v join sales s on s.visit_id = v.id where v.frontliner_id = p.id and (v.checkin_at at time zone c.tz)::date = c.tgl);
    if daftar is not null then
      insert into notif_antrean (jenis, cabang_id, teks) values ('report', c.id, 'Belum input penjualan (' || c.jam || ':00)' || E'\n' || daftar);
    end if;
  end loop;
end $$;

revoke execute on function telegram_rekap_frontliner(uuid, date), notif_report_buat(timestamptz) from public, anon, authenticated;
grant execute on function telegram_rekap_frontliner(uuid, date), notif_report_buat(timestamptz) to service_role;
notify pgrst, 'reload schema';
