-- Migrasi 30: kategori produk (mis. Food, HC, Dishwash) yang dibuat sendiri oleh MDM/RMDM.
-- Jalankan sekali setelah 29. Aman dijalankan ulang. Tidak menghapus produk maupun riwayat penjualan.
--
-- * Tabel product_categories: nama kategori bebas (unik tanpa membedakan huruf besar/kecil) dan urutan tampil.
-- * products.category_id menunjuk ke kategori. Kolom lama products.category_product TETAP ada dan otomatis
--   disamakan dengan nama kategori (trigger), jadi Report/Excel dan impor yang memakai teks itu tidak berubah.
-- * Mengganti nama kategori ikut mengganti teks di semua produknya. Menghapus kategori hanya mengosongkan
--   kategori produknya (produk tidak ikut terhapus).
-- * Semua akun boleh membaca; hanya MDM dan RMDM yang boleh membuat/mengubah/menghapus (seperti katalog produk).
-- * Kategori hanya pengelompokan tampilan. Tidak mempengaruhi aturan cloning atau produk per project.

create table if not exists product_categories (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (length(btrim(name)) > 0),
  urut       int  not null default 0,
  created_at timestamptz not null default now());
create unique index if not exists product_categories_name_uq on product_categories (lower(btrim(name)));

alter table product_categories enable row level security;
drop policy if exists pcat_read  on product_categories;
drop policy if exists pcat_write on product_categories;
create policy pcat_read  on product_categories for select using (true);
create policy pcat_write on product_categories for all
  using      ((select my_role()) in ('mdm', 'rmdm'))
  with check ((select my_role()) in ('mdm', 'rmdm'));

alter table products add column if not exists category_id uuid references product_categories(id) on delete set null;
create index if not exists products_category_idx on products (category_id);

-- Teks kategori di produk selalu mengikuti nama kategori.
create or replace function products_sinkron_kategori() returns trigger language plpgsql as $$
begin
  if new.category_id is not null then
    new.category_product := (select name from product_categories where id = new.category_id);
  elsif tg_op = 'UPDATE' and old.category_id is not null then
    new.category_product := null;   -- kategori dilepas / dihapus
  end if;
  return new;
end $$;
drop trigger if exists products_sinkron_kategori on products;
create trigger products_sinkron_kategori before insert or update of category_id on products
  for each row execute function products_sinkron_kategori();

create or replace function pcat_sinkron_nama() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.name is distinct from old.name then
    update products set category_product = new.name where category_id = new.id;
  end if;
  return new;
end $$;
drop trigger if exists pcat_sinkron_nama on product_categories;
create trigger pcat_sinkron_nama after update of name on product_categories
  for each row execute function pcat_sinkron_nama();

drop trigger if exists audit_pcat on product_categories;
create trigger audit_pcat after insert or update or delete on product_categories for each row execute function audit_row();

-- Peralihan: teks kategori yang sudah ada di produk dijadikan kategori.
insert into product_categories (name, urut)
  select distinct on (lower(btrim(category_product))) btrim(category_product),
         dense_rank() over (order by lower(btrim(category_product)))
  from products where nullif(btrim(category_product), '') is not null
  on conflict do nothing;
update products p set category_id = c.id
  from product_categories c
  where p.category_id is null and nullif(btrim(p.category_product), '') is not null
    and lower(btrim(p.category_product)) = lower(btrim(c.name));
