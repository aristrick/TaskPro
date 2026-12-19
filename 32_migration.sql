-- Migrasi 32: perbaikan Rekap frontliner. Jalankan sekali di Supabase -> SQL Editor.
-- Masalah: klik nama outlet di Rekap > (hari) menampilkan "Terjadi kesalahan", karena rekap_saya() tidak mengirim id dan rincian produk (prod) per outlet.
-- Perbaikan: rekap_saya() kini menyertakan id outlet dan daftar produk (nama, qty, nilai) di tiap outlet. Bentuk lain tidak berubah; izin eksekusi tetap.

create or replace function rekap_saya(p_from timestamptz) returns jsonb language sql stable as $$
  with v as (select v.id, v.outlet_id, (v.checkin_at at time zone cb.tz)::date as d from visits v join cabang cb on cb.id = v.cabang_id
             where v.frontliner_id = (select auth.uid()) and v.checkin_at >= p_from),
  sl as (select v.d, v.outlet_id, coalesce(o.name, '-') as oname, pr.product, s.is_focus, s.qty, s.value
         from sales s join v on v.id = s.visit_id join products pr on pr.id = s.product_id left join outlets o on o.id = v.outlet_id),
  dy as (select d, count(*) as visits from v group by d),
  oc as (select d, count(distinct outlet_id) as oc, sum(value) as value from sl group by d),
  pd as (select d, product, bool_or(is_focus) as focus, sum(qty) as qty, sum(value) as value, count(distinct outlet_id) as ec from sl group by d, product),
  od as (select d, outlet_id, min(oname) as nama, sum(value) as value from sl group by d, outlet_id),
  op as (select d, outlet_id, product, sum(qty) as qty, sum(value) as value from sl group by d, outlet_id, product)
  select coalesce(jsonb_object_agg(dy.d, jsonb_build_object('visits', dy.visits, 'oc', coalesce(oc.oc, 0), 'value', coalesce(oc.value, 0),
    'outlets', coalesce((select jsonb_agg(jsonb_build_object('id', od.outlet_id, 'name', od.nama, 'value', od.value,
        'prod', coalesce((select jsonb_agg(jsonb_build_object('name', op.product, 'qty', op.qty, 'value', op.value) order by op.value desc) from op where op.d = od.d and op.outlet_id = od.outlet_id), '[]'::jsonb)) order by od.value desc) from od where od.d = dy.d), '[]'::jsonb),
    'prod', coalesce((select jsonb_object_agg(pd.product, jsonb_build_object('qty', pd.qty, 'value', pd.value, 'focus', pd.focus, 'ec', pd.ec)) from pd where pd.d = dy.d), '{}'::jsonb))), '{}'::jsonb)
  from dy left join oc on oc.d = dy.d $$;
