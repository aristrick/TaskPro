-- 48_migration.sql: di sistem Sisir, jadwal rayon hari ini tetap dikirim ke HP (pilihan "Rayon hari ini"). Jalankan sekali setelah 47.
-- Kunci jadwal tetap tidak berlaku selama Sisir.
create or replace function jadwal_hari_ini() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare f profiles; m int; h int;
begin
  select * into f from profiles where id = auth.uid();
  if f.role is distinct from 'frontliner' then return jsonb_build_object('locked', false, 'minggu', null, 'hari', null, 'rayon', '[]'::jsonb); end if;
  select p.minggu, p.hari into m, h from schedule_posisi(f.cabang_id) p;
  return jsonb_build_object('sistem', case when cabang_sisir(f.cabang_id) then 'SISIR' else 'RAYON' end, 'locked', f.schedule_locked and not cabang_sisir(f.cabang_id), 'minggu', m, 'hari', h, 'rayon',
    coalesce((select jsonb_agg(rayon order by rayon) from schedule_taskforce where frontliner_id = f.id and minggu = m and hari = h), '[]'::jsonb));
end $$;
