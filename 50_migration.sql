-- 50_migration.sql: penanda outlet hasil sistem Sisir. Jalankan sekali setelah 49.
-- Outlet yang dibuat frontliner saat cabangnya memakai Sisir diberi tanggal di sisir_pada. Penanda ditetapkan database dan tidak berubah saat diedit.
alter table outlets add column if not exists sisir_pada timestamptz;

drop trigger if exists outlets_tandai_sisir on outlets;
-- Outlet Sisir yang sudah terlanjur dibuat: pembuatnya frontliner dan tanpa rayon.
update outlets o set sisir_pada = o.created_at
  from profiles p where p.id = o.created_by and p.role = 'frontliner' and o.rayon is null and o.sisir_pada is null;

create or replace function outlets_tandai_sisir() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' then new.sisir_pada := old.sisir_pada; return new; end if;
  new.sisir_pada := case when cabang_sisir(new.cabang_id) and exists (select 1 from profiles where id = auth.uid() and role = 'frontliner') then now() end;
  return new;
end $$;
revoke execute on function outlets_tandai_sisir() from public, anon, authenticated;
create trigger outlets_tandai_sisir before insert or update on outlets for each row execute function outlets_tandai_sisir();
