"""Uji SQL: menjalankan database.sql di Postgres tertanam lalu skenario hak akses dan stok.
Pemakaian:  pip install pgserver   lalu   python tests/sql/run.py
Hasil dibaca dari teks di layar (tiap baris T.. menyebut yang diharapkan). Tidak menyentuh database Supabase Anda."""
import os, shutil, tempfile, pgserver
here = os.path.dirname(os.path.abspath(__file__)); root = os.path.abspath(os.path.join(here, '..', '..'))
s = pgserver.get_server(tempfile.mkdtemp(prefix='taskpro-test-'))
s.psql(f"\\set ON_ERROR_STOP on\n\\i {here}/00_stub.sql")
s.psql(f"\\set ON_ERROR_STOP on\n\\i {root}/database.sql")
s.psql(f"\\set ON_ERROR_STOP on\n\\i {root}/16_migration.sql")
s.psql(f"\\set ON_ERROR_STOP on\n\\i {root}/17_migration.sql")
s.psql(f"\\set ON_ERROR_STOP on\n\\i {root}/18_migration.sql")
s.psql(f"\\set ON_ERROR_STOP on\n\\i {root}/19_migration.sql")
s.psql(f"\\set ON_ERROR_STOP on\n\\i {root}/20_migration.sql")
s.psql(f"\\set ON_ERROR_STOP on\n\\i {root}/22_migration.sql")
s.psql(f"\\set ON_ERROR_STOP on\n\\i {root}/24_migration.sql")   # migrasi 16 sampai 19 dijalankan di atas database.sql, seperti di database sungguhan
print(s.psql(f"\\i {here}/10_test.sql"))
print(s.psql(f"\\i {here}/20_project_test.sql"))
print(s.psql(f"\\i {here}/30_focus_test.sql"))
print(s.psql(f"\\i {here}/40_v12_test.sql"))
print(s.psql(f"\\i {here}/50_v13_test.sql"))
print(s.psql(f"\\i {here}/60_v14_test.sql"))
print(s.psql(f"\\i {here}/70_v15_test.sql"))
print(s.psql(f"\\i {here}/80_v16_test.sql"))
print(s.psql(f"\\i {here}/90_v17_test.sql"))
print(s.psql(f"\\i {here}/95_v18_test.sql"))
print(s.psql(f"\\i {here}/96_v19_test.sql"))
print(s.psql(f"\\i {here}/98_v22_test.sql"))
print(s.psql(f"\\i {here}/99_v24_test.sql"))
