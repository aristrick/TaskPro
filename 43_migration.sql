-- 43_migration.sql: halaman Program (diskon/promosi). Jalankan sekali setelah 42. Hanya menambah tabel & fungsi.
create table program_jenis (id serial primary key, nama text not null unique, laporan text not null check (laporan in ('bungkus','branding')));
insert into program_jenis (nama, laporan) values ('Penukaran Bungkus Kosong','bungkus'), ('Branding','branding');
create table programs (
  id uuid primary key default gen_random_uuid(), nama text not null, no_surat text not null,
  jenis_id int not null references program_jenis(id), sistem text not null,
  dari date not null, sampai date not null check (sampai >= dari),
  created_by uuid not null default auth.uid(), created_at timestamptz not null default now());
create table program_cabang (program_id uuid references programs(id) on delete cascade, cabang_id uuid references cabang(id) on delete cascade, primary key (program_id, cabang_id));
create table program_outlet (
  program_id uuid not null, cabang_id uuid not null, outlet_id bigint not null references outlets(id) on delete cascade,
  created_at timestamptz not null default now(), primary key (program_id, outlet_id), unique (program_id, outlet_id, cabang_id),
  foreign key (program_id, cabang_id) references program_cabang on delete cascade);
create table program_laporan (
  program_id uuid not null, outlet_id bigint not null, cabang_id uuid not null, minggu date not null, jumlah int not null check (jumlah >= 0),
  updated_at timestamptz not null default now(), updated_by_nama text, primary key (program_id, outlet_id, minggu),
  foreign key (program_id, outlet_id, cabang_id) references program_outlet (program_id, outlet_id, cabang_id) on delete cascade);

create function program_role() returns text language sql stable security definer set search_path = public as $$ select role::text from profiles where id = auth.uid() $$;
create function program_akses(p_cabang uuid) returns boolean language sql stable security definer set search_path = public as $$
  select program_role() = 'mdm' or (program_role() in ('rmdm','mds','tl','kormot') and p_cabang in (select my_cabang_ids())) $$;
create function program_lihat(p uuid) returns boolean language sql stable security definer set search_path = public as $$
  select program_role() = 'mdm' or exists (select 1 from program_cabang where program_id = p and program_akses(cabang_id)) $$;

create function program_laporan_cap() returns trigger language plpgsql security definer set search_path = public as $$
begin new.updated_at := now(); select nama into new.updated_by_nama from profiles where id = auth.uid(); return new; end $$;
create trigger program_laporan_cap before insert or update on program_laporan for each row execute function program_laporan_cap();

create function program_buat(p_nama text, p_no text, p_jenis int, p_sistem text, p_dari date, p_sampai date, p_cabang uuid[]) returns uuid
language plpgsql security definer set search_path = public as $$
declare v uuid;
begin
  if program_role() not in ('mdm','rmdm') then raise exception 'Hanya MDM atau RMDM yang bisa membuat program.'; end if;
  if coalesce(trim(p_nama),'') = '' or coalesce(trim(p_no),'') = '' or coalesce(trim(p_sistem),'') = '' or coalesce(cardinality(p_cabang),0) = 0 then raise exception 'Lengkapi semua isian.'; end if;
  if exists (select 1 from unnest(p_cabang) c where not program_akses(c)) then raise exception 'Ada cabang di luar wewenang Anda.'; end if;
  insert into programs (nama, no_surat, jenis_id, sistem, dari, sampai) values (trim(p_nama), trim(p_no), p_jenis, trim(p_sistem), p_dari, p_sampai) returning id into v;
  insert into program_cabang select v, c from unnest(p_cabang) c;
  return v;
end $$;

alter table program_jenis enable row level security; alter table programs enable row level security; alter table program_cabang enable row level security;
alter table program_outlet enable row level security; alter table program_laporan enable row level security;
create policy pj_r on program_jenis for select to authenticated using (true);
create policy pj_w on program_jenis for insert to authenticated with check (program_role() = 'mdm');
create policy p_r on programs for select to authenticated using (program_lihat(id));
create policy p_d on programs for delete to authenticated using (program_role() = 'mdm' or (program_role() = 'rmdm' and created_by = auth.uid()));
create policy pc_r on program_cabang for select to authenticated using (program_akses(cabang_id));
create policy po_a on program_outlet for all to authenticated using (program_akses(cabang_id))
  with check (program_akses(cabang_id) and exists (select 1 from outlets o where o.id = outlet_id and o.cabang_id = program_outlet.cabang_id));
create policy pl_a on program_laporan for all to authenticated using (program_akses(cabang_id)) with check (program_akses(cabang_id));
revoke execute on function program_buat(text,text,int,text,date,date,uuid[]) from public, anon;
grant execute on function program_buat(text,text,int,text,date,date,uuid[]) to authenticated;
