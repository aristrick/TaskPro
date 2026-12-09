-- Migrasi 25: nomor faktur berurutan dan tidak pernah kembar.
-- Format (mengikuti faktur Fastrata): 101178799_0007602.1001
--   <9 digit awalan cabang>_<7 digit urutan>.<4 digit seri>
-- Awalan bawaan = '10' + kode cabang 4 digit + '000' (mis. cabang 5200 -> 105200000), jadi tiap cabang punya awalan sendiri.
-- Urutan naik 1 per kunjungan baru di cabang itu. Dibuat di database saat check-in, jadi dua frontliner yang check-in
-- bersamaan tidak akan pernah mendapat nomor yang sama, dan nomornya sudah ada di HP sebelum check-out (aman saat sinyal lemah).
-- Aman dijalankan sekali. Tidak mengubah penjualan; kunjungan lama diberi nomor menurut urutan waktu check-in.

alter table cabang add column if not exists faktur_seq bigint not null default 0;                -- counter terakhir yang dipakai
alter table cabang add column if not exists faktur_prefix text check (faktur_prefix is null or faktur_prefix ~ '^[0-9]{9}$');   -- kosong = bawaan
alter table cabang add column if not exists faktur_seri text not null default '1001' check (faktur_seri ~ '^[0-9]{4}$');
alter table visits add column if not exists no_faktur text;

create or replace function faktur_nomor_baru(p_cabang uuid) returns text
language plpgsql security definer set search_path = public as $$
declare c cabang; n bigint;
begin
  -- UPDATE mengunci baris cabang: nomor diberikan satu per satu, tanpa kembar walau check-in bersamaan
  update cabang set faktur_seq = faktur_seq + 1 where id = p_cabang returning * into c;
  if not found then raise exception 'Cabang tidak ditemukan'; end if;
  n := c.faktur_seq;
  return coalesce(c.faktur_prefix, '10' || c.kode || '000') || '_' || lpad(n::text, 7, '0') || '.' || c.faktur_seri;
end $$;
revoke execute on function faktur_nomor_baru(uuid) from public, anon, authenticated;

create or replace function visits_set_faktur() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.no_faktur is null then new.no_faktur := faktur_nomor_baru(new.cabang_id); end if;
  return new;
end $$;
revoke execute on function visits_set_faktur() from public, anon, authenticated;
drop trigger if exists trg_visits_faktur on visits;
create trigger trg_visits_faktur before insert on visits for each row execute function visits_set_faktur();

-- Kunjungan lama: nomor berurutan per cabang menurut waktu check-in (pemicu pengguna dimatikan sebentar agar tidak ikut jalan)
alter table visits disable trigger user;
with u as (
  select v.id, c.kode, coalesce(c.faktur_prefix, '10' || c.kode || '000') as pre, c.faktur_seri as seri,
         c.faktur_seq + row_number() over (partition by v.cabang_id order by v.checkin_at, v.id) as n
  from visits v join cabang c on c.id = v.cabang_id where v.no_faktur is null)
update visits v set no_faktur = u.pre || '_' || lpad(u.n::text, 7, '0') || '.' || u.seri from u where v.id = u.id;
alter table visits enable trigger user;
update cabang c set faktur_seq = (select count(*) from visits v where v.cabang_id = c.id and v.no_faktur is not null)
  where c.faktur_seq = 0 and exists (select 1 from visits v where v.cabang_id = c.id);

create unique index if not exists visits_no_faktur_uniq on visits (no_faktur);
