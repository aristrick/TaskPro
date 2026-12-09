-- Migrasi 26: produk per project, biaya per SDM (cost ratio), katalog produk hanya MDM/RMDM, SDM satu project.
-- Jalankan sekali setelah 25. Aman dijalankan ulang. Tidak menghapus data penjualan atau riwayat.
--
-- 1) Katalog produk (nama, SKU, brand, harga) sekarang HANYA bisa dibuat/diubah/dihapus oleh MDM dan RMDM,
--    supaya nama produk sama di semua cabang. MDS hanya memilih dari katalog.
-- 2) Tiap project punya daftar produknya sendiri (project_products). Cabang A dan cabang B bisa membawa produk berbeda.
--    Frontliner hanya menjual produk project-nya. Produk fokus harus bagian dari produk project.
-- 3) Biaya per SDM per project (gaji, uang bensin, uang makan, sewa motor, insentif) di project_biaya.
--    Hanya MDM, RMDM, dan MDS (cabang wewenangnya) yang bisa membaca. Frontliner, TL, dan Kormot tidak bisa.
-- 4) Satu SDM hanya boleh di satu project. SDM yang sudah di project lain tidak bisa ditambahkan sebelum dikeluarkan dulu.
-- 5) project_simpan(): buat/ubah project beserta SDM, biaya, produk, dan fokus dalam satu transaksi.
-- 6) project_cost_ratio(): omzet, total biaya, dan cost ratio per SDM.

-- ===== 1. Katalog produk: hanya MDM dan RMDM =====
drop policy if exists "products_write" on products;
drop policy if exists products_write on products;
create policy products_write on products for all
  using      ((select my_role()) in ('mdm', 'rmdm'))
  with check ((select my_role()) in ('mdm', 'rmdm'));

-- ===== 2. Produk per project =====
create table if not exists project_products (
  project_id uuid not null references projects(id) on delete cascade,
  product_id uuid not null references products(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (project_id, product_id));
create index if not exists project_products_product_idx on project_products (product_id);
alter table project_products enable row level security;
drop policy if exists ppro_read on project_products;
drop policy if exists ppro_write on project_products;
create policy ppro_read on project_products for select using (
  project_id in (select id from projects)                                              -- admin/TL: project dalam wewenangnya
  or project_id = (select project_id from profiles where id = (select auth.uid())));  -- frontliner: project miliknya
create policy ppro_write on project_products for all
  using      ((select my_role()) in ('mdm', 'mds', 'rmdm') and project_id in (select id from projects))
  with check ((select my_role()) in ('mdm', 'mds', 'rmdm') and project_id in (select id from projects));

-- Peralihan: project yang sudah ada tetap membawa semua produk aktif (perilaku lama) ditambah produk fokusnya.
-- MDS lalu merapikan daftar per project lewat halaman Project.
insert into project_products (project_id, product_id)
  select pr.id, p.id from projects pr cross join products p where p.active
  on conflict do nothing;
insert into project_products (project_id, product_id)
  select project_id, product_id from project_focus
  on conflict do nothing;

-- Produk fokus harus bagian dari produk project; melepas produk dari project ikut melepas fokusnya.
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'project_focus_in_project_products') then
    alter table project_focus add constraint project_focus_in_project_products
      foreign key (project_id, product_id) references project_products (project_id, product_id) on delete cascade;
  end if;
end $$;

drop trigger if exists audit_ppro on project_products;
create trigger audit_ppro after insert or delete on project_products for each row execute function audit_row();

-- ===== 3. Biaya per SDM per project (rahasia: tidak terbaca frontliner/TL/Kormot) =====
create table if not exists project_biaya (
  project_id    uuid not null references projects(id) on delete cascade,
  frontliner_id uuid not null references profiles(id) on delete cascade,
  gaji          numeric not null default 0 check (gaji >= 0 and gaji < 1e12),
  uang_bensin   numeric not null default 0 check (uang_bensin >= 0 and uang_bensin < 1e12),
  uang_makan    numeric not null default 0 check (uang_makan >= 0 and uang_makan < 1e12),
  sewa_motor    numeric not null default 0 check (sewa_motor >= 0 and sewa_motor < 1e12),
  insentif      numeric not null default 0 check (insentif >= 0 and insentif < 1e12),
  total         numeric generated always as (gaji + uang_bensin + uang_makan + sewa_motor + insentif) stored,
  updated_at    timestamptz not null default now(),
  primary key (project_id, frontliner_id));
alter table project_biaya enable row level security;
drop policy if exists pbiaya_read on project_biaya;
create policy pbiaya_read on project_biaya for select using (
  (select my_role()) in ('mdm', 'rmdm', 'mds') and project_id in (select id from projects));
-- Tidak ada kebijakan tulis: perubahan hanya lewat project_simpan() (security definer) agar selalu konsisten dengan keanggotaan.
drop trigger if exists audit_pbiaya on project_biaya;
create trigger audit_pbiaya after insert or update or delete on project_biaya for each row execute function audit_row();

-- ===== 4. SDM hanya boleh di satu project =====
create or replace function project_set_member(p_frontliner uuid, p_project uuid) returns void
language plpgsql security definer set search_path = public as $$
declare r user_role; f profiles; pr projects; lama text;
begin
  select role into r from profiles where id = auth.uid();
  select * into f from profiles where id = p_frontliner;
  if f.role is distinct from 'frontliner' then raise exception 'Akun bukan frontliner.'; end if;
  if p_project is not null then
    select * into pr from projects where id = p_project;
    if not found then raise exception 'Project tidak ditemukan.'; end if;
    if pr.cabang_id <> f.cabang_id then raise exception 'Frontliner harus dari cabang yang sama dengan project.'; end if;
    if f.project_id is not null and f.project_id <> p_project then
      select name into lama from projects where id = f.project_id;
      raise exception 'SDM ini sudah ada di project "%". Keluarkan dulu dari project tersebut.', lama;
    end if;
  end if;
  if r = 'mdm' then null;
  elsif r in ('mds', 'rmdm') and f.cabang_id in (select my_cabang_ids()) then null;
  else raise exception 'Anda tidak berwenang atas cabang ini.'; end if;
  if f.project_id is not null and f.project_id is distinct from p_project then
    delete from project_biaya where frontliner_id = f.id and project_id = f.project_id;   -- biaya ikut project lama
  end if;
  update profiles set project_id = p_project where id = p_frontliner;
end $$;

-- ===== 5. Simpan project utuh (baru atau ubah) dalam satu transaksi =====
-- p_project  : null = buat baru; berisi = ubah project itu
-- p_cabang   : wajib saat buat baru
-- p_sdm      : [{"id": uuid, "gaji": n, "uang_bensin": n, "uang_makan": n, "sewa_motor": n, "insentif": n}, ...]  (daftar lengkap anggota)
-- p_produk   : [uuid, ...] produk project (daftar lengkap)      p_fokus : [uuid, ...] subset dari p_produk
create or replace function project_simpan(p_project uuid, p_cabang uuid, p_name text, p_sdm jsonb, p_produk jsonb, p_fokus jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare r user_role; cid uuid; pid uuid; nm text := trim(coalesce(p_name, '')); it jsonb; fid uuid; prod uuid; f profiles; lama text; pr products;
  sdm_ids uuid[] := '{}'; prod_ids uuid[] := '{}'; fokus_ids uuid[] := '{}'; v numeric; k text;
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
    fid := (it ->> 'id')::uuid;
    if fid = any (sdm_ids) then raise exception 'SDM tercantum dua kali.'; end if;
    select * into f from profiles where id = fid;
    if not found or f.role is distinct from 'frontliner' then raise exception 'Akun SDM bukan frontliner.'; end if;
    if f.cabang_id is distinct from cid then raise exception '% bukan SDM cabang ini.', f.nama; end if;
    if f.project_id is not null and f.project_id <> pid then
      select name into lama from projects where id = f.project_id;
      raise exception '% sudah ada di project "%". Keluarkan dulu dari project tersebut.', f.nama, lama;
    end if;
    foreach k in array array['gaji', 'uang_bensin', 'uang_makan', 'sewa_motor', 'insentif'] loop
      v := coalesce(nullif(it ->> k, '')::numeric, 0);
      if v < 0 or v >= 1e12 then raise exception 'Nominal % untuk % tidak valid.', k, f.nama; end if;
    end loop;
    sdm_ids := sdm_ids || fid;
  end loop;

  -- Terapkan: anggota yang tidak ada di daftar dikeluarkan (biayanya ikut dihapus), sisanya dimasukkan/diperbarui
  delete from project_biaya where project_id = pid and not (frontliner_id = any (sdm_ids));
  update profiles set project_id = null where project_id = pid and role = 'frontliner' and not (id = any (sdm_ids));
  for it in select * from jsonb_array_elements(coalesce(p_sdm, '[]'::jsonb)) loop
    fid := (it ->> 'id')::uuid;
    update profiles set project_id = pid where id = fid and project_id is distinct from pid;
    insert into project_biaya (project_id, frontliner_id, gaji, uang_bensin, uang_makan, sewa_motor, insentif)
      values (pid, fid, coalesce(nullif(it ->> 'gaji', '')::numeric, 0), coalesce(nullif(it ->> 'uang_bensin', '')::numeric, 0),
              coalesce(nullif(it ->> 'uang_makan', '')::numeric, 0), coalesce(nullif(it ->> 'sewa_motor', '')::numeric, 0),
              coalesce(nullif(it ->> 'insentif', '')::numeric, 0))
      on conflict (project_id, frontliner_id) do update set gaji = excluded.gaji, uang_bensin = excluded.uang_bensin,
        uang_makan = excluded.uang_makan, sewa_motor = excluded.sewa_motor, insentif = excluded.insentif, updated_at = now();
  end loop;

  -- Produk dan fokus (melepas produk menghapus fokusnya lewat cascade)
  delete from project_products where project_id = pid and not (product_id = any (prod_ids));
  insert into project_products (project_id, product_id) select pid, x from unnest(prod_ids) x on conflict do nothing;
  delete from project_focus where project_id = pid and not (product_id = any (fokus_ids));
  insert into project_focus (project_id, product_id) select pid, x from unnest(fokus_ids) x on conflict do nothing;
  return pid;
end $$;

-- ===== 6. Cost ratio per SDM =====
-- Omzet = total nilai penjualan kunjungan yang tercatat pada project ini (opsional dibatasi tanggal menurut zona waktu cabang).
-- Cost ratio = total biaya / omzet. Kosong (null) jika omzet 0.
create or replace function project_cost_ratio(p_project uuid, p_dari date default null, p_sampai date default null)
returns table (frontliner_id uuid, omzet numeric, total_biaya numeric, cost_ratio numeric)
language plpgsql stable security definer set search_path = public as $$
declare r user_role; cid uuid; z text;
begin
  select role into r from profiles where id = auth.uid();
  if r is null or r not in ('mdm', 'mds', 'rmdm') then raise exception 'Anda tidak berwenang melihat biaya project.'; end if;
  select cabang_id into cid from projects where id = p_project;
  if not found then raise exception 'Project tidak ditemukan.'; end if;
  if r <> 'mdm' and cid not in (select my_cabang_ids()) then raise exception 'Anda tidak berwenang atas cabang ini.'; end if;
  z := cabang_tz(cid);
  return query
    with om as (
      select v.frontliner_id as fid, sum(s.value) as omz
        from visits v join sales s on s.visit_id = v.id
       where v.project_id = p_project
         and (p_dari is null or (v.checkin_at at time zone z)::date >= p_dari)
         and (p_sampai is null or (v.checkin_at at time zone z)::date <= p_sampai)
       group by v.frontliner_id)
    select b.frontliner_id, coalesce(om.omz, 0), b.total,
           case when coalesce(om.omz, 0) > 0 then round(b.total / om.omz, 4) else null end
      from project_biaya b left join om on om.fid = b.frontliner_id
     where b.project_id = p_project;
end $$;

-- ===== Penjualan dan stok pembawaan hanya untuk produk project frontliner =====
-- Frontliner yang belum masuk project tetap memakai semua produk aktif (agar kerja lapangan tidak terhenti); begitu masuk project,
-- hanya produk project itu. Catatan: produk lama yang sudah ada di project mengikuti peralihan di atas.
create or replace function save_sales(p_visit uuid, p_items jsonb, p_lat float8, p_lng float8, p_acc float8) returns void
language plpgsql security definer set search_path = public as $$
declare v visits; it jsonb; p products; on_ boolean; d date; z text; carried int; sold int; q int;
begin
  select * into v from visits where id = p_visit and frontliner_id = auth.uid() and checkout_at is null;
  if not found then raise exception 'Kunjungan tidak aktif.'; end if;
  perform cek_radius(v.outlet_id, p_lat, p_lng, p_acc);
  select coalesce((value #>> '{}')::boolean, true) into on_ from settings where key = 'stok_enforced';
  z := cabang_tz(v.cabang_id); d := (v.checkin_at at time zone z)::date;
  delete from sales where visit_id = p_visit;
  for it in select * from jsonb_array_elements(p_items) loop
    q := (it ->> 'qty')::int;
    if q > 0 then
      select * into p from products where id = (it ->> 'product_id')::uuid and active;
      if found then
        if v.project_id is not null and not exists (select 1 from project_products pp where pp.project_id = v.project_id and pp.product_id = p.id) then
          raise exception 'Produk % tidak ada di daftar produk project Anda.', p.product;
        end if;
        if coalesce(on_, true) then
          select coalesce(sum(qty), 0) into carried from carry_stock where frontliner_id = v.frontliner_id and stock_date = d and product_id = p.id;
          select coalesce(sum(s.qty), 0) into sold from sales s join visits x on x.id = s.visit_id
            where x.frontliner_id = v.frontliner_id and (x.checkin_at at time zone z)::date = d and s.product_id = p.id;
          if sold + q > carried then raise exception 'Stok % tidak cukup. Sisa % pcs, diminta % pcs.', p.product, greatest(carried - sold, 0), q; end if;
        end if;
        insert into sales (visit_id, product_id, qty, price, is_focus) values (p_visit, p.id, q, p.price,
          exists (select 1 from project_focus pf where pf.project_id = v.project_id and pf.product_id = p.id));
      end if;
    end if;
  end loop;
end $$;

create or replace function stok_tambah(p_items jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare me profiles; it jsonb; q int; pid uuid; d date := (now() at time zone user_tz())::date; pn text;
begin
  select * into me from profiles where id = auth.uid();
  if me.role is distinct from 'frontliner' then raise exception 'Hanya frontliner yang mengisi stok pembawaan.'; end if;
  for it in select * from jsonb_array_elements(p_items) loop
    q := (it ->> 'qty')::int; pid := (it ->> 'product_id')::uuid;
    if q is null or q <= 0 then continue; end if;
    if q > 100000 then raise exception 'Jumlah stok tidak wajar.'; end if;
    select product into pn from products where id = pid and active; if not found then continue; end if;
    if me.project_id is not null and not exists (select 1 from project_products pp where pp.project_id = me.project_id and pp.product_id = pid) then
      raise exception 'Produk % tidak ada di daftar produk project Anda.', pn;
    end if;
    insert into carry_stock (frontliner_id, stock_date, product_id, qty) values (me.id, d, pid, q)
      on conflict (frontliner_id, stock_date, product_id) do update set qty = carry_stock.qty + excluded.qty, updated_at = now();
  end loop;
end $$;

revoke execute on function project_simpan(uuid, uuid, text, jsonb, jsonb, jsonb), project_cost_ratio(uuid, date, date) from public, anon;
grant execute on function project_simpan(uuid, uuid, text, jsonb, jsonb, jsonb), project_cost_ratio(uuid, date, date) to authenticated;
revoke execute on function project_set_member(uuid, uuid), save_sales(uuid, jsonb, float8, float8, float8), stok_tambah(jsonb) from public, anon;
grant execute on function project_set_member(uuid, uuid), save_sales(uuid, jsonb, float8, float8, float8), stok_tambah(jsonb) to authenticated;
