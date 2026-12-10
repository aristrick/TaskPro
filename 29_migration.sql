-- Migrasi 29: tema tampilan TaskPro (Default, Batik, Natal, Hari Pahlawan, Islami, Imlek, Nyepi).
-- Jalankan sekali setelah 28. Aman dijalankan ulang. Hanya menambah satu baris di tabel settings.
--
-- * Tema disimpan di settings (key 'tema') dan berlaku untuk SEMUA pengguna, termasuk halaman login.
-- * Yang boleh mengubah hanya MDM (kebijakan settings_write yang sudah ada); setiap perubahan tercatat di Jejak Audit.
-- * Halaman login dibuka sebelum masuk akun, jadi baris 'tema' (dan hanya baris itu) boleh dibaca tanpa login.
-- * Trigger memastikan nilainya hanya salah satu tema yang dikenal aplikasi.

insert into settings values ('tema', '"default"'::jsonb) on conflict (key) do nothing;

grant select on settings to anon;
drop policy if exists settings_read_tema on settings;
create policy settings_read_tema on settings for select to anon using (key = 'tema');

create or replace function settings_cek_tema() returns trigger language plpgsql as $$
begin
  if new.key = 'tema' and (jsonb_typeof(new.value) <> 'string'
     or (new.value #>> '{}') not in ('default', 'batik', 'natal', 'pahlawan', 'islami', 'imlek', 'nyepi')) then
    raise exception 'Tema tidak dikenal.';
  end if;
  return new;
end $$;
drop trigger if exists settings_cek_tema on settings;
create trigger settings_cek_tema before insert or update on settings for each row execute function settings_cek_tema();
