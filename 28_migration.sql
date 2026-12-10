-- Migrasi 28: produk project mengikuti URUTAN pendaftaran. Jalankan sekali setelah 27. Aman dijalankan ulang.
-- Hanya MENAMBAH kolom urutan di project_products dan mengganti project_simpan() agar urutan daftar produk (p_produk) tersimpan.
-- Frontliner melihat produk (stok pembawaan dan penjualan) sesuai urutan ini. Data penjualan dan stok tidak berubah.

alter table project_products add column if not exists urutan int not null default 0;

-- Project lama: urutan awal mengikuti abjad nama produk (sama seperti tampilan sebelumnya); MDS bisa mengubahnya di halaman Project.
update project_products pp set urutan = x.rn
  from (select pp2.project_id, pp2.product_id, row_number() over (partition by pp2.project_id order by p.product, pp2.product_id) as rn
          from project_products pp2 join products p on p.id = pp2.product_id) x
 where pp.project_id = x.project_id and pp.product_id = x.product_id and pp.urutan = 0;
create index if not exists project_products_urutan_idx on project_products (project_id, urutan);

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
  insert into project_products (project_id, product_id, urutan) select pid, x, n::int from unnest(prod_ids) with ordinality as t(x, n)
    on conflict (project_id, product_id) do update set urutan = excluded.urutan;
  delete from project_focus where project_id = pid and not (product_id = any (fokus_ids));
  insert into project_focus (project_id, product_id) select pid, x from unnest(fokus_ids) x on conflict do nothing;
  return pid;
end $$;

revoke execute on function project_simpan(uuid, uuid, text, jsonb, jsonb, jsonb, jsonb) from public, anon;
grant execute on function project_simpan(uuid, uuid, text, jsonb, jsonb, jsonb, jsonb) to authenticated;
