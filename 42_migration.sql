-- 42_migration.sql: pindahkan outlet sekaligus menetapkan rayon tujuan. Jalankan sekali setelah 41.
-- Hanya menambah satu fungsi; tidak mengubah tabel maupun data yang ada.
-- p_ids null = semua outlet milik p_from (bisa disaring p_rayon).
create or replace function outlet_pindah_rayon(p_from text, p_to text, p_ke_rayon int, p_rayon int default null, p_ids bigint[] default null) returns int
language plpgsql security definer set search_path = public as $$
declare r user_role; dst profiles; n int; au text;
begin
  select role, user_id into r, au from profiles where id = auth.uid();
  select * into dst from profiles where user_id = p_to and role = 'frontliner';
  if not found then raise exception 'Kode MD tujuan harus akun frontliner yang terdaftar.'; end if;
  if p_from = p_to then raise exception 'Kode MD asal dan tujuan sama.'; end if;
  if p_ke_rayon is null or p_ke_rayon not between 1 and 24 then raise exception 'Rayon tujuan harus 1 sampai 24.'; end if;
  if r = 'mdm' then null; elsif r in ('mds', 'rmdm') and dst.cabang_id in (select my_cabang_ids()) then null; else raise exception 'Anda tidak berwenang atas cabang ini.'; end if;
  perform set_config('app.skip_audit', '1', true);
  update outlets set kode_md = p_to, rayon = p_ke_rayon
    where kode_md = p_from and cabang_id = dst.cabang_id and (p_rayon is null or rayon = p_rayon) and (p_ids is null or id = any(p_ids));
  get diagnostics n = row_count;
  perform set_config('app.skip_audit', '', true);
  if n > 0 then
    insert into audit_log (actor, actor_user_id, action, tabel, row_id, detail) values (auth.uid(), au, 'PINDAH_OUTLET', 'outlets', p_from || ' -> ' || p_to,
      jsonb_build_object('jumlah', n, 'rayon_asal', p_rayon, 'rayon_tujuan', p_ke_rayon, 'outlet_id', to_jsonb(p_ids)));
  end if;
  return n;
end $$;
revoke execute on function outlet_pindah_rayon(text, text, int, int, bigint[]) from public, anon;
grant execute on function outlet_pindah_rayon(text, text, int, int, bigint[]) to authenticated;
