-- Tiga sistem kunjungan (migrasi 52). Pelaku: 1111 MDM, 4444 frontliner 0300-TMTB01.
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false) \gset
select sistem_kunjungan_set(null, 'SISIR') \gset
select set_config('request.jwt.claim.sub', '44444444-4444-4444-4444-444444444444', false) \gset
select 'U1 Sisir saja ditandai murni (harus true): ' || (jadwal_hari_ini()->>'murni');
insert into outlets(cabang_id,name,address,lat,long,kode_md,rayon) values ('cccccccc-cccc-cccc-cccc-cccccccccccc','Wr Berayon','x',-6.2,106.9,'0300-TMTB01',3);
select 'U2 outlet berayon tidak bertanda Sisir (harus true): ' || (sisir_pada is null) from outlets where name = 'Wr Berayon';
set role authenticated;
insert into daftar_sisir (outlet_id) select id from outlets where name = 'Wr Berayon';
select 'U3 outlet rayon ditolak di Sisir saja (harus 0): ' || count(*) from daftar_sisir d join outlets o on o.id = d.outlet_id where o.name = 'Wr Berayon';
reset role;
