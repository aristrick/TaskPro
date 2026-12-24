-- 39_migration.sql: grup Telegram per region (cabang yang dicover RMDM) atau per cabang. Jalankan sekali setelah 38.
create table if not exists telegram_grup (
  id uuid primary key default gen_random_uuid(),
  chat_id bigint not null unique,
  cabang_id uuid references cabang(id) on delete cascade,
  rmdm_id uuid references profiles(id) on delete cascade,
  judul text,
  check ((cabang_id is null) <> (rmdm_id is null)));
alter table telegram_grup enable row level security;
revoke all on telegram_grup from anon, authenticated;
grant all on telegram_grup to service_role;

-- Cakupan akun ATAU grup (id grup dipakai sebagai "pemilik" di /rekap dan /belum).
create or replace function telegram_cabang_saya(p_profile uuid) returns setof uuid
language sql stable security definer set search_path = public as $$
  select c.id from cabang c join profiles p on p.id = p_profile
  where p.role = 'mdm' or (p.role <> 'frontliner' and (c.id = p.cabang_id or c.mds_id = p.id or c.rmdm_id = p.id))
  union
  select c.id from telegram_grup g join cabang c on c.id = g.cabang_id or c.rmdm_id = g.rmdm_id where g.id = p_profile $$;

-- p_arg: kode cabang (mis. 0300), 'region' (RMDM sendiri), atau 'region <ID RMDM>' (MDM).
create or replace function telegram_grup_daftar(p_profile uuid, p_chat bigint, p_judul text, p_arg text) returns text
language plpgsql security definer set search_path = public as $$
declare me profiles; c cabang; r profiles; a text[] := regexp_split_to_array(btrim(coalesce(p_arg, '')), '\s+'); hasil text;
begin
  select * into me from profiles where id = p_profile;
  if me.id is null or me.role not in ('mdm', 'rmdm') then raise exception 'Akun ini tidak berwenang. Hanya RMDM atau MDM.'; end if;
  if exists (select 1 from telegram_grup where chat_id = p_chat) then raise exception 'Akun tidak bisa mendaftar ulang: grup sudah terdaftar. Ketik /lepasgrup dulu.'; end if;
  if lower(a[1]) = 'region' then
    if me.role = 'rmdm' then r := me;
    else select * into r from profiles where upper(user_id) = upper(a[2]) and role = 'rmdm'; end if;
    if r.id is null then raise exception 'ID RMDM tidak ditemukan. Contoh: /daftargrup region ID_RMDM'; end if;
    insert into telegram_grup (chat_id, rmdm_id, judul) values (p_chat, r.id, p_judul);
    hasil := 'region ' || r.nama;
  else
    select * into c from cabang where kode = a[1];
    if c.id is null then raise exception 'Kode cabang tidak ditemukan. Contoh: /daftargrup 0300 atau /daftargrup region'; end if;
    if me.role = 'rmdm' and c.rmdm_id is distinct from me.id then raise exception 'Akun Anda tidak mencover cabang ini.'; end if;
    insert into telegram_grup (chat_id, cabang_id, judul) values (p_chat, c.id, p_judul);
    hasil := 'cabang ' || c.kode || ' ' || c.nama;
  end if;
  return hasil;
end $$;

create or replace function telegram_grup_lepas(p_profile uuid, p_chat bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from telegram_grup g using profiles me where g.chat_id = p_chat and me.id = p_profile
    and (me.role = 'mdm' or (me.role = 'rmdm' and (g.rmdm_id = me.id or g.cabang_id in (select id from cabang where rmdm_id = me.id))));
  if not found then raise exception 'Akun ini tidak berwenang melepas grup, atau grup belum terdaftar.'; end if;
end $$;

-- Grup selalu menerima pengingat belum input ('report'); notifikasi lain hanya ke chat pribadi.
create or replace function notif_penerima(p_jenis text, p_cabang uuid, p_kecuali uuid) returns table (chat_id bigint)
language sql stable security definer set search_path = public as $$
  select a.chat_id from telegram_akun a join profiles p on p.id = a.profile_id
  where coalesce((a.notif ->> p_jenis)::boolean, p_jenis <> 'report') and p.id is distinct from p_kecuali
    and (case when p_jenis = 'audit' then p.role = 'mdm'
              else p.role = 'mdm' or p_cabang in (select telegram_cabang_saya(p.id)) end)
  union all
  select g.chat_id from telegram_grup g where p_jenis = 'report' and p_cabang in (select telegram_cabang_saya(g.id)) $$;

revoke execute on function telegram_grup_daftar(uuid, bigint, text, text), telegram_grup_lepas(uuid, bigint) from public, anon, authenticated;
grant execute on function telegram_grup_daftar(uuid, bigint, text, text), telegram_grup_lepas(uuid, bigint) to service_role;
notify pgrst, 'reload schema';
