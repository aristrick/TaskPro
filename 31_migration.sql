-- Migrasi 31: DMP cloning. Satu outlet (satu kode, satu baris outlet, satu riwayat) boleh dicover 2 frontliner berbeda.
-- Jalankan sekali setelah 30. Aman dijalankan ulang. Tidak mengubah/menghapus data lama.
--
-- * Pemilik asli tetap di outlets.kode_md. Frontliner tambahan dicatat di outlet_clone (maksimal 1 clone = 2 frontliner per outlet;
--   ubah konstanta di fungsi outlet_clone_cek jika kelak perlu lebih).
-- * outlet_clone.rayon boleh berbeda dari rayon outlet (jadwal frontliner kedua bisa lain). Kosong = ikut rayon outlet.
-- * Bentrok = ada produk SAMA di Project kedua frontliner. Bentrok TIDAK memblokir: fungsi mengembalikan daftar produk dan
--   aplikasi menanyakan Lanjut atau Batal. Dua Project berbeda produk = tidak bentrok.
-- * Wewenang tambah/lepas clone: MDM semua cabang; RMDM dan MDS di cabang wewenangnya.
-- * Frontliner clone bisa membaca outlet itu dan check-in (checkin dan jadwal terkunci disesuaikan).

create table if not exists outlet_clone (
  outlet_id  bigint   not null references outlets(id) on delete cascade,
  kode_md    text     not null,
  rayon      smallint check (rayon between 1 and 24),
  cabang_id  uuid     not null references cabang(id),
  created_by uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (outlet_id, kode_md));
create index if not exists outlet_clone_kmd_idx on outlet_clone (kode_md);

-- Pemeriksaan: bukan pemilik asli, frontliner ada di cabang yang sama, maksimal 2 frontliner per outlet.
create or replace function outlet_clone_cek() returns trigger language plpgsql security definer set search_path = public as $$
declare o outlets; f profiles; maks constant int := 1;   -- jumlah clone maksimal per outlet
begin
  select * into o from outlets where id = new.outlet_id;
  if o.kode_md is not distinct from new.kode_md then raise exception 'Frontliner ini sudah menjadi pemilik outlet.'; end if;
  select * into f from profiles where user_id = new.kode_md and role = 'frontliner';
  if not found then raise exception 'KODE MD % bukan frontliner terdaftar.', new.kode_md; end if;
  if f.cabang_id is distinct from o.cabang_id then raise exception 'Frontliner % berbeda cabang dengan outlet.', new.kode_md; end if;
  if tg_op = 'INSERT' and (select count(*) from outlet_clone where outlet_id = new.outlet_id) >= maks then
    raise exception 'Outlet ini sudah dicover 2 frontliner.'; end if;
  new.cabang_id := o.cabang_id;
  return new;
end $$;
drop trigger if exists outlet_clone_cek on outlet_clone;
create trigger outlet_clone_cek before insert or update on outlet_clone for each row execute function outlet_clone_cek();

-- Jika outlet dipindahkan ke frontliner yang tadinya clone, baris clone-nya dihapus (tidak boleh jadi pemilik sekaligus clone).
create or replace function outlet_clone_bersih() returns trigger language plpgsql security definer set search_path = public as $$
begin delete from outlet_clone where outlet_id = new.id and kode_md = new.kode_md; return new; end $$;
drop trigger if exists outlet_clone_bersih on outlets;
create trigger outlet_clone_bersih after update of kode_md on outlets for each row execute function outlet_clone_bersih();

alter table outlet_clone enable row level security;
drop policy if exists oclone_read on outlet_clone;
create policy oclone_read on outlet_clone for select using (
  (select my_role()) = 'mdm'
  or ((select my_role()) in ('mds', 'rmdm', 'tl', 'kormot') and cabang_id in (select my_cabang_ids()))
  or ((select my_role()) = 'frontliner' and kode_md = (select user_id from profiles where id = (select auth.uid()))));
-- Tidak ada kebijakan tulis: perubahan hanya lewat fungsi di bawah (memeriksa wewenang).

drop trigger if exists audit_oclone on outlet_clone;
create trigger audit_oclone after insert or update or delete on outlet_clone for each row execute function audit_row();

-- Pembantu: apakah akun yang sedang masuk adalah frontliner clone untuk outlet ini? (security definer: menghindari rekursi RLS)
create or replace function saya_clone(p_outlet bigint) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from outlet_clone c join profiles p on p.user_id = c.kode_md
                 where c.outlet_id = p_outlet and p.id = auth.uid()) $$;

-- Frontliner membaca outlet miliknya DAN outlet yang ia clone.
drop policy if exists outlets_read on outlets;
create policy outlets_read on outlets for select using (
  (select my_role()) = 'mdm'
  or ((select my_role()) in ('mds', 'rmdm', 'tl', 'kormot') and cabang_id in (select my_cabang_ids()))
  or ((select my_role()) = 'frontliner' and (kode_md = (select user_id from profiles where id = (select auth.uid())) or saya_clone(id))));

-- Check-in: pemilik asli ATAU frontliner clone. Selebihnya sama persis dengan versi sebelumnya.
create or replace function checkin(p_outlet bigint, p_lat float8, p_lng float8, p_acc float8) returns uuid
language plpgsql security definer set search_path = public as $$
declare me profiles; o outlets; prev visits; v uuid; d float8; km float8; jam float8; sus text;
begin
  select * into me from profiles where id = auth.uid();
  if me.role is distinct from 'frontliner' then raise exception 'Hanya frontliner yang bisa check-in.'; end if;
  select * into o from outlets where id = p_outlet and (kode_md = me.user_id or exists (select 1 from outlet_clone c where c.outlet_id = p_outlet and c.kode_md = me.user_id));
  if not found then raise exception 'Outlet ini bukan milik Anda.'; end if;
  perform cek_radius(p_outlet, p_lat, p_lng, p_acc);
  if p_lat is not null and o.lat is not null then d := jarak_m(p_lat, p_lng, o.lat, o.long); end if;
  if p_acc is not null and p_acc <= 0 then sus := 'Akurasi GPS 0 (kemungkinan lokasi palsu)'; end if;
  if p_lat is not null then                       -- perpindahan tidak wajar dari check-in sebelumnya
    select * into prev from visits where frontliner_id = me.id and checkin_lat is not null order by checkin_at desc limit 1;
    if found then
      km := jarak_m(prev.checkin_lat, prev.checkin_lng, p_lat, p_lng) / 1000.0;
      jam := extract(epoch from (now() - prev.checkin_at)) / 3600.0;
      if km > 2 and jam > 0 and km / jam > 120 then
        sus := concat_ws('; ', sus, format('Perpindahan %s km dalam %s menit', round(km::numeric, 1), round((jam * 60)::numeric)));
      end if;
    end if;
  end if;
  insert into visits (outlet_id, frontliner_id, cabang_id, checkin_lat, checkin_lng, project_id, checkin_acc, checkin_dist, suspect, suspect_reason)
    values (p_outlet, me.id, me.cabang_id, p_lat, p_lng, me.project_id, p_acc, d, sus is not null, sus) returning id into v;
  return v;
exception when unique_violation then raise exception 'Masih ada kunjungan yang belum check-out.';
end $$;

-- Jadwal terkunci: untuk frontliner clone, rayon yang berlaku = rayon clone-nya (jika diisi), bukan rayon pemilik asli.
create or replace function visits_cek_jadwal() returns trigger
language plpgsql security definer set search_path = public as $$
declare f profiles; o outlets; m int; h int; ada text; milik text; ray int; c outlet_clone;
begin
  select * into f from profiles where id = new.frontliner_id;
  if not coalesce(f.schedule_locked, false) then return new; end if;
  select * into o from outlets where id = new.outlet_id;
  select * into c from outlet_clone where outlet_id = o.id and kode_md = f.user_id;
  ray := coalesce(case when c.outlet_id is not null then c.rayon end, o.rayon);
  select p.minggu, p.hari into m, h from schedule_posisi(f.cabang_id) p;
  select string_agg('R' || lpad(rayon::text, 2, '0'), ', ' order by rayon) into ada from schedule_taskforce where frontliner_id = f.id and minggu = m and hari = h;
  if ada is null then raise exception 'Jadwal dikunci dan hari ini tidak ada jadwal kunjungan untuk Anda.'; end if;
  if not exists (select 1 from schedule_taskforce s where s.frontliner_id = f.id and s.minggu = m and s.hari = h
      and (s.rayon = ray or exists (select 1 from outlet_rayon_tambahan t where t.outlet_id = o.id and t.rayon = s.rayon))) then
    select string_agg('R' || lpad(r::text, 2, '0'), ', ' order by r) into milik
      from (select ray as r where ray is not null union select rayon from outlet_rayon_tambahan where outlet_id = o.id) x;
    raise exception 'Jadwal dikunci. Hari ini jadwal Anda rayon %, outlet ini rayon %.', ada, coalesce(milik, '(kosong)');
  end if;
  return new;
end $$;

-- ===== Fungsi untuk aplikasi =====
-- Produk yang sama antara Project frontliner p_kmd dan Project pemegang lain outlet itu (pemilik asli + clone lain).
create or replace function outlet_clone_bentrok_internal(p_outlet bigint, p_kmd text) returns text[]
language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(distinct pd.product order by pd.product), '{}')
  from profiles baru
  join project_products pb on pb.project_id = baru.project_id
  join products pd on pd.id = pb.product_id
  where baru.user_id = p_kmd
    and exists (
      select 1 from profiles lain
      join project_products pl on pl.project_id = lain.project_id and pl.product_id = pb.product_id
      where lain.user_id <> p_kmd and lain.user_id in (
        select kode_md from outlets where id = p_outlet
        union select kode_md from outlet_clone where outlet_id = p_outlet)) $$;
revoke all on function outlet_clone_bentrok_internal(bigint, text) from public, anon, authenticated;

-- p_items: [{"outlet_id": 123 | "src_id": "300123456", "kode_md": "0300-TMTB02", "rayon": 3|null}]
-- p_simpan=false: hanya memeriksa (tidak ada yang disimpan). p_simpan=true: menyimpan semua yang sah, TERMASUK yang bentrok
-- (pengguna sudah memilih Lanjut). Mengembalikan {siap, tersimpan, bentrok:[{outlet_id,nama,kode_md,produk}], ditolak:[{ref,alasan}]}.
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
        if (select count(*) from outlet_clone where outlet_id = o.id) >= 1 then raise exception 'Outlet ini sudah dicover 2 frontliner.'; end if;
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

create or replace function outlet_clone_lepas(p_outlet bigint, p_kode_md text) returns void
language plpgsql security definer set search_path = public as $$
declare me profiles; o outlets;
begin
  select * into me from profiles where id = auth.uid();
  select * into o from outlets where id = p_outlet;
  if not found then raise exception 'Outlet tidak ditemukan.'; end if;
  if me.role = 'mdm' then null;
  elsif me.role in ('rmdm', 'mds') and o.cabang_id in (select my_cabang_ids()) then null;
  else raise exception 'Anda tidak berwenang atas outlet ini.'; end if;
  delete from outlet_clone where outlet_id = p_outlet and kode_md = p_kode_md;
end $$;

-- Ringkasan cloning per outlet untuk tabel dan Excel (mengikuti RLS pemanggil: hanya outlet yang boleh ia lihat).
create or replace function outlet_cloning_info()
returns table (outlet_id bigint, jumlah int, kode_mds text, frontliners text, projects text, produk_bentrok text)
language sql stable set search_path = public as $$
  with h as (
    select o.id as outlet_id, o.kode_md as kmd, 0 as urut from outlets o where exists (select 1 from outlet_clone c where c.outlet_id = o.id)
    union all select c.outlet_id, c.kode_md, 1 from outlet_clone c),
  hp as (select h.outlet_id, h.kmd, h.urut, p.nama, p.project_id, pr.name as proj
         from h left join profiles p on p.user_id = h.kmd left join projects pr on pr.id = p.project_id),
  bp as (select hp.outlet_id, pp.product_id from hp join project_products pp on pp.project_id = hp.project_id
         group by 1, 2 having count(distinct hp.kmd) > 1)
  select hp.outlet_id, count(*)::int,
         string_agg(hp.kmd, ' / ' order by hp.urut), string_agg(coalesce(hp.nama, '-'), ' / ' order by hp.urut),
         string_agg(coalesce(hp.proj, '-'), ' / ' order by hp.urut),
         (select string_agg(pd.product, ', ' order by pd.product) from bp join products pd on pd.id = bp.product_id where bp.outlet_id = hp.outlet_id)
  from hp group by hp.outlet_id $$;

revoke execute on function outlet_clone_proses(uuid, jsonb, boolean), outlet_clone_lepas(bigint, text), outlet_cloning_info(), saya_clone(bigint) from public, anon;
grant  execute on function outlet_clone_proses(uuid, jsonb, boolean), outlet_clone_lepas(bigint, text), outlet_cloning_info(), saya_clone(bigint) to authenticated;
