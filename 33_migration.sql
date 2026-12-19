-- Migrasi 33: cloning tanpa batas jumlah frontliner. Jalankan sekali setelah 31. Aman dijalankan ulang.
-- Sebelumnya satu outlet hanya boleh dicover 2 frontliner (pemilik + 1 clone). Sekarang boleh 3 atau lebih, mis. bila tiap frontliner
-- membawa produk yang berbeda. Tidak ada penguncian: bila Project frontliner baru membawa produk yang SAMA dengan frontliner lain di outlet itu
-- (pemilik asli + semua clone), aplikasi hanya meminta konfirmasi Lanjut atau Batal (pemeriksaan bentrok sudah membandingkan semua pemegang outlet).
-- Pemeriksaan lain tetap: bukan pemilik asli, frontliner terdaftar, satu cabang dengan outlet, tidak boleh didaftarkan dua kali.

create or replace function outlet_clone_cek() returns trigger language plpgsql security definer set search_path = public as $$
declare o outlets; f profiles;
begin
  select * into o from outlets where id = new.outlet_id;
  if o.kode_md is not distinct from new.kode_md then raise exception 'Frontliner ini sudah menjadi pemilik outlet.'; end if;
  select * into f from profiles where user_id = new.kode_md and role = 'frontliner';
  if not found then raise exception 'KODE MD % bukan frontliner terdaftar.', new.kode_md; end if;
  if f.cabang_id is distinct from o.cabang_id then raise exception 'Frontliner % berbeda cabang dengan outlet.', new.kode_md; end if;
  new.cabang_id := o.cabang_id;
  return new;
end $$;

create or replace function outlet_clone_proses(p_cabang uuid, p_items jsonb, p_simpan boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me profiles; it jsonb; o outlets; kmd text; ray smallint; pr text[]; siap int := 0; simp int := 0;
        bentrok jsonb := '[]'; ditolak jsonb := '[]'; ref text; au text;
begin
  select * into me from profiles where id = auth.uid();
  if me.role is null or me.role not in ('mdm', 'rmdm', 'mds') then raise exception 'Anda tidak berwenang mengelola cloning.'; end if;
  if me.role <> 'mdm' and p_cabang not in (select my_cabang_ids()) then raise exception 'Anda tidak berwenang atas cabang ini.'; end if;
  for it in select * from jsonb_array_elements(p_items) loop
    kmd := nullif(btrim(it ->> 'kode_md'), ''); ray := nullif(it ->> 'rayon', '')::smallint;
    ref := coalesce(it ->> 'src_id', it ->> 'outlet_id', '?');
    select * into o from outlets where cabang_id = p_cabang
      and ((it ->> 'outlet_id') is not null and id = (it ->> 'outlet_id')::bigint or (it ->> 'src_id') is not null and src_id = it ->> 'src_id') limit 1;
    if not found then ditolak := ditolak || jsonb_build_object('ref', ref, 'alasan', 'Outlet tidak ditemukan di cabang ini'); continue; end if;
    if kmd is null then ditolak := ditolak || jsonb_build_object('ref', ref, 'alasan', 'KODE MD kosong'); continue; end if;
    if exists (select 1 from outlet_clone where outlet_id = o.id and kode_md = kmd) then
      ditolak := ditolak || jsonb_build_object('ref', ref, 'alasan', 'Sudah menjadi clone'); continue; end if;
    begin
      pr := outlet_clone_bentrok_internal(o.id, kmd);
      if p_simpan then
        insert into outlet_clone (outlet_id, kode_md, rayon, cabang_id, created_by) values (o.id, kmd, ray, o.cabang_id, me.id);
        simp := simp + 1;
      else
        perform 1 from outlets where id = o.id and kode_md = kmd;
        if found then raise exception 'Frontliner ini sudah menjadi pemilik outlet.'; end if;
        perform 1 from profiles where user_id = kmd and role = 'frontliner' and cabang_id = o.cabang_id;
        if not found then raise exception 'KODE MD % bukan frontliner terdaftar di cabang ini.', kmd; end if;
      end if;
      siap := siap + 1;
      if array_length(pr, 1) > 0 then bentrok := bentrok || jsonb_build_object('outlet_id', o.id, 'nama', o.name, 'kode_md', kmd, 'produk', to_jsonb(pr)); end if;
    exception when others then
      ditolak := ditolak || jsonb_build_object('ref', ref, 'alasan', sqlerrm);
    end;
  end loop;
  if p_simpan and simp > 0 then
    select user_id into au from profiles where id = auth.uid();
    insert into audit_log (actor, actor_user_id, action, tabel, row_id, detail)
      values (auth.uid(), au, 'OUTLET_CLONE_TAMBAH', 'outlet_clone', p_cabang::text, jsonb_build_object('jumlah', simp, 'bentrok', jsonb_array_length(bentrok)));
  end if;
  return jsonb_build_object('siap', siap, 'tersimpan', simp, 'bentrok', bentrok, 'ditolak', ditolak);
end $$;

-- (create or replace mempertahankan izin eksekusi dari migrasi 31)
