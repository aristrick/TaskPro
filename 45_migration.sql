-- 45_migration.sql: MDM bisa mengubah & menghapus jenis program. Jalankan sekali setelah 44.
create policy pj_u on program_jenis for update to authenticated using (program_role() = 'mdm') with check (program_role() = 'mdm');
create policy pj_d on program_jenis for delete to authenticated using (program_role() = 'mdm');

create or replace function program_jenis_jaga() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.laporan <> old.laporan and exists (select 1 from programs p join program_laporan l on l.program_id = p.id where p.jenis_id = old.id)
    then raise exception 'Bentuk laporan tidak bisa diubah karena laporan sudah terisi.'; end if;
  return new;
end $$;
create trigger program_jenis_jaga before update on program_jenis for each row execute function program_jenis_jaga();
