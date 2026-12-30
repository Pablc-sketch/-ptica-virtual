-- Prueba supabase/pendientes/03_panel_administracion.sql en un Postgres LOCAL desechable (scripts/probar-migracion-panel.sh).
-- Nunca contra la base real. Termina con PANEL_OK o con el primer fallo.
\set ON_ERROR_STOP on
insert into auth.users (id) values ('00000000-0000-4000-8000-00000000000a'), ('00000000-0000-4000-8000-00000000000b');
update public.profiles set role = 'admin' where id = '00000000-0000-4000-8000-00000000000a';
insert into public.products (id, slug, name, sku, pair_base_price_clp, is_sample, use) values
  ('10000000-0000-4000-8000-000000000001', 'uno', 'Uno', 'T-1', 28000, true, 'optical'),
  ('10000000-0000-4000-8000-000000000002', 'dos', 'Dos', 'T-2', 28000, true, 'solar');
insert into public.product_images (product_id, path, kind) select id, id || '/a.webp', 'retouched' from public.products;
update public.products set status = 'published';
insert into public.product_variants (id, product_id, color_name, color_hex, status) values
  ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'Negro', '#111111', 'published');

create or replace function pg_temp.as_user(p uuid) returns void language sql as $$ select set_config('request.jwt.claim.sub', coalesce(p::text, ''), false); $$;
create or replace function pg_temp.ok(c boolean, m text) returns void language plpgsql as $$ begin if c is not true then raise exception 'FALLO: %', m; end if; raise notice 'PASS %', m; end; $$;
create or replace function pg_temp.fails(q text, expected text, m text) returns void language plpgsql as $$
begin
  begin execute q; exception when others then
    if sqlerrm like '%' || expected || '%' then raise notice 'PASS %', m; return; end if;
    raise exception 'FALLO: % (error distinto: %)', m, sqlerrm;
  end;
  raise exception 'FALLO: % (no falló)', m;
end; $$;
create or replace function pg_temp.pedido(p_lens text, p_qty integer, p_mail text) returns uuid language sql as $$
  select order_id from public.place_store_order(
    case when p_lens is null then '10000000-0000-4000-8000-000000000002'::uuid else '10000000-0000-4000-8000-000000000001'::uuid end,
    case when p_lens is null then null else '20000000-0000-4000-8000-000000000001'::uuid end,
    p_lens, p_qty, 'Persona Prueba', p_mail, '+56 9 1111 1111', 'Metropolitana', 'Quilicura', 'Calle', '1', null, null); $$;
create temp table ids (k text primary key, id uuid);
grant all on ids to authenticated, anon;

-- Permisos
select pg_temp.as_user('00000000-0000-4000-8000-00000000000b');
set role authenticated;
select pg_temp.ok((select count(*) from public.store_settings) = 0, 'cliente no lee ajustes');
select pg_temp.fails($$insert into public.product_costs values ('10000000-0000-4000-8000-000000000001', 1)$$, 'row-level security', 'cliente no escribe costos');
select pg_temp.fails($$select public.admin_move_stock('10000000-0000-4000-8000-000000000001', null, 'entrada', 1, null, gen_random_uuid())$$, 'not_admin', 'cliente no mueve stock');
select pg_temp.fails($$select public.admin_claim_model_job(gen_random_uuid(), 30)$$, 'not_admin', 'cliente no gasta créditos 3D');
reset role;
set role anon;
select pg_temp.fails($$select * from public.store_settings$$, 'permission denied', 'anónimo no lee ajustes');
select pg_temp.fails($$select * from public.stock_items$$, 'permission denied', 'anónimo no lee stock');
select pg_temp.fails($$select public.admin_move_order(gen_random_uuid(), 'paid', 'ordered')$$, 'permission denied', 'anónimo no ejecuta cambios');
reset role;

-- Costos y stock
select pg_temp.as_user('00000000-0000-4000-8000-00000000000a');
set role authenticated;
update public.store_settings set cost_lens_basico = 3000, cost_lens_antirreflejo = 4000, cost_packaging = 500, cost_shipping = 4500, payment_fee_bp = 380 where id = 1;
insert into public.product_costs values ('10000000-0000-4000-8000-000000000001', 5500);
select pg_temp.ok(public.admin_move_stock('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 'entrada', 3, 'Compra', '30000000-0000-4000-8000-000000000001') = 3, 'entrada de 3');
select pg_temp.ok(public.admin_move_stock('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 'entrada', 3, 'Compra', '30000000-0000-4000-8000-000000000001') = 3, 'reenviar la misma entrada no duplica');
select pg_temp.ok((select count(*) from public.stock_movements) = 1, 'queda un solo movimiento');
select pg_temp.fails($$select public.admin_move_stock('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 'salida', 9, 'x', gen_random_uuid())$$, 'not_enough_stock', 'no deja stock negativo');
select pg_temp.fails($$select public.admin_move_stock('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 'salida', 1, ' ', gen_random_uuid())$$, 'reason_required', 'la salida exige motivo');
select pg_temp.fails($$select public.admin_move_stock('10000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000001', 'entrada', 1, null, gen_random_uuid())$$, 'variant_product_mismatch', 'el color debe ser del marco');
select pg_temp.fails($$update public.stock_items set on_hand = 99$$, 'permission denied', 'nadie cambia el saldo sin movimiento');
select pg_temp.fails($$insert into public.stock_movements (stock_item_id, kind, delta, balance_after) select id, 'entrada', 1, 1 from public.stock_items$$, 'permission denied', 'nadie inventa movimientos');

-- Venta: descuenta, congela costos y deja historial
insert into ids values ('a', pg_temp.pedido('antirreflejo', 2, 'a@prueba.cl'));
select pg_temp.fails($$update public.store_orders set status = 'paid'$$, 'permission denied', 'el estado no se cambia a mano');
select pg_temp.fails(format('select public.admin_move_order(%L, %L, %L)', id, 'pending_payment', 'paid'), 'note_required', 'marcar pagado a mano exige nota') from ids where k = 'a';
reset role;
select pg_temp.as_user(null);
set role anon;
select pg_temp.fails(format('select public.confirm_store_order_payment(%L, %L, %L, %L, %s)', 'malo', id, '1', 'approved', 76000), 'forbidden', 'secreto de pago sigue exigido') from ids where k = 'a';
reset role;
select pg_temp.ok(public.confirm_store_order_payment((select value from private.app_settings where key = 'payments_secret'), id, '123', 'approved', 76000) = 'paid', 'Mercado Pago confirma') from ids where k = 'a';
select pg_temp.ok((cost_frame_clp, cost_lens_clp, cost_packaging_clp, cost_shipping_clp, cost_fee_clp, stock_result) = (11000, 8000, 500, 4500, 2888, 'descontado'), 'costos: 2 marcos, 2 pares, un envío, comisión 3,80 % de 76.000') from public.store_order_private;
select pg_temp.ok((select on_hand from public.stock_items) = 1, 'venta descuenta 2');
select pg_temp.ok(public.confirm_store_order_payment((select value from private.app_settings where key = 'payments_secret'), id, '123', 'approved', 76000) = 'paid', 'aviso de pago repetido') from ids where k = 'a';
select pg_temp.ok((select on_hand from public.stock_items) = 1 and (select count(*) from public.store_order_events) = 1, 'aviso repetido no descuenta ni duplica historial');

-- Falta de stock no bloquea el pago
insert into ids values ('b', pg_temp.pedido('basico', 2, 'b@prueba.cl')), ('c', pg_temp.pedido(null, 1, 'c@prueba.cl'));
select public.confirm_store_order_payment((select value from private.app_settings where key = 'payments_secret'), id, '124', 'approved', case k when 'b' then 56000 else 28000 end) from ids where k in ('b', 'c');
select pg_temp.ok((select stock_result from public.store_order_private p join ids on ids.id = p.order_id where k = 'b') = 'faltante' and (select on_hand from public.stock_items) = 1, 'sin stock suficiente: pago entra y queda anotado');
select pg_temp.ok((select stock_result = 'sin_control' and cost_frame_clp is null and cost_lens_clp = 0 from public.store_order_private p join ids on ids.id = p.order_id where k = 'c'), 'costo desconocido queda vacío, no en cero');

-- Recorrido del panel
select pg_temp.as_user('00000000-0000-4000-8000-00000000000a');
set role authenticated;
select pg_temp.fails(format('select public.admin_move_order(%L, %L, %L)', id, 'pending_payment', 'ordered'), 'status_conflict', 'detecta que otra persona ya lo cambió') from ids where k = 'a';
select pg_temp.fails(format('select public.admin_move_order(%L, %L, %L)', id, 'paid', 'delivered'), 'invalid_transition', 'no salta a entregado') from ids where k = 'a';
select pg_temp.fails(format('select public.admin_move_order(%L, %L, %L)', id, 'paid', 'shipped'), 'carrier_required', 'despachar exige transporte') from ids where k = 'a';
select pg_temp.fails(format('select public.admin_move_order(%L, %L, %L)', id, 'paid', null), 'invalid_transition', 'estado nulo no pasa') from ids where k = 'a';
select pg_temp.ok(public.admin_move_order(id, 'paid', 'ordered') = 'ordered', 'pedido a importadora') from ids where k = 'a';
select pg_temp.ok(public.admin_move_order(id, 'ordered', 'shipped', null, 'Starken', 'AB-1234') = 'shipped', 'despachado') from ids where k = 'a';
select pg_temp.fails(format('select public.admin_move_order(%L, %L, %L, %L)', id, 'shipped', 'cancelled', 'x'), 'invalid_transition', 'lo despachado no se cancela directo') from ids where k = 'a';
select pg_temp.ok(public.admin_move_order(id, 'shipped', 'ordered', 'Me equivoqué') = 'ordered', 'corrige hacia atrás con nota') from ids where k = 'a';
select pg_temp.ok((select shipped_at is null from public.store_orders o join ids on ids.id = o.id where k = 'a'), 'corregir borra la fecha de despacho');
select pg_temp.ok(public.admin_move_order(id, 'ordered', 'cancelled', 'La persona se arrepintió') = 'cancelled', 'cancela con motivo') from ids where k = 'a';
select pg_temp.ok((select on_hand from public.stock_items) = 3, 'cancelar devuelve las 2 unidades');
select pg_temp.ok((select note from public.store_order_events order by id desc limit 1) = 'La persona se arrepintió', 'historial guarda el motivo');
select pg_temp.ok(public.admin_move_stock('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 'ajuste', 0, 'Conteo', gen_random_uuid()) = 0, 'conteo deja en cero');
select pg_temp.ok((select on_hand from public.stock_items) = 0 and (select sum(delta) from public.stock_movements) = 0, 'la suma de movimientos da el saldo');

-- Motor 3D
insert into public.model_jobs (id, product_id, origin, license, photo_paths, estimated_credits) values
  ('40000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'fotos', 'propia', '{a,b,c}', 30),
  ('40000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', 'fotos', 'propia', '{a,b,c,d}', 80),
  ('40000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000001', 'fotos', 'propia', '{a,b}', 30);
select pg_temp.ok(not public.admin_claim_model_job('40000000-0000-4000-8000-000000000001', 5), 'costo distinto al mostrado no se envía');
select pg_temp.ok(not public.admin_claim_model_job('40000000-0000-4000-8000-000000000003', 30), 'con 2 fotos no se envía');
select pg_temp.ok(public.admin_claim_model_job('40000000-0000-4000-8000-000000000001', 30), 'primer envío pasa');
select pg_temp.ok(not public.admin_claim_model_job('40000000-0000-4000-8000-000000000001', 30), 'segundo clic no vuelve a enviar');
select pg_temp.fails($$select public.admin_claim_model_job('40000000-0000-4000-8000-000000000002', 80)$$, 'credit_cap', 'tope mensual de créditos se respeta');
select pg_temp.fails($$update public.model_jobs set status = 'aprobado' where id = '40000000-0000-4000-8000-000000000002'$$, 'check', 'no se aprueba sin archivo');
reset role;

-- Quien compra con cuenta sigue viendo solo lo suyo y sin notas internas
select pg_temp.as_user('00000000-0000-4000-8000-00000000000b');
set role authenticated;
select pg_temp.ok((select count(*) from public.store_orders) = 0 and (select count(*) from public.store_order_private) = 0 and (select count(*) from public.store_order_events) = 0 and (select count(*) from public.model_jobs) = 0, 'cliente no ve pedidos ajenos, notas, historial ni modelos');
reset role;
do $$ begin raise notice 'PANEL_OK'; end $$;
