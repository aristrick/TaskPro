-- 41_migration.sql: pindahkan outlet pilihan (per outlet) antar Kode MD. Jalankan sekali setelah 40.
-- Hanya menambah satu fungsi; tidak mengubah tabel maupun data yang ada.
create or replace function outlet_pindah_pilih(p_from text, p_to text, p_ids bigint[]) returns int
language plpgsql security definer set search_path = public as $$
declare r user_role; dst profiles; n int; au text;
begin
  select role, user_id into r, au from profiles where id = auth.uid();
  select * into dst from profiles where user_id = p_to and role = 'frontliner';
  if not found then raise exception 'Kode MD tujuan harus akun frontliner yang terdaftar.'; end if;
  if p_from = p_to then raise exception 'Kode MD asal dan tujuan sama.'; end if;
  if r = 'mdm' then null; elsif r in ('mds', 'rmdm') and dst.cabang_id in (select my_cabang_ids()) then null; else raise exception 'Anda tidak berwenang atas cabang ini.'; end if;
  perform set_config('app.skip_audit', '1', true);
  update outlets set kode_md = p_to where id = any(p_ids) and kode_md = p_from and cabang_id = dst.cabang_id;
  get diagnostics n = row_count;
  perform set_config('app.skip_audit', '', true);
  if n > 0 then
    insert into audit_log (actor, actor_user_id, action, tabel, row_id, detail) values (auth.uid(), au, 'PINDAH_OUTLET', 'outlets', p_from || ' -> ' || p_to,
      jsonb_build_object('jumlah', n, 'outlet_id', to_jsonb(p_ids)));
  end if;
  return n;
end $$;
revoke execute on function outlet_pindah_pilih(text, text, bigint[]) from public, anon;
grant execute on function outlet_pindah_pilih(text, text, bigint[]) to authenticated;
