-- 47_migration.sql: daftar harian sistem Sisir. Jalankan sekali setelah 46.
-- Outlet lama yang dipanggil frontliner lewat tombol + dicatat per tanggal, jadi otomatis hilang dari daftar HP keesokan harinya.
-- Data outlet tidak diubah atau dihapus. Riwayat daftar tetap tersimpan.
create table if not exists daftar_sisir (
  frontliner_id uuid not null default auth.uid() references profiles(id) on delete cascade,
  outlet_id     bigint not null references outlets(id) on delete cascade,
  tanggal       date not null default (now() at time zone user_tz())::date,   -- tanggal menurut zona waktu cabang
  created_at    timestamptz not null default now(),
  primary key (frontliner_id, tanggal, outlet_id));
alter table daftar_sisir enable row level security;
drop policy if exists daftar_sisir_read on daftar_sisir;
create policy daftar_sisir_read on daftar_sisir for select using (frontliner_id = auth.uid());
drop policy if exists daftar_sisir_add on daftar_sisir;
create policy daftar_sisir_add on daftar_sisir for insert with check (frontliner_id = auth.uid()
  and tanggal = (now() at time zone user_tz())::date and exists (select 1 from outlets o where o.id = daftar_sisir.outlet_id));
drop policy if exists daftar_sisir_del on daftar_sisir;
create policy daftar_sisir_del on daftar_sisir for delete using (frontliner_id = auth.uid() and tanggal = (now() at time zone user_tz())::date);
grant execute on function user_tz() to authenticated;
