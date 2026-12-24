-- 37_migration.sql: Bot Telegram (tabel akun, kode, antrean, fungsi bot, pemicu notifikasi).
-- Jalankan sekali di Supabase > SQL Editor setelah 36. Aman dijalankan ulang. Hanya menambah objek baru.

create table if not exists telegram_akun (
  profile_id uuid primary key references profiles(id) on delete cascade,
  chat_id bigint not null unique,
  tg_username text,
  notif jsonb not null default '{}',
  created_at timestamptz not null default now());

create table if not exists telegram_kode (
  kode text primary key,
  profile_id uuid not null references profiles(id) on delete cascade,
  jenis text not null check (jenis in ('bot', 'app')),
  chat_id bigint, tg_username text,
  berlaku_sampai timestamptz not null default now() + interval '10 minutes');

create table if not exists notif_antrean (
  id bigint generated always as identity primary key,
  jenis text not null, cabang_id uuid, kecuali uuid, teks text not null,
  at timestamptz not null default now(),
  diklaim_at timestamptz, percobaan int not null default 0, terkirim_at timestamptz);
alter table notif_antrean add column if not exists terkirim_ke bigint[] not null default '{}';

alter table telegram_akun enable row level security;
alter table telegram_kode enable row level security;
alter table notif_antrean enable row level security;
revoke all on telegram_akun, telegram_kode, notif_antrean from anon, authenticated;
grant select on telegram_akun to authenticated;
grant all on telegram_akun, telegram_kode, notif_antrean to service_role;
drop policy if exists tg_akun_sendiri on telegram_akun;
create policy tg_akun_sendiri on telegram_akun for select using (profile_id = (select auth.uid()));

-- ===== pendaftaran =====
create or replace function telegram_tautkan(p_profile uuid, p_chat bigint, p_username text) returns void
language plpgsql security definer set search_path = public as $$
declare n jsonb;
begin
  select notif into n from telegram_akun where profile_id = p_profile;
  delete from telegram_akun where chat_id = p_chat or profile_id = p_profile;
  insert into telegram_akun (profile_id, chat_id, tg_username, notif) values (p_profile, p_chat, p_username, coalesce(n, '{}'));
end $$;

-- /daftar <ID>: kode 6 angka, hanya sah bila dimasukkan oleh pemilik ID yang sedang login.
create or replace function telegram_bot_daftar(p_user_id text, p_chat bigint, p_username text) returns text
language plpgsql security definer set search_path = public as $$
declare p profiles; k text;
begin
  select * into p from profiles where upper(user_id) = upper(btrim(p_user_id));
  if p.id is null then raise exception 'ID tidak ditemukan.'; end if;
  if p.role = 'frontliner' then raise exception 'Akun frontliner belum didukung.'; end if;
  delete from telegram_kode where berlaku_sampai < now() or (jenis = 'bot' and chat_id = p_chat);
  loop
    k := lpad(floor(random() * 1000000)::int::text, 6, '0');
    insert into telegram_kode (kode, profile_id, jenis, chat_id, tg_username) values (k, p.id, 'bot', p_chat, p_username) on conflict do nothing;
    exit when found;
  end loop;
  return k;
end $$;

create or replace function telegram_hubungkan(p_kode text) returns boolean
language plpgsql security definer set search_path = public as $$
declare r telegram_kode;
begin
  delete from telegram_kode where kode = btrim(p_kode) and jenis = 'bot' and profile_id = auth.uid() and berlaku_sampai > now() returning * into r;
  if r.kode is null then raise exception 'Kode salah atau sudah kedaluwarsa.'; end if;
  perform telegram_tautkan(r.profile_id, r.chat_id, r.tg_username);
  return true;
end $$;

-- Tombol "Hubungkan Telegram": kode untuk tautan t.me/<bot>?start=<kode>.
create or replace function telegram_kode_buat() returns text
language plpgsql security definer set search_path = public as $$
declare p profiles; k text := substr(replace(gen_random_uuid()::text, '-', ''), 1, 16);
begin
  select * into p from profiles where id = auth.uid();
  if p.id is null or p.role = 'frontliner' then raise exception 'Akun ini belum didukung.'; end if;
  delete from telegram_kode where berlaku_sampai < now() or (jenis = 'app' and profile_id = p.id);
  insert into telegram_kode (kode, profile_id, jenis) values (k, p.id, 'app');
  return k;
end $$;

create or replace function telegram_bot_start(p_kode text, p_chat bigint, p_username text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r telegram_kode;
begin
  delete from telegram_kode where kode = p_kode and jenis = 'app' and berlaku_sampai > now() returning * into r;
  if r.kode is null then raise exception 'Tautan tidak berlaku atau sudah dipakai.'; end if;
  perform telegram_tautkan(r.profile_id, p_chat, p_username);
  return (select jsonb_build_object('user_id', user_id, 'nama', nama, 'role', role) from profiles where id = r.profile_id);
end $$;

create or replace function telegram_putus() returns void language sql security definer set search_path = public
as $$ delete from telegram_akun where profile_id = auth.uid() $$;

create or replace function telegram_notif_set(p_jenis text, p_aktif boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_jenis not in ('backtrack', 'audit') then raise exception 'Jenis notifikasi tidak dikenal.'; end if;
  if p_jenis = 'audit' and (select role from profiles where id = auth.uid()) is distinct from 'mdm' then raise exception 'Jenis notifikasi ini hanya untuk MDM.'; end if;
  update telegram_akun set notif = notif || jsonb_build_object(p_jenis, p_aktif) where profile_id = auth.uid();
end $$;

-- ===== wewenang, penerima, antrean =====
create or replace function telegram_cabang_saya(p_profile uuid) returns setof uuid
language sql stable security definer set search_path = public as $$
  select c.id from cabang c join profiles p on p.id = p_profile
  where p.role = 'mdm' or (p.role <> 'frontliner' and (c.id = p.cabang_id or c.mds_id = p.id or c.rmdm_id = p.id)) $$;

create or replace function notif_penerima(p_jenis text, p_cabang uuid, p_kecuali uuid) returns table (chat_id bigint)
language sql stable security definer set search_path = public as $$
  select a.chat_id from telegram_akun a join profiles p on p.id = a.profile_id
  where coalesce((a.notif ->> p_jenis)::boolean, true) and p.id is distinct from p_kecuali
    and (case when p_jenis = 'audit' then p.role = 'mdm'
              else p.role = 'mdm' or p_cabang in (select telegram_cabang_saya(p.id)) end) $$;

-- Baris yang diambil diklaim 2 menit; tiap baris dicoba paling banyak 5 kali.
create or replace function notif_ambil(p_n int) returns table (id bigint, jenis text, cabang_id uuid, kecuali uuid, teks text)
language sql security definer set search_path = public as $$
  update notif_antrean n set diklaim_at = now(), percobaan = n.percobaan + 1
  where n.id in (select q.id from notif_antrean q
    where q.terkirim_at is null and q.percobaan < 5 and (q.diklaim_at is null or q.diklaim_at < now() - interval '2 minutes')
    order by q.id limit p_n for update skip locked)
  returning n.id, n.jenis, n.cabang_id, n.kecuali, n.teks $$;

-- ===== pemicu (kesalahan ditelan: notifikasi tidak boleh menggagalkan aksi utama) =====
create or replace function notif_backtrack() returns trigger
language plpgsql security definer set search_path = public as $$
declare t text[] := '{}';
begin
  begin
    if tg_op = 'UPDATE' and row(new.toko_ada, new.penjualan_sesuai, new.jam_kunjungan, new.on_rayon, new.kunjungan_manual, new.pv_satu)
       is not distinct from row(old.toko_ada, old.penjualan_sesuai, old.jam_kunjungan, old.on_rayon, old.kunjungan_manual, old.pv_satu) then return new; end if;
    if not new.toko_ada then t := t || 'toko tidak ada'::text; end if;
    if not new.penjualan_sesuai then t := t || 'penjualan tidak sesuai'::text; end if;
    if new.jam_kunjungan ->> 'status' = 'TS' then t := t || 'TS Jam kunjungan'::text; end if;
    if new.on_rayon ->> 'status' = 'TS' then t := t || 'TS On Rayon'::text; end if;
    if new.kunjungan_manual ->> 'status' = 'TS' then t := t || 'TS Kunjungan manual'::text; end if;
    if new.pv_satu ->> 'status' = 'TS' then t := t || 'TS PV satu'::text; end if;
    if cardinality(t) > 0 then
      insert into notif_antrean (jenis, cabang_id, kecuali, teks) values ('backtrack', new.cabang_id, new.oleh_id,
        concat_ws(E'\n', 'Temuan Back Tracking',
          'Toko: ' || concat_ws(' ', new.outlet_nama, '(' || new.outlet_kode || ')'),
          'Frontliner: ' || new.frontliner_nama,
          'Tanggal kunjungan: ' || to_char(new.visit_date, 'DD-MM-YYYY'),
          'Temuan: ' || array_to_string(t, ', '),
          'Diisi oleh: ' || new.oleh_nama));
    end if;
  exception when others then raise warning 'notif_backtrack: %', sqlerrm;
  end;
  return new;
end $$;
drop trigger if exists notif_backtrack on backtrack_konfirmasi;
create trigger notif_backtrack after insert or update on backtrack_konfirmasi for each row execute function notif_backtrack();

create or replace function notif_audit() returns trigger
language plpgsql security definer set search_path = public as $$
declare judul text;
begin
  begin
    judul := case new.action
      when 'EDIT_PENJUALAN' then 'Penjualan diedit' when 'HAPUS_PENJUALAN' then 'Penjualan dihapus'
      when 'HAPUS_KUNJUNGAN' then 'Kunjungan dihapus' when 'HAPUS_MASSAL_OUTLET' then 'Outlet dihapus massal'
      when 'BUAT_AKUN' then 'Akun dibuat' when 'HAPUS_AKUN' then 'Akun dihapus'
      when 'LOGOUT_PAKSA' then 'Logout paksa' when 'UBAH_CABANG_MDS' then 'Cabang MDS diubah' end;
    if judul is not null then
      insert into notif_antrean (jenis, kecuali, teks) values ('audit', new.actor,
        concat_ws(E'\n', judul, 'Oleh: ' || new.actor_user_id, 'Sasaran: ' || case when new.action in ('EDIT_PENJUALAN', 'HAPUS_PENJUALAN', 'HAPUS_KUNJUNGAN') then null else new.row_id end));
    end if;
  exception when others then raise warning 'notif_audit: %', sqlerrm;
  end;
  return new;
end $$;
drop trigger if exists notif_audit on audit_log;
create trigger notif_audit after insert on audit_log for each row execute function notif_audit();

-- ===== /rekap dan /belum: tanggal menurut zona waktu tiap cabang =====
create or replace function telegram_rekap(p_profile uuid, p_tgl date default null) returns jsonb
language sql stable security definer set search_path = public as $$
  with c as (select id, kode, nama, tz, coalesce(p_tgl, (now() at time zone tz)::date) as d from cabang
             where id in (select telegram_cabang_saya(p_profile))),
  r as (select c.kode, c.nama, count(v.id) as kunjungan, count(v.id) filter (where v.effective) as efektif,
          count(distinct v.frontliner_id) as frontliner,
          coalesce(sum((select sum(s.value) from sales s where s.visit_id = v.id)), 0) as nilai
        from c left join visits v on v.cabang_id = c.id
          and v.checkin_at >= (c.d::timestamp at time zone c.tz) and v.checkin_at < ((c.d + 1)::timestamp at time zone c.tz)
        group by c.id, c.kode, c.nama)
  select jsonb_build_object('tanggal', coalesce(p_tgl, (now() at time zone 'Asia/Jakarta')::date),
    'cabang', coalesce((select jsonb_agg(to_jsonb(r) order by r.kode) from r), '[]')) $$;

create or replace function telegram_belum(p_profile uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  with f as (select p.id, p.user_id, p.nama, c.kode, c.tz from profiles p join cabang c on c.id = p.cabang_id
             where p.role = 'frontliner' and c.id in (select telegram_cabang_saya(p_profile))),
  b as (select * from f where not exists (select 1 from visits v where v.frontliner_id = f.id
          and (v.checkin_at at time zone f.tz)::date = (now() at time zone f.tz)::date))
  select jsonb_build_object('total', (select count(*) from f),
    'belum', coalesce((select jsonb_agg(jsonb_build_object('user_id', user_id, 'nama', nama, 'cabang', kode) order by user_id) from b), '[]')) $$;

-- ===== hak eksekusi =====
revoke execute on function telegram_tautkan(uuid, bigint, text), telegram_bot_daftar(text, bigint, text), telegram_bot_start(text, bigint, text),
  telegram_cabang_saya(uuid), notif_penerima(text, uuid, uuid), notif_ambil(int), telegram_rekap(uuid, date), telegram_belum(uuid),
  notif_backtrack(), notif_audit() from public, anon, authenticated;
grant execute on function telegram_tautkan(uuid, bigint, text), telegram_bot_daftar(text, bigint, text), telegram_bot_start(text, bigint, text),
  telegram_cabang_saya(uuid), notif_penerima(text, uuid, uuid), notif_ambil(int), telegram_rekap(uuid, date), telegram_belum(uuid) to service_role;
revoke execute on function telegram_hubungkan(text), telegram_kode_buat(), telegram_putus(), telegram_notif_set(text, boolean) from public, anon;
grant execute on function telegram_hubungkan(text), telegram_kode_buat(), telegram_putus(), telegram_notif_set(text, boolean) to authenticated;

notify pgrst, 'reload schema';   -- agar API Supabase langsung mengenali tabel dan fungsi baru
