-- Migrasi 27: biaya dihitung PER PROJECT (bukan per SDM). Jalankan sekali setelah 26. Aman dijalankan ulang.
-- Hanya MENAMBAH: tabel project_biaya (per SDM) dan fungsi migrasi 26 tidak diubah atau dihapus; aplikasi tidak lagi memakainya.
--
-- Satu baris biaya per project (project_biaya_bulanan):
--   periode      bulan yang dihitung (tanggal 1)
--   hari_kerja   jumlah hari kerja bulan itu (diisi otomatis dari kalender di aplikasi, bisa diubah manual untuk libur nasional)
--   gaji         per SDM per bulan          -> dikalikan jumlah SDM
--   uang_bensin  per SDM per hari kerja     -> dikalikan jumlah SDM dan hari kerja
--   uang_makan   per SDM per hari kerja     -> dikalikan jumlah SDM dan hari kerja
--   sewa_motor   per SDM per bulan          -> dikalikan jumlah SDM
--   insentif     total untuk seluruh project (tidak dikalikan)
--
-- Total biaya project = SDM x (gaji + sewa_motor) + SDM x hari_kerja x (uang_bensin + uang_makan) + insentif
-- Cost ratio per SDM  = (total biaya project / jumlah SDM) / omzet SDM itu pada bulan periode.

-- ===== 1. Tabel biaya per project (rahasia: hanya MDM, RMDM, MDS cabangnya) =====
create table if not exists project_biaya_bulanan (
  project_id  uuid primary key references projects(id) on delete cascade,
  periode     date not null check (periode = date_trunc('month', periode)::date),
  hari_kerja  int  not null default 0 check (hari_kerja between 0 and 31),
  gaji        numeric not null default 0 check (gaji >= 0 and gaji < 1e12),
  uang_bensin numeric not null default 0 check (uang_bensin >= 0 and uang_bensin < 1e12),
  uang_makan  numeric not null default 0 check (uang_makan >= 0 and uang_makan < 1e12),
  sewa_motor  numeric not null default 0 check (sewa_motor >= 0 and sewa_motor < 1e12),
  insentif    numeric not null default 0 check (insentif >= 0 and insentif < 1e12),
  updated_at  timestamptz not null default now());
alter table project_biaya_bulanan enable row level security;
drop policy if exists pbb_read on project_biaya_bulanan;
create policy pbb_read on project_biaya_bulanan for select using (
  (select my_role()) in ('mdm', 'rmdm', 'mds') and project_id in (select id from projects));
-- Tidak ada kebijakan tulis: perubahan hanya lewat project_simpan() (security definer).
drop trigger if exists audit_pbb on project_biaya_bulanan;
create trigger audit_pbb after insert or update or delete on project_biaya_bulanan for each row execute function audit_row();

-- ===== 2. Simpan project utuh: nama, SDM, biaya project, produk, fokus dalam satu transaksi =====
-- p_project : null = buat baru; berisi = ubah project itu          p_cabang : wajib saat buat baru
-- p_sdm     : [uuid, ...]  daftar lengkap anggota (frontliner satu cabang yang belum di project lain)
-- p_biaya   : {"periode":"2026-12","hari_kerja":26,"gaji":n,"uang_bensin":n,"uang_makan":n,"sewa_motor":n,"insentif":n}   (null = biaya tidak diubah)
-- p_produk  : [uuid, ...] daftar lengkap produk project         p_fokus : [uuid, ...] subset dari p_produk
create or replace function project_simpan(p_project uuid, p_cabang uuid, p_name text, p_sdm jsonb, p_produk jsonb, p_fokus jsonb, p_biaya jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare r user_role; cid uuid; pid uuid; nm text := trim(coalesce(p_name, '')); it jsonb; fid uuid; prod uuid; f profiles; lama text; pr products;
  sdm_ids uuid[] := '{}'; prod_ids uuid[] := '{}'; fokus_ids uuid[] := '{}'; v numeric; k text; per text; per_d date; hk int;
begin
  select role into r from profiles where id = auth.uid();
  if r is null or r not in ('mdm', 'mds', 'rmdm') then raise exception 'Anda tidak berwenang mengelola project.'; end if;
  if nm = '' then raise exception 'Nama project wajib diisi.'; end if;
  if p_project is not null then
    select cabang_id into cid from projects where id = p_project for update;
    if not found then raise exception 'Project tidak ditemukan.'; end if;
    pid := p_project;
  else
    cid := p_cabang;
    if cid is null then raise exception 'Cabang wajib dipilih.'; end if;
    perform 1 from cabang where id = cid; if not found then raise exception 'Cabang tidak ditemukan.'; end if;
  end if;
  if r = 'mdm' then null;
  elsif cid in (select my_cabang_ids()) then null;
  else raise exception 'Anda tidak berwenang atas cabang ini.'; end if;

  -- Biaya project: diperiksa dulu sebelum ada yang ditulis
  if p_biaya is not null and jsonb_typeof(p_biaya) = 'object' then
    per := trim(coalesce(p_biaya ->> 'periode', ''));
    if length(per) = 7 then per := per || '-01'; end if;
    begin per_d := date_trunc('month', per::date)::date; exception when others then raise exception 'Periode biaya tidak valid.'; end;
    hk := coalesce(nullif(p_biaya ->> 'hari_kerja', '')::numeric, 0)::int;
    if hk < 0 or hk > 31 then raise exception 'Hari kerja harus antara 0 dan 31.'; end if;
    foreach k in array array['gaji', 'uang_bensin', 'uang_makan', 'sewa_motor', 'insentif'] loop
      v := coalesce(nullif(p_biaya ->> k, '')::numeric, 0);
      if v < 0 or v >= 1e12 then raise exception 'Nominal % tidak valid.', k; end if;
    end loop;
  end if;

  if pid is null then
    begin insert into projects (cabang_id, name) values (cid, nm) returning id into pid;
    exception when unique_violation then raise exception 'Nama project ini sudah ada di cabang ini.'; end;
  else
    begin update projects set name = nm where id = pid;
    exception when unique_violation then raise exception 'Nama project ini sudah ada di cabang ini.'; end;
  end if;

  -- Produk: hanya dari katalog, aktif (produk yang sudah ada di project boleh tetap walau kini nonaktif)
  for it in select * from jsonb_array_elements(coalesce(p_produk, '[]'::jsonb)) loop
    prod := (it #>> '{}')::uuid;
    if prod = any (prod_ids) then continue; end if;
    select * into pr from products where id = prod;
    if not found then raise exception 'Produk tidak ada di katalog.'; end if;
    if not pr.active and not exists (select 1 from project_products where project_id = pid and product_id = prod) then
      raise exception 'Produk % nonaktif, tidak bisa ditambahkan.', pr.product; end if;
    prod_ids := prod_ids || prod;
  end loop;
  for it in select * from jsonb_array_elements(coalesce(p_fokus, '[]'::jsonb)) loop
    prod := (it #>> '{}')::uuid;
    if not (prod = any (prod_ids)) then raise exception 'Produk fokus harus termasuk produk project.'; end if;
    if not (prod = any (fokus_ids)) then fokus_ids := fokus_ids || prod; end if;
  end loop;

  -- SDM: frontliner cabang ini; yang sudah di project lain ditolak
  for it in select * from jsonb_array_elements(coalesce(p_sdm, '[]'::jsonb)) loop
    fid := coalesce(it ->> 'id', it #>> '{}')::uuid;
    if fid = any (sdm_ids) then raise exception 'SDM tercantum dua kali.'; end if;
    select * into f from profiles where id = fid;
    if not found or f.role is distinct from 'frontliner' then raise exception 'Akun SDM bukan frontliner.'; end if;
    if f.cabang_id is distinct from cid then raise exception '% bukan SDM cabang ini.', f.nama; end if;
    if f.project_id is not null and f.project_id <> pid then
      select name into lama from projects where id = f.project_id;
      raise exception '% sudah ada di project "%". Keluarkan dulu dari project tersebut.', f.nama, lama;
    end if;
    sdm_ids := sdm_ids || fid;
  end loop;

  -- Terapkan: anggota yang tidak ada di daftar dikeluarkan, sisanya dimasukkan
  update profiles set project_id = null where project_id = pid and role = 'frontliner' and not (id = any (sdm_ids));
  update profiles set project_id = pid where id = any (sdm_ids) and project_id is distinct from pid;

  if per_d is not null then
    insert into project_biaya_bulanan (project_id, periode, hari_kerja, gaji, uang_bensin, uang_makan, sewa_motor, insentif)
      values (pid, per_d, hk, coalesce(nullif(p_biaya ->> 'gaji', '')::numeric, 0), coalesce(nullif(p_biaya ->> 'uang_bensin', '')::numeric, 0),
              coalesce(nullif(p_biaya ->> 'uang_makan', '')::numeric, 0), coalesce(nullif(p_biaya ->> 'sewa_motor', '')::numeric, 0),
              coalesce(nullif(p_biaya ->> 'insentif', '')::numeric, 0))
      on conflict (project_id) do update set periode = excluded.periode, hari_kerja = excluded.hari_kerja, gaji = excluded.gaji,
        uang_bensin = excluded.uang_bensin, uang_makan = excluded.uang_makan, sewa_motor = excluded.sewa_motor, insentif = excluded.insentif, updated_at = now();
  end if;

  -- Produk dan fokus (melepas produk menghapus fokusnya lewat cascade)
  delete from project_products where project_id = pid and not (product_id = any (prod_ids));
  insert into project_products (project_id, product_id) select pid, x from unnest(prod_ids) x on conflict do nothing;
  delete from project_focus where project_id = pid and not (product_id = any (fokus_ids));
  insert into project_focus (project_id, product_id) select pid, x from unnest(fokus_ids) x on conflict do nothing;
  return pid;
end $$;

-- ===== 3. Biaya dan cost ratio per SDM, dari biaya project =====
-- Omzet dihitung dari kunjungan project ini pada bulan periode (menurut zona waktu cabang). Cost ratio kosong (null) jika omzet 0.
-- Biaya per SDM sama untuk semua anggota: total biaya project dibagi jumlah SDM (insentif dibagi rata).
create or replace function project_cost_ratio_bulan(p_project uuid)
returns table (frontliner_id uuid, omzet numeric, total_biaya numeric, cost_ratio numeric)
language plpgsql stable security definer set search_path = public as $$
declare r user_role; cid uuid; z text; b project_biaya_bulanan; n int; per numeric := 0; d1 date; d2 date;
begin
  select role into r from profiles where id = auth.uid();
  if r is null or r not in ('mdm', 'mds', 'rmdm') then raise exception 'Anda tidak berwenang melihat biaya project.'; end if;
  select cabang_id into cid from projects where id = p_project;
  if not found then raise exception 'Project tidak ditemukan.'; end if;
  if r <> 'mdm' and cid not in (select my_cabang_ids()) then raise exception 'Anda tidak berwenang atas cabang ini.'; end if;
  z := cabang_tz(cid);
  select * into b from project_biaya_bulanan where project_id = p_project;
  select count(*) into n from profiles where project_id = p_project and role = 'frontliner';
  if b.project_id is not null and n > 0 then
    per := (n * (b.gaji + b.sewa_motor) + n * b.hari_kerja * (b.uang_bensin + b.uang_makan) + b.insentif) / n;
  end if;
  d1 := coalesce(b.periode, date_trunc('month', now() at time zone z)::date);
  d2 := (d1 + interval '1 month' - interval '1 day')::date;
  return query
    with om as (
      select v.frontliner_id as fid, sum(s.value) as omz
        from visits v join sales s on s.visit_id = v.id
       where v.project_id = p_project
         and (v.checkin_at at time zone z)::date >= d1 and (v.checkin_at at time zone z)::date <= d2
       group by v.frontliner_id)
    select p.id, coalesce(om.omz, 0), per, case when coalesce(om.omz, 0) > 0 then round(per / om.omz, 4) else null end
      from profiles p left join om on om.fid = p.id
     where p.project_id = p_project and p.role = 'frontliner';
end $$;

revoke execute on function project_simpan(uuid, uuid, text, jsonb, jsonb, jsonb, jsonb), project_cost_ratio_bulan(uuid) from public, anon;
grant execute on function project_simpan(uuid, uuid, text, jsonb, jsonb, jsonb, jsonb), project_cost_ratio_bulan(uuid) to authenticated;
