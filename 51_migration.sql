-- 51_migration.sql: titik koordinat cabang, dipakai tombol "Dekat cabang" di halaman Outlet. Jalankan sekali setelah 50.
alter table cabang add column if not exists lat double precision check (lat between -90 and 90);
alter table cabang add column if not exists long double precision check (long between -180 and 180);
