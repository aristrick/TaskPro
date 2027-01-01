-- 52_migration.sql: tiga sistem kunjungan (RAYON, RAYON_SISIR, SISIR). Jalankan sekali setelah 51.
-- "SISIR" lama menjadi RAYON_SISIR. "SISIR" baru: hanya outlet buatan sistem Sisir, tanpa rayon.

-- Pemindahan hanya terjadi sekali: bila file dijalankan ulang, cabang SISIR baru tidak ikut diubah.
do $$ begin
  if not exists (select 1 from pg_constraint where conrelid = 'cabang'::regclass and conname = 'cabang_sistem_kunjungan_check'
      and pg_get_constraintdef(oid) like '%RAYON_SISIR%') then
    alter table cabang drop constraint if exists cabang_sistem_kunjungan_check;
    update cabang set sistem_kunjungan = 'RAYON_SISIR' where sistem_kunjungan = 'SISIR';
    alter table cabang add constraint cabang_sistem_kunjungan_check check (sistem_kunjungan in ('RAYON', 'RAYON_SISIR', 'SISIR'));
  end if;
end $$;

-- Berlaku untuk kedua sistem Sisir (kunci jadwal mati).
create or replace function cabang_sisir(p_cabang uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select sistem_kunjungan in ('SISIR', 'RAYON_SISIR') from cabang where id = p_cabang), false) $$;

create or replace function cabang_sisir_saja(p_cabang uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select sistem_kunjungan = 'SISIR' from cabang where id = p_cabang), false) $$;
revoke execute on function cabang_sisir_saja(uuid) from public, anon;
grant execute on function cabang_sisir_saja(uuid) to authenticated;

create or replace function sistem_kunjungan_set(p_cabang uuid, p_sistem text) returns int
language plpgsql security definer set search_path = public as $$
declare au text; n int;
begin
  if (select role from profiles where id = auth.uid()) is distinct from 'mdm' then raise exception 'Hanya MDM yang dapat mengganti sistem kunjungan.'; end if;
  if p_sistem is null or p_sistem not in ('RAYON', 'RAYON_SISIR', 'SISIR') then raise exception 'Sistem harus RAYON, RAYON_SISIR, atau SISIR.'; end if;
  update cabang set sistem_kunjungan = p_sistem where (p_cabang is null or id = p_cabang) and sistem_kunjungan <> p_sistem;
  get diagnostics n = row_count;
  select user_id into au from profiles where id = auth.uid();
  insert into audit_log (actor, actor_user_id, action, tabel, row_id, detail) values (auth.uid(), au, 'ATUR_SISTEM_KUNJUNGAN', 'cabang',
    coalesce(p_cabang::text, 'SEMUA'), jsonb_build_object('sistem', p_sistem, 'cabang_berubah', n));
  return n;
end $$;

-- 'sistem' tetap 'SISIR' untuk keduanya agar HP versi lama tetap jalan; 'murni' menandai Sisir saja (tanpa rayon).
create or replace function jadwal_hari_ini() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare f profiles; m int; h int; tgl date;
begin
  select * into f from profiles where id = auth.uid();
  if f.role is distinct from 'frontliner' then return jsonb_build_object('locked', false, 'minggu', null, 'hari', null, 'rayon', '[]'::jsonb); end if;
  if cabang_sisir_saja(f.cabang_id) then
    return jsonb_build_object('sistem', 'SISIR', 'murni', true, 'locked', false, 'minggu', null, 'hari', null, 'rayon', '[]'::jsonb, 'keluar', '[]'::jsonb);
  end if;
  select p.minggu, p.hari into m, h from schedule_posisi(f.cabang_id) p;
  tgl := (now() at time zone cabang_tz(f.cabang_id))::date;
  return jsonb_build_object('sistem', case when cabang_sisir(f.cabang_id) then 'SISIR' else 'RAYON' end, 'locked', f.schedule_locked and not cabang_sisir(f.cabang_id), 'minggu', m, 'hari', h, 'rayon',
    to_jsonb(jadwal_rayon(f.id, tgl)),
    'keluar', coalesce((select to_jsonb(kecamatan_keluar) from jadwal_tanggal where frontliner_id = f.id and tanggal = tgl), '[]'::jsonb));
end $$;

-- Penanda outlet Sisir hanya untuk outlet tanpa rayon (outlet dari tab "Rayon hari ini" tidak ikut).
drop trigger if exists outlets_tandai_sisir on outlets;
update outlets set sisir_pada = null where sisir_pada is not null and rayon is not null;
create or replace function outlets_tandai_sisir() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' then new.sisir_pada := old.sisir_pada; return new; end if;
  new.sisir_pada := case when new.rayon is null and cabang_sisir(new.cabang_id) and exists (select 1 from profiles where id = auth.uid() and role = 'frontliner') then now() end;
  return new;
end $$;
create trigger outlets_tandai_sisir before insert or update on outlets for each row execute function outlets_tandai_sisir();

-- Di Sisir saja, hanya outlet Sisir yang boleh dipanggil ke daftar harian.
drop policy if exists daftar_sisir_add on daftar_sisir;
create policy daftar_sisir_add on daftar_sisir for insert with check (frontliner_id = auth.uid()
  and tanggal = (now() at time zone user_tz())::date
  and exists (select 1 from outlets o where o.id = daftar_sisir.outlet_id and (o.sisir_pada is not null or not cabang_sisir_saja(o.cabang_id))));
