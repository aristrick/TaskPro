-- 44_migration.sql: ubah program yang sudah dibuat. Jalankan sekali setelah 43.
create or replace function program_ubah(p_id uuid, p_nama text, p_no text, p_jenis int, p_sistem text, p_dari date, p_sampai date, p_cabang uuid[]) returns void
language plpgsql security definer set search_path = public as $$
declare g programs;
begin
  select * into g from programs where id = p_id for update;
  if not found then raise exception 'Program tidak ditemukan.'; end if;
  if not coalesce(program_role() = 'mdm' or (program_role() = 'rmdm' and g.created_by = auth.uid()), false) then raise exception 'Anda tidak berwenang mengubah program ini.'; end if;
  if coalesce(trim(p_nama),'') = '' or coalesce(trim(p_no),'') = '' or coalesce(trim(p_sistem),'') = '' or coalesce(cardinality(p_cabang),0) = 0 then raise exception 'Lengkapi semua isian.'; end if;
  if exists (select 1 from unnest(p_cabang) c where not program_akses(c) and c not in (select cabang_id from program_cabang where program_id = p_id)) then raise exception 'Ada cabang di luar wewenang Anda.'; end if;
  if exists (select 1 from program_laporan where program_id = p_id) and (select laporan from program_jenis where id = p_jenis) <> (select laporan from program_jenis where id = g.jenis_id)
    then raise exception 'Jenis dengan bentuk laporan berbeda tidak bisa dipakai karena laporan sudah terisi.'; end if;
  update programs set nama = trim(p_nama), no_surat = trim(p_no), jenis_id = p_jenis, sistem = trim(p_sistem), dari = p_dari, sampai = p_sampai where id = p_id;
  delete from program_cabang where program_id = p_id and program_akses(cabang_id) and cabang_id <> all(p_cabang);
  insert into program_cabang select p_id, c from unnest(p_cabang) c on conflict do nothing;
end $$;
revoke execute on function program_ubah(uuid,text,text,int,text,date,date,uuid[]) from public, anon;
grant execute on function program_ubah(uuid,text,text,int,text,date,date,uuid[]) to authenticated;
