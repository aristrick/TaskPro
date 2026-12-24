-- 40_migration.sql: pengingat belum input dengan jam pilihan sendiri (seperti alarm). Jalankan sekali setelah 39.
alter table telegram_akun add column if not exists jam_report time[] not null default '{20:00,22:00,23:00}';
alter table telegram_grup add column if not exists jam_report time[] not null default '{20:00,22:00,23:00}';
create table if not exists telegram_alarm_log (pemilik uuid, tgl date, jam time, primary key (pemilik, tgl, jam));
alter table telegram_alarm_log enable row level security;
revoke all on telegram_alarm_log from anon, authenticated;

create or replace function telegram_belum_input(p_profile uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  with f as (select p.id, p.user_id, p.nama, c.nama as cabang, c.tz from profiles p join cabang c on c.id = p.cabang_id
             where p.role = 'frontliner' and c.id in (select telegram_cabang_saya(p_profile))),
  b as (select * from f where not exists (select 1 from visits v join sales s on s.visit_id = v.id where v.frontliner_id = f.id
          and (v.checkin_at at time zone f.tz)::date = (now() at time zone f.tz)::date))
  select jsonb_build_object('total', (select count(*) from f),
    'belum', coalesce((select jsonb_agg(jsonb_build_object('user_id', user_id, 'nama', nama, 'cabang', cabang) order by cabang, user_id) from b), '[]')) $$;

-- Alarm yang jatuh tempo (toleransi 15 menit bila penjadwal terlambat); tiap jam hanya sekali per hari.
create or replace function telegram_alarm_ambil(p_kini timestamptz default now()) returns table (chat_id bigint, pemilik uuid, label text, jam time)
language sql security definer set search_path = public as $$
  with x as (
    select a.chat_id, a.profile_id as pemilik, p.user_id as label, a.jam_report from telegram_akun a join profiles p on p.id = a.profile_id
      where coalesce((a.notif ->> 'report')::boolean, false)
    union all
    select g.chat_id, g.id, coalesce(c.kode || '-' || c.nama, r.user_id), g.jam_report from telegram_grup g
      left join cabang c on c.id = g.cabang_id left join profiles r on r.id = g.rmdm_id),
  y as (select x.chat_id, x.pemilik, x.label, t.jam, p_kini at time zone coalesce(
          (select min(tz) from cabang where id in (select telegram_cabang_saya(x.pemilik))), 'Asia/Jakarta') as lokal
        from x cross join unnest(x.jam_report) as t(jam)),
  z as (select * from y where lokal::time >= jam and lokal::time - jam < interval '15 minutes'),
  baru as (insert into telegram_alarm_log select z.pemilik, z.lokal::date, z.jam from z on conflict do nothing returning pemilik, jam)
  select z.chat_id, z.pemilik, z.label, z.jam from z join baru b on b.pemilik = z.pemilik and b.jam = z.jam $$;

-- Atur jam: di chat pribadi milik akun sendiri (sekaligus menyalakan), di grup hanya RMDM atau MDM.
create or replace function telegram_alarm_set(p_profile uuid, p_chat bigint, p_jam time[]) returns void
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from telegram_grup where chat_id = p_chat) then
    update telegram_grup g set jam_report = p_jam from profiles me where g.chat_id = p_chat and me.id = p_profile
      and (me.role = 'mdm' or (me.role = 'rmdm' and (g.rmdm_id = me.id or g.cabang_id in (select id from cabang where rmdm_id = me.id))));
    if not found then raise exception 'Akun ini tidak berwenang. Hanya RMDM atau MDM.'; end if;
  else
    update telegram_akun set jam_report = p_jam, notif = notif || '{"report": true}' where chat_id = p_chat and profile_id = p_profile;
  end if;
end $$;

drop function if exists notif_report_buat(timestamptz);
delete from notif_antrean where jenis = 'report';

revoke execute on function telegram_belum_input(uuid), telegram_alarm_ambil(timestamptz), telegram_alarm_set(uuid, bigint, time[]) from public, anon, authenticated;
grant execute on function telegram_belum_input(uuid), telegram_alarm_ambil(timestamptz), telegram_alarm_set(uuid, bigint, time[]) to service_role;
notify pgrst, 'reload schema';
