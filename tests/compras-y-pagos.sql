-- Prueba supabase/pendientes/04_compras_y_pagos.sql con datos inventados en un Postgres LOCAL (scripts/probar-compras.sh). Nunca contra la base real.
\set ON_ERROR_STOP on
insert into auth.users (id, email) values ('00000000-0000-4000-8000-00000000000a', 'admin@ejemplo.invalid'), ('00000000-0000-4000-8000-00000000000b', 'ana@ejemplo.invalid'), ('00000000-0000-4000-8000-00000000000c', 'otro@ejemplo.invalid');
update public.profiles set role = 'admin' where id = '00000000-0000-4000-8000-00000000000a';
insert into public.products (id, slug, name, sku, pair_base_price_clp, is_sample, use) values
  ('10000000-0000-4000-8000-000000000001', 'uno', 'Uno', 'T-1', 28000, true, 'optical'), ('10000000-0000-4000-8000-000000000002', 'dos', 'Dos', 'T-2', 28000, true, 'solar'),
  ('10000000-0000-4000-8000-000000000003', 'tres', 'Tres', 'T-3', 28000, true, 'solar');
insert into public.product_images (product_id, path, kind) select id, id || '/a.webp', 'retouched' from public.products;
update public.products set status = 'published';
insert into public.product_variants (id, product_id, color_name, color_hex, status) values ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'Negro', '#111111', 'published');
update private.app_settings set value = 'secreto-local' where key = 'payments_secret';

create or replace function public.t_as(p uuid) returns void language sql as $$ select set_config('request.jwt.claim.sub', coalesce(p::text, ''), false); $$;
create or replace function public.t_ok(c boolean, m text) returns void language plpgsql as $$ begin if c is not true then raise exception 'FALLO: %', m; end if; raise notice 'PASS %', m; end; $$;
create or replace function public.t_eq(a anyelement, b anyelement, m text) returns void language plpgsql as $$ begin if a is distinct from b then raise exception 'FALLO: % (salió %, se esperaba %)', m, a, b; end if; raise notice 'PASS %', m; end; $$;
create or replace function public.t_fails(q text, expected text, m text) returns void language plpgsql as $$
begin
  begin execute q; exception when others then
    if sqlerrm like '%' || expected || '%' then raise notice 'PASS %', m; return; end if;
    raise exception 'FALLO: % (error distinto: %)', m, sqlerrm; end;
  raise exception 'FALLO: % (no falló)', m;
end; $$;
create or replace function public.t_line(p text, q integer default 1) returns jsonb language sql as $$ select case p
  when 'rx' then jsonb_build_object('product_id', '10000000-0000-4000-8000-000000000001', 'variant_id', '20000000-0000-4000-8000-000000000001', 'kind', 'receta', 'lens_option', 'antirreflejo', 'rx_use', 'lejos', 'quantity', q)
  when 'pantalla' then jsonb_build_object('product_id', '10000000-0000-4000-8000-000000000001', 'variant_id', '20000000-0000-4000-8000-000000000001', 'kind', 'sin_aumento', 'lens_option', 'filtro-azul', 'quantity', q)
  when 'sol' then jsonb_build_object('product_id', '10000000-0000-4000-8000-000000000002', 'variant_id', null, 'kind', 'sol', 'quantity', q)
  else jsonb_build_object('product_id', '10000000-0000-4000-8000-000000000003', 'variant_id', null, 'kind', 'sol', 'quantity', q) end $$;
-- Una receta inventada que cabe en el precio, para cada línea con aumento.
create or replace function public.t_rx(extra jsonb default '{}', pos integer default 1) returns jsonb language sql as $$ select jsonb_build_object('position', pos, 'source', 'escrita', 'consent_version', 'prueba', 'od_sph', '-1.25', 'od_cyl', '-0.50', 'od_axis', '90', 'oi_sph', '-1.00') || extra $$;
create or replace function public.t_auto(items jsonb) returns jsonb language sql as $$ select coalesce(jsonb_agg(public.t_rx('{}', n::integer)), '[]') from jsonb_array_elements(items) with ordinality e(v, n) where v ->> 'kind' = 'receta' $$;
create or replace function public.t_buy(items jsonb, total integer, mail text default 'ana@ejemplo.invalid', k uuid default gen_random_uuid(), ship uuid default '40000000-0000-4000-8000-000000000001', rx jsonb default null, conf boolean default true) returns uuid language plpgsql as $$ declare v uuid; begin
  v := (public.create_checkout_order('secreto-local', k, items, jsonb_build_object('name', 'Persona Prueba', 'email', mail, 'phone', '+56 9 1111 1111', 'region', 'Metropolitana', 'comuna', 'Quilicura', 'street', 'Calle', 'street_number', '1'), ship, total, coalesce(rx, public.t_auto(items))) ->> 'order_id')::uuid;
  -- Casi todas las pruebas hablan de otra cosa: el marco sin saldo se da por confirmado. conf => false lo deja como llega.
  if conf then update public.store_orders set stock_state = 'confirmado', reserved_until = case when rx_state in ('no_aplica', 'lista') then now() + interval '30 minutes' end, open_until = case when rx_state not in ('no_aplica', 'lista') then open_until end where id = v and stock_state = 'por_confirmar';
    update public.stock_reservations x set status = 'activa' from public.store_orders o where o.id = v and x.order_id = v and o.reserved_until is not null; end if;
  return v; end $$;
create or replace function public.t_pay(o uuid, id text, st text, extra jsonb default '{}') returns jsonb language sql as $$
  select public.record_store_payment('secreto-local', o, jsonb_build_object('id', id, 'status', st, 'method', 'debito', 'amount', (select total_clp from public.store_orders where store_orders.id = o), 'currency', 'CLP', 'live_mode', true,
    'updated_at', clock_timestamp(), 'approved_at', case when st in ('approved', 'refunded', 'charged_back') then now() end, 'refunded', 0, 'fee', 1200, 'net', 30000) || extra) $$;
create table public.t_ids (k text primary key, id uuid);
create or replace function public.t_id(p text) returns uuid language sql as $$ select id from public.t_ids where k = p $$;
create or replace function public.t_order(p uuid) returns public.store_orders language sql as $$ select * from public.store_orders where id = p $$;

-- Cerrado por defecto
select t_fails($$select t_buy(jsonb_build_array(t_line('sol')), 28000)$$, 'checkout_closed', 'parte cerrado');
select t_fails($$update public.store_settings set checkout_open = true$$, 'checkout_needs_prices', 'no abre sin confirmar precios');
insert into public.shipping_rates (id, method, region, label, price_clp, active) values ('40000000-0000-4000-8000-000000000001', 'despacho', 'Metropolitana', 'Despacho RM', 4000, true), ('40000000-0000-4000-8000-000000000002', 'despacho', 'Biobío', 'Despacho Biobío', 6000, true), ('40000000-0000-4000-8000-000000000003', 'retiro', null, 'Retiro', 0, false);
update public.store_settings set prices_confirmed = true, checkout_open = true, cost_lens_antirreflejo = 4000, cost_lens_filtro_azul = 7000, cost_packaging = 500, cost_shipping = 4500, payment_fee_bp = 380;
insert into public.product_costs values ('10000000-0000-4000-8000-000000000001', 5500), ('10000000-0000-4000-8000-000000000002', 5000);

-- Precio y datos los pone la base
select t_fails($$select t_buy(jsonb_build_array(t_line('sol')), 1000)$$, 'total_changed:32000', 'un total inventado por el cliente no pasa');
select t_fails($$select t_buy(jsonb_build_array(t_line('sol') || '{"unit_price": 1}'), 5)$$, 'total_changed:32000', 'el precio que mande el cliente se ignora');
select t_fails($$select t_buy(jsonb_build_array(t_line('sol') || '{"quantity": 0}'), 4000)$$, 'invalid_quantity', 'cantidad cero');
select t_fails($$select t_buy(jsonb_build_array(t_line('sol') || '{"quantity": 1.5}'), 4000)$$, 'invalid_quantity', 'cantidad con decimales');
select t_fails($$select t_buy(jsonb_build_array(t_line('sol') || '{"lens_option": "antirreflejo"}'), 32000)$$, 'lens_not_applicable', 'sol no lleva cristal');
select t_fails($$select t_buy(jsonb_build_array(t_line('rx') || '{"variant_id": null}'), 42000)$$, 'variant_required', 'exige elegir color');
select t_fails($$select t_buy(jsonb_build_array(t_line('rx') || '{"rx_use": null}'), 42000)$$, 'lens_required', 'receta exige lejos o cerca');
select t_fails($$select t_buy(jsonb_build_array(t_line('sol')), 34000, ship => '40000000-0000-4000-8000-000000000002')$$, 'shipping_not_available', 'tarifa de otra región');
select t_fails($$select t_buy(jsonb_build_array(t_line('sol')), 28000, ship => '40000000-0000-4000-8000-000000000003')$$, 'shipping_not_available', 'retiro apagado');
select t_fails($$select t_buy(jsonb_build_array(t_line('sol', 5), t_line('tres', 5), t_line('pantalla', 1)), 1)$$, 'too_many_units', 'tope de unidades');
select t_fails($$select public.create_checkout_order('otro', gen_random_uuid(), '[]', '{}', null, 1)$$, 'forbidden', 'sin el secreto del servidor no se crea');

-- Carrito mixto, totales exactos y misma compra enviada dos veces
insert into t_ids select 'mixto', t_buy(jsonb_build_array(t_line('rx'), t_line('rx'), t_line('pantalla'), t_line('sol')), 38000 * 2 + 38000 + 28000 + 4000, k => '50000000-0000-4000-8000-000000000001');
select t_eq((t_order(t_id('mixto'))).total_clp, 146000, 'total = líneas + despacho');
select t_eq((select sum(line_total_clp)::integer from public.store_order_items where order_id = t_id('mixto')), (t_order(t_id('mixto'))).subtotal_clp, 'subtotal = suma de líneas');
select t_eq((t_order(t_id('mixto'))).product_name, 'Uno y 3 más', 'resumen para el panel');
select t_eq(t_buy(jsonb_build_array(t_line('sol')), 32000, k => '50000000-0000-4000-8000-000000000001'), t_id('mixto'), 'el mismo envío no crea otro pedido');

-- Reserva y último marco
select t_as('00000000-0000-4000-8000-00000000000a');
set role authenticated;
select public.admin_move_stock('10000000-0000-4000-8000-000000000002', null, 'entrada', 1, 'Compra', gen_random_uuid());
reset role;
select t_as(null);
select t_eq((select state from public.store_availability(array['10000000-0000-4000-8000-000000000002']::uuid[])), 'ultimas', 'muestra últimas');
insert into t_ids select 'a', t_buy(jsonb_build_array(t_line('sol')), 32000, 'a@ejemplo.invalid');
select t_fails($$select t_buy(jsonb_build_array(t_line('sol')), 32000, 'b@ejemplo.invalid')$$, 'out_of_stock:1', 'el último marco queda apartado para la primera compra');
select t_fails($$select t_buy(jsonb_build_array(t_line('sol'), t_line('sol')), 60000, 'b@ejemplo.invalid')$$, 'out_of_stock', 'dos líneas del mismo marco suman');
select t_eq((select state from public.store_availability(array['10000000-0000-4000-8000-000000000002']::uuid[])), 'agotado', 'apartado se muestra agotado');
select t_eq((select on_hand from public.stock_items), 1, 'reservar no cambia el saldo');

-- Rechazado, reintento y aprobado
select t_eq(t_pay(t_id('a'), '101', 'rejected') ->> 'status', 'rejected', 'rechazado');
select t_eq((select count(*)::integer from public.stock_reservations where order_id = t_id('a') and status = 'activa'), 1, 'un rechazo no suelta el marco de inmediato');
select t_ok((public.renew_checkout('secreto-local', t_id('a'), (t_order(t_id('a'))).access_token) ->> 'total_clp')::integer = 32000, 'puede volver a pagar');
select t_fails($$select public.renew_checkout('secreto-local', t_id('a'), 'malo')$$, 'not_found', 'sin el enlace no se puede pagar');
select t_eq(t_pay(t_id('a'), '102', 'approved') ->> 'status', 'paid', 'aprobado al segundo intento');
select t_eq((select on_hand from public.stock_items), 0, 'descuenta una vez');
select t_eq((select count(*)::integer from public.lentia_outbox where order_id = t_id('a')), 1, 'una sola orden en la cola de Lentia');
select t_eq((select cost_fee_clp from public.store_order_private where order_id = t_id('a')), 1200, 'usa la comisión real');
select t_eq((select stock_result from public.store_order_private where order_id = t_id('a')), 'descontado', 'anota el descuento');

-- Avisos repetidos, atrasados y de otro estado
do $$ begin for i in 1..5 loop perform t_pay(t_id('a'), '102', 'approved'); end loop; end $$;
select t_eq((select on_hand from public.stock_items), 0, 'cinco avisos repetidos no descuentan de nuevo');
select t_eq((select count(*)::integer from public.stock_movements where kind = 'venta'), 1, 'un movimiento de venta');
select t_eq((select count(*)::integer from public.store_order_events where order_id = t_id('a') and to_status = 'paid'), 1, 'un solo evento de pago');
select t_eq((select count(*)::integer from public.lentia_outbox where order_id = t_id('a')), 1, 'la cola no se duplica');
select t_eq(t_pay(t_id('a'), '102', 'pending', '{"updated_at": "2020-01-01T00:00:00Z"}') ->> 'result', 'stale', 'un aviso atrasado no revierte');
select t_eq(t_pay(t_id('a'), '101', 'rejected') ->> 'status', 'paid', 'el rechazo anterior repetido no revierte');
select t_eq(t_pay(t_id('a'), '103', 'approved') ->> 'result', 'duplicate', 'segundo cobro se detecta');
select t_eq((select count(*)::integer from public.store_alerts where kind = 'pago_duplicado'), 1, 'segundo cobro avisa');
select t_eq((t_order(t_id('a'))).mp_payment_id, '102', 'el pedido conserva su pago');
select t_fails($$select t_pay(t_id('mixto'), '102', 'approved')$$, 'payment_order_mismatch', 'un pago no sirve para dos pedidos');

-- Montos, moneda y pagos de prueba
select t_eq(t_pay(t_id('mixto'), '201', 'approved', '{"amount": 100}') ->> 'problem', 'monto', 'monto distinto');
select t_eq(t_pay(t_id('mixto'), '202', 'approved', '{"currency": "USD"}') ->> 'problem', 'moneda', 'moneda distinta');
select t_eq(t_pay(t_id('mixto'), '203', 'approved', '{"live_mode": false}') ->> 'problem', 'modo_prueba', 'pago de prueba en modo real');
select t_eq((t_order(t_id('mixto'))).status, 'pending_payment', 'ninguno marca pagado');
select t_eq((select count(*)::integer from public.store_alerts where order_id = t_id('mixto')), 3, 'los tres avisan');
select t_fails($$select t_pay(t_id('mixto'), '204', 'approved', '{"amount": 146000.5}')$$, 'invalid_amount', 'monto con decimales');

-- Pendiente: guarda la reserva y luego se aprueba
select t_eq(t_pay(t_id('mixto'), '205', 'in_process') ->> 'payment_state', 'pendiente', 'pago en revisión');
select t_ok((t_order(t_id('mixto'))).reserved_until > now() + interval '1 day', 'alarga la reserva');
select t_fails($$select public.renew_checkout('secreto-local', t_id('mixto'), (t_order(t_id('mixto'))).access_token)$$, 'not_payable', 'con un pago en revisión no se cobra otro');
select t_eq(t_pay(t_id('mixto'), '205', 'approved') ->> 'status', 'paid', 'pendiente que se aprueba');
select t_eq((select cost_frame_clp from public.store_order_private where order_id = t_id('mixto')), 5500 * 3 + 5000, 'costo de marcos suma todas las líneas');
select t_eq((select cost_lens_clp from public.store_order_private where order_id = t_id('mixto')), 4000 * 2 + 7000, 'costo de cristales suma todas las líneas');

-- Devoluciones: parcial, total, tope y permisos
select t_as('00000000-0000-4000-8000-00000000000b');
set role authenticated;
select t_fails($$select public.admin_request_refund(gen_random_uuid(), t_id('a'), '102', 1000, 'Prueba')$$, 'not_admin', 'cliente no devuelve plata');
reset role;
select t_as('00000000-0000-4000-8000-00000000000a');
grant select on public.t_ids to authenticated;
set role authenticated;
select t_eq(public.admin_request_refund('60000000-0000-4000-8000-000000000001', t_id('a'), '102', 10000, 'Ajuste') ->> 'repeated', 'false', 'devolución parcial pedida');
select t_eq(public.admin_request_refund('60000000-0000-4000-8000-000000000001', t_id('a'), '102', 10000, 'Ajuste') ->> 'repeated', 'true', 'dos clics, una devolución');
select t_fails($$select public.admin_request_refund(gen_random_uuid(), t_id('a'), '102', 22001, 'Ajuste')$$, 'refund_too_high', 'no se devuelve más que lo pagado');
select t_fails($$select public.admin_request_refund(gen_random_uuid(), t_id('a'), '101', 1000, 'Ajuste')$$, 'payment_not_refundable', 'un rechazo no se devuelve');
reset role;
select public.record_refund_result('secreto-local', '60000000-0000-4000-8000-000000000001', 'aprobada', '9001');
select t_eq(t_pay(t_id('a'), '102', 'approved', '{"refunded": 10000}') ->> 'payment_state', 'devuelto_parcial', 'parcial');
select t_eq((t_order(t_id('a'))).status, 'paid', 'parcial no cancela');
select t_eq((select on_hand from public.stock_items), 0, 'parcial no mueve stock');
select t_pay(t_id('a'), '102', 'approved', '{"refunded": 10000}');
select t_eq((select count(*)::integer from public.lentia_outbox where order_id = t_id('a') and kind = 'devolucion'), 1, 'la devolución va una vez a Lentia');
select t_eq(t_pay(t_id('a'), '102', 'refunded', '{"refunded": 32000}') ->> 'status', 'cancelled', 'total cancela');
select t_eq((t_order(t_id('a'))).cancel_reason, 'refunded', 'motivo devuelto');
select t_eq((select on_hand from public.stock_items), 1, 'el marco vuelve una vez');
select t_pay(t_id('a'), '102', 'refunded', '{"refunded": 32000}');
select t_eq((select on_hand from public.stock_items), 1, 'repetido no vuelve a sumar');
select t_eq(t_pay(t_id('mixto'), '205', 'charged_back') ->> 'payment_state', 'contracargo', 'contracargo');
select t_eq((t_order(t_id('mixto'))).status, 'paid', 'contracargo no cambia el despacho, solo avisa');
select t_eq((select count(*)::integer from public.store_alerts where order_id = t_id('mixto') and kind = 'contracargo'), 1, 'contracargo avisa');

-- Vencimiento, pago tardío y pago de un pedido cancelado
insert into t_ids select 'vence', t_buy(jsonb_build_array(t_line('sol')), 32000, 'c@ejemplo.invalid');
update public.store_orders set reserved_until = now() - interval '1 hour' where id = t_id('vence');
update public.stock_reservations set expires_at = now() - interval '1 hour' where order_id = t_id('vence');
insert into t_ids select 'otro', t_buy(jsonb_build_array(t_line('sol')), 32000, 'd@ejemplo.invalid');
select t_ok(t_id('otro') is not null, 'reserva vencida se vende a otra persona sin esperar tareas');
select t_eq(public.expire_checkouts('secreto-local'), 1, 'cierra el vencido');
select t_eq((t_order(t_id('vence'))).cancel_reason, 'expired', 'motivo vencido');
select t_eq(t_pay(t_id('vence'), '301', 'approved') ->> 'status', 'paid', 'pago tardío se reconoce');
select t_eq((select stock_result from public.store_order_private where order_id = t_id('vence')), 'faltante', 'pero avisa que el marco es de otro');
select t_eq(t_pay(t_id('otro'), '302', 'approved') ->> 'status', 'paid', 'quien lo tenía apartado compra');
select t_eq((select on_hand from public.stock_items), 0, 'saldo final cero, nunca negativo');
insert into t_ids select 'cancelado', t_buy(jsonb_build_array(t_line('tres')), 32000, 'e@ejemplo.invalid');
select t_as('00000000-0000-4000-8000-00000000000a');
set role authenticated;
select public.admin_move_order(t_id('cancelado'), 'pending_payment', 'cancelled', 'No contesta');
reset role;
select t_eq(t_pay(t_id('cancelado'), '303', 'approved') ->> 'status', 'cancelled', 'pagar un cancelado no lo revive');
select t_eq((select count(*)::integer from public.store_alerts where order_id = t_id('cancelado') and kind = 'pago_en_cancelado'), 1, 'avisa que hay que devolver');

-- Cancelación manual de un pagado
select t_as('00000000-0000-4000-8000-00000000000a');
set role authenticated;
select public.admin_move_order(t_id('otro'), 'paid', 'cancelled', 'Se arrepintió');
reset role;
select t_eq((select on_hand from public.stock_items), 1, 'cancelar devuelve el marco');
select t_eq((select count(*)::integer from public.lentia_outbox where order_id = t_id('otro') and kind = 'anulacion'), 1, 'cancelar avisa a Lentia');

-- Un solo dueño del stock
set role authenticated;
select t_fails($$select public.admin_link_lentia('10000000-0000-4000-8000-000000000002', null, '70000000-0000-4000-8000-000000000001')$$, 'store_stock_not_empty', 'no vincula con saldo propio');
select public.admin_link_lentia('10000000-0000-4000-8000-000000000003', null, '70000000-0000-4000-8000-000000000003', 'Marco de prueba');
select t_fails($$select public.admin_move_stock('10000000-0000-4000-8000-000000000003', null, 'entrada', 1, null, gen_random_uuid())$$, 'managed_by_lentia', 'vinculado no lleva saldo en la tienda');
reset role;
insert into t_ids select 'lentia', t_buy(jsonb_build_array(t_line('tres', 2)), 60000, 'f@ejemplo.invalid');
select t_eq(public.checkout_lentia_lines('secreto-local', t_id('lentia')) #>> '{items,0,quantity}', '2', 'dice a Lentia qué apartar');
select public.cancel_unpaid_checkout('secreto-local', t_id('lentia'), 'lentia_sin_stock');
select t_eq((select kind from public.lentia_outbox where order_id = t_id('lentia')), 'liberar', 'cancelado sin pagar solo libera');

-- Cola: arriendo, reintentos y orden
select t_eq((select count(*)::integer from public.claim_lentia_jobs('secreto-local', 50, t_id('a'))), 1, 'la devolución espera a la venta');
select t_eq((select count(*)::integer from public.claim_lentia_jobs('secreto-local', 50, t_id('a'))), 0, 'dos procesos no toman el mismo trabajo');
select t_eq(public.finish_lentia_job('secreto-local', (select id from public.lentia_outbox where order_id = t_id('a') and kind = 'venta'), false, null, 'pago_sin_archivo'), 'pendiente', 'un fallo pasajero reintenta');
select t_ok((select next_attempt_at > now() from public.lentia_outbox where order_id = t_id('a') and kind = 'venta'), 'espera antes de reintentar');
select t_eq(public.finish_lentia_job('secreto-local', (select id from public.lentia_outbox where order_id = t_id('a') and kind = 'venta'), true, '{"folio": 7}'), 'hecho', 'queda hecho con su folio');
select t_eq((select string_agg(kind, ',') from public.claim_lentia_jobs('secreto-local', 50, t_id('a'))), 'devolucion,devolucion', 'después van las devoluciones, y la anulación al final');
select t_eq(public.finish_lentia_job('secreto-local', (select id from public.lentia_outbox where order_id = t_id('vence') and kind = 'venta'), false, null, 'total_no_cuadra', false), 'revisar', 'un error de datos no se repite');
select t_eq((select count(*)::integer from public.store_alerts where order_id = t_id('vence') and kind = 'lentia'), 1, 'y avisa');

-- Quién puede ver qué
select t_as(null);
set role anon;
select t_fails('select * from public.store_orders', 'permission denied', 'anónimo no lista pedidos');
select t_fails('select * from public.store_order_items', 'permission denied', 'anónimo no lista líneas');
select t_fails('select * from public.store_payments', 'permission denied', 'anónimo no ve pagos');
select t_fails('select * from public.store_settings', 'permission denied', 'anónimo no ve costos');
select t_fails('select * from public.store_reconciliation', 'permission denied', 'anónimo no ve el cuadre');
select t_fails($$select public.record_store_payment('adivino', gen_random_uuid(), '{}')$$, 'forbidden', 'nadie confirma pagos sin el secreto');
select t_fails($$select * from public.claim_lentia_jobs('adivino')$$, 'forbidden', 'nadie lee la cola sin el secreto');
select t_ok(public.get_store_order(gen_random_uuid(), 'x') is null, 'sin enlace no hay pedido');
select t_eq((select count(*)::integer from public.shipping_rates), 2, 'anónimo ve solo tarifas activas');
reset role;
insert into t_ids select 'propio', t_buy(jsonb_build_array(t_line('rx')), 42000, 'ana@ejemplo.invalid');
create table public.t_tok as select access_token from public.store_orders where id = t_id('propio'); grant select on public.t_tok to authenticated;
select t_as('00000000-0000-4000-8000-00000000000b');
insert into public.prescriptions (id, user_id, path, consent_at, consent_version) values ('80000000-0000-4000-8000-00000000000b', '00000000-0000-4000-8000-00000000000b', '00000000-0000-4000-8000-00000000000b/80000000-0000-4000-8000-00000000000b.pdf', now(), '1');
insert into public.prescriptions (id, user_id, path, consent_at, consent_version) values ('80000000-0000-4000-8000-00000000000c', '00000000-0000-4000-8000-00000000000c', '00000000-0000-4000-8000-00000000000c/80000000-0000-4000-8000-00000000000c.pdf', now(), '1');
set role authenticated;
select t_eq((select count(*)::integer from public.store_orders), 0, 'una compra sin cuenta no aparece por el correo');
select t_eq(public.claim_store_order(t_id('propio'), 'malo'), false, 'no se reclama sin el enlace');
select t_eq(public.claim_store_order(t_id('propio'), (select access_token from public.t_tok)), true, 'con el enlace se suma a la cuenta');
select t_eq((select count(*)::integer from public.store_order_items), 1, 've sus líneas');
select t_eq((select count(*)::integer from public.store_payments), 0, 'cliente no ve pagos ni comisiones');
select t_eq((select count(*)::integer from public.store_alerts), 0, 'cliente no ve avisos');
select t_fails($$update public.store_orders set status = 'paid'$$, 'permission denied', 'cliente no se marca pagado');
reset role;
select t_as('00000000-0000-4000-8000-00000000000c');
set role authenticated;
select t_eq((select count(*)::integer from public.store_orders), 0, 'otra persona no ve el pedido');
select t_eq((select count(*)::integer from public.store_order_items), 0, 'ni sus líneas');
select t_eq(public.claim_store_order(t_id('propio'), (select access_token from public.t_tok)), false, 'un pedido reclamado no cambia de dueño');
select t_eq((select count(*)::integer from public.prescriptions where id = '80000000-0000-4000-8000-00000000000b'), 0, 'ni su receta');
select t_eq((select count(*)::integer from public.store_reconciliation), 0, 'ni el cuadre');
reset role;

-- Rol de ventas: prepara y despacha, pero no ve dinero ni lo devuelve
insert into auth.users (id, email) values ('00000000-0000-4000-8000-00000000000d', 'ventas@ejemplo.invalid');
update public.profiles set role = 'ventas' where id = '00000000-0000-4000-8000-00000000000d';
select t_as('00000000-0000-4000-8000-00000000000d');
set role authenticated;
select t_ok((select count(*) from public.store_orders) > 1, 'ventas ve los pedidos después de la 04');
select t_ok((select count(*) from public.store_order_items where order_id = t_id('mixto')) = 4, 'ventas ve cada línea del pedido');
select t_eq((select count(*)::integer from public.store_payments), 0, 'ventas no ve pagos ni comisiones');
select t_eq((select count(*)::integer from public.store_refunds), 0, 'ventas no ve devoluciones');
select t_eq((select count(*)::integer from public.store_reconciliation), 0, 'ventas no ve el cuadre');
select t_eq((select count(*)::integer from public.store_order_private), 0, 'ventas no ve costos');
select t_eq((select count(*)::integer from public.store_alerts) + (select count(*)::integer from public.lentia_outbox) + (select count(*)::integer from public.lentia_links), 0, 'ventas no ve avisos de dinero ni la cola de Lentia');
select t_eq((select count(*)::integer from public.prescriptions), 0, 'ventas no ve recetas');
select t_fails($$select public.admin_request_refund(gen_random_uuid(), t_id('mixto'), '205', 1000, 'Prueba')$$, 'not_admin', 'ventas no devuelve dinero');
select t_fails($$select public.admin_move_order(t_id('mixto'), 'paid', 'cancelled', 'Prueba')$$, 'not_admin', 'ventas no cancela un pagado');
select t_fails($$select public.admin_link_lentia('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', gen_random_uuid())$$, 'not_admin', 'ventas no vincula marcos');
select t_fails($$select public.admin_retry_lentia(1)$$, 'not_admin', 'ventas no reintenta la cola');
do $$ declare n integer; begin update public.shipping_rates set price_clp = 0; get diagnostics n = row_count; perform public.t_ok(n = 0, 'ventas no cambia tarifas'); end $$;
select t_eq(public.admin_move_order(t_id('mixto'), 'paid', 'ordered'), 'ordered', 'ventas prepara un pedido pagado');
select t_eq(public.admin_move_order(t_id('mixto'), 'ordered', 'shipped', null, 'Starken'), 'shipped', 'y lo despacha');
reset role;
select t_eq((select count(*)::integer from public.lentia_outbox where order_id = t_id('mixto')), 1, 'preparar y despachar no repite la venta en Lentia');

-- ---------- Receta antes de pagar ----------
create or replace function public.t_new(rx jsonb, use text default 'lejos', lens text default 'antirreflejo', mail text default null) returns uuid language sql as $$
  select public.t_buy(jsonb_build_array(public.t_line('rx') || jsonb_build_object('rx_use', use, 'lens_option', lens)), 32000 + case lens when 'antirreflejo' then 10000 when 'filtro-azul' then 20000 else 0 end, coalesce(mail, gen_random_uuid() || '@ejemplo.invalid'), rx => rx) $$;
create or replace function public.t_state(rx jsonb, use text default 'lejos', lens text default 'antirreflejo') returns text language sql as $$ select (public.t_order(public.t_new(jsonb_build_array(rx), use, lens))).rx_state $$;
create or replace function public.t_tok(p text) returns text language sql security definer as $$ select access_token from public.store_orders where id = public.t_id(p) $$;
create or replace function public.t_has_rx(p text) returns integer language sql security definer as $$ select count(*)::integer from private.order_rx where order_id = public.t_id(p) $$;
create or replace function public.t_photo(extra jsonb default '{}') returns jsonb language sql as $$ select jsonb_build_object('position', 1, 'source', 'foto', 'consent_version', 'prueba', 'file', encode(decode('ffd8ffe0', 'hex') || convert_to(repeat('x', 200), 'UTF8'), 'base64')) || extra $$;
select t_as(null);
select t_fails($$select t_new('[]')$$, 'rx_required:1', 'sin receta no hay pedido');
select t_fails($$select public.create_checkout_order('secreto-local', gen_random_uuid(), jsonb_build_array(t_line('rx')), '{"name":"Persona","email":"sin@ejemplo.invalid","phone":"+56 9 1111 1111","region":"Metropolitana","comuna":"Quilicura","street":"Calle","street_number":"1"}', '40000000-0000-4000-8000-000000000001', 42000)$$, 'rx_required:1', 'ni aunque el servidor no la mande');
select t_eq((select count(*)::integer from public.store_orders where buyer_email = 'sin@ejemplo.invalid'), 0, 'y no queda un pedido a medias');
select t_fails($$select t_new(jsonb_build_array(t_rx('{"oi_sph": null}')))$$, 'rx_required:1', 'falta un ojo');
select t_fails($$select t_new(jsonb_build_array(t_rx('{"od_axis": null}')))$$, 'rx_required:1', 'cilindro sin eje');
select t_fails($$select t_new(jsonb_build_array(t_rx('{"od_sph": "-1.30"}')))$$, 'invalid_rx', 'fuera de los pasos de 0,25');
select t_fails($$select t_new(jsonb_build_array(t_rx('{"od_sph": "1; drop"}')))$$, 'invalid_rx', 'texto en vez de número');
select t_fails($$select t_new(jsonb_build_array(t_rx('{"od_axis": "181"}')))$$, 'invalid_rx', 'eje imposible');
select t_fails($$select t_new(jsonb_build_array(t_rx('{"consent_version": ""}')))$$, 'rx_consent', 'sin consentimiento no se guarda');
select t_fails($$select t_new(jsonb_build_array(t_photo('{"file": "aG9sYQ=="}')))$$, 'rx_file', 'un archivo que no es foto ni PDF');
select t_fails($$select t_new(jsonb_build_array(t_photo('{"file": "***"}')))$$, 'rx_file', 'un archivo dañado');
select t_eq(t_state(t_rx()), 'lista', 'una graduación baja se paga al tiro');
select t_eq(t_state(t_rx('{"od_sph": "-4.00", "od_cyl": "-2.00", "oi_sph": "+4.00"}'::jsonb || '{"oi_sph": "4.00"}')), 'lista', 'el borde del tope cabe');
select t_eq(t_state(t_rx('{"od_sph": "-4.25"}')), 'por_revisar', 'una esfera más alta no');
select t_eq(t_state(t_rx('{"oi_sph": "4.25"}')), 'por_revisar', 'basta un ojo');
select t_eq(t_state(t_rx('{"od_cyl": "-2.25"}')), 'por_revisar', 'un cilindro más alto no');
select t_eq(t_state(t_rx('{"od_sph": "4.00", "od_cyl": "2.00"}')), 'por_revisar', 'con cilindro positivo se prueba el cristal equivalente');
select t_eq(t_state(t_rx('{"od_sph": "-4.00", "od_cyl": "2.00"}')), 'lista', 'y si el equivalente es menor, cabe');
select t_eq(t_state(t_rx('{"prism": true}')), 'por_revisar', 'prisma');
select t_eq(t_state(t_rx(), 'cerca'), 'por_revisar', 'de cerca sin adición');
select t_eq(t_state(t_rx('{"od_sph": "1.50", "od_cyl": null, "od_axis": null, "oi_sph": "1.50", "od_add": "2.50", "oi_add": "2.50"}'), 'cerca'), 'lista', 'de cerca suma la adición y cabe');
select t_eq(t_state(t_rx('{"od_sph": "2.00", "od_cyl": null, "od_axis": null, "oi_sph": "2.00", "od_add": "2.50", "oi_add": "2.50"}'), 'cerca'), 'por_revisar', 'de cerca suma la adición y no cabe');
select t_eq(t_state(t_rx(), 'lejos', 'basico'), 'por_revisar', 'un cristal sin tope confirmado siempre se revisa');
select t_eq(t_state(t_rx(), 'lejos', 'filtro-azul'), 'lista', 'filtro azul con su tope');
select t_eq(t_state(t_photo()), 'por_revisar', 'una foto sola se revisa');
update public.store_settings set rx_max_sph_antirreflejo = 6;
select t_eq(t_state(t_rx('{"od_sph": "-5.00"}')), 'lista', 'el tope se cambia sin tocar el código');
update public.store_settings set rx_max_sph_antirreflejo = null;
select t_eq(t_state(t_rx()), 'por_revisar', 'sin tope, todo se revisa');
update public.store_settings set rx_max_sph_antirreflejo = 4;
select t_fails($$select t_buy(jsonb_build_array(t_line('rx'), t_line('pantalla'), t_line('rx') || '{"lens_option": "filtro-azul"}'), 28000 * 3 + 40000 + 4000, 'dos@ejemplo.invalid', rx => jsonb_build_array(t_rx()))$$, 'rx_required:3', 'cada par con aumento pide la suya');
select t_eq((t_order(t_buy(jsonb_build_array(t_line('rx'), t_line('rx') || '{"lens_option": "filtro-azul"}'), 28000 * 2 + 30000 + 4000, 'tres@ejemplo.invalid', rx => jsonb_build_array(t_rx(), t_rx('{"od_sph": "-9.00"}', 2))))).rx_state, 'por_revisar', 'si un par no cabe, el pedido entero espera');
select t_eq((t_order(t_buy(jsonb_build_array(t_line('pantalla')), 42000, 'cuatro@ejemplo.invalid'))).rx_state, 'no_aplica', 'los de pantalla no piden receta');
do $$ declare v jsonb := jsonb_build_array(public.t_rx('{"od_sph": "-7.77"}')); begin
  begin perform public.t_new(v); exception when others then
    declare d text; h text; c text; begin get stacked diagnostics d = pg_exception_detail, h = pg_exception_hint, c = pg_exception_context;
      perform public.t_ok(sqlerrm = 'invalid_rx' and coalesce(d, '') || coalesce(h, '') || c not like '%7.77%' , 'el error no repite la graduación'); end; end;
end $$;

-- Por revisar: no aparta, no abre cobro y nadie se la salta
insert into public.product_variants (id, product_id, color_name, color_hex, status) values ('20000000-0000-4000-8000-000000000009', '10000000-0000-4000-8000-000000000001', 'Verde', '#113311', 'published');
select t_as('00000000-0000-4000-8000-00000000000a');
select public.admin_move_stock('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000009', 'entrada', 1, 'Compra', gen_random_uuid());
select t_as(null);
insert into t_ids select 'rev', t_buy(jsonb_build_array(t_line('rx') || '{"variant_id": "20000000-0000-4000-8000-000000000009"}', t_line('pantalla')), 80000, 'rev@ejemplo.invalid', rx => jsonb_build_array(t_rx('{"od_sph": "-6.00", "pd": "62"}')));
select t_eq((select status from public.stock_reservations where order_id = t_id('rev')), 'liberada', 'mientras se revisa no se aparta el marco');
select t_ok((t_order(t_id('rev'))).open_until > now() + interval '6 days' and (t_order(t_id('rev'))).reserved_until is null, 'espera la revisión, no la media hora del pago');
select t_eq(public.expire_checkouts('secreto-local') >= 0 and (t_order(t_id('rev'))).status = 'pending_payment', true, 'la tarea no lo vence antes de tiempo');
select t_fails($$select public.renew_checkout('secreto-local', t_id('rev'), t_tok('rev'))$$, 'rx_pending', 'no se puede pagar por revisar');
select public.set_checkout_preference('secreto-local', t_id('rev'), 'colada');
select t_ok((t_order(t_id('rev'))).mp_preference_id is null, 'ni queda anotado un cobro');
select t_fails($$select public.submit_order_rx('secreto-local', t_id('rev'), t_tok('rev'), jsonb_build_array(t_rx()))$$, 'rx_not_expected', 'no se cambia por otra más baja para saltar la revisión');
select t_ok(public.get_store_order(t_id('rev'), t_tok('rev'))::text not like '%-6%', 'el enlace del pedido no muestra la graduación');
select t_eq(public.get_store_order(t_id('rev'), t_tok('rev')) ->> 'rx_state', 'por_revisar', 'solo su estado');

-- Quién la ve
create table public.t_line_id as select i.id from public.store_order_items i where i.order_id = t_id('rev') and i.position = 1; grant select on public.t_line_id to anon, authenticated; grant select on public.t_ids to anon;
set role anon;
select t_fails('select * from private.order_rx', 'permission denied', 'anónimo no lee recetas');
select t_fails($$select public.admin_order_rx(t_id('rev'))$$, 'permission denied', 'ni las pide');
select t_fails($$select public.admin_order_rx_file((select id from t_line_id))$$, 'permission denied', 'ni su archivo');
select t_fails($$select public.submit_order_rx('adivino', t_id('rev'), 'x', '[]')$$, 'forbidden', 'ni las cambia sin el servidor');
reset role;
do $$ declare u uuid; n text; begin
  foreach u in array array['00000000-0000-4000-8000-00000000000b', '00000000-0000-4000-8000-00000000000d']::uuid[] loop
    n := case when u::text like '%b' then 'otro cliente' else 'ventas' end; perform public.t_as(u); set local role authenticated;
    perform public.t_fails('select * from private.order_rx', 'permission denied', n || ' no lee recetas');
    perform public.t_fails('select * from private.order_rx_log', 'permission denied', n || ' no lee el registro');
    perform public.t_fails($q$select public.admin_order_rx(t_id('rev'))$q$, 'not_admin', n || ' no ve la receta de un pedido');
    perform public.t_fails($q$select public.admin_order_rx_file((select id from t_line_id))$q$, 'not_admin', n || ' no ve la foto');
    perform public.t_fails($q$select public.admin_confirm_order_rx(t_id('rev'), 80000, '{}')$q$, 'not_admin', n || ' no confirma precios');
    perform public.t_fails($q$select public.admin_ask_order_rx(t_id('rev'), 'Mande otra')$q$, 'not_admin', n || ' no pide otra receta');
    reset role;
  end loop;
end $$;
select t_as('00000000-0000-4000-8000-00000000000a');
set role authenticated;
select t_fails('select * from private.order_rx', 'permission denied', 'administración tampoco la lee directo');
select t_eq(public.admin_order_rx(t_id('rev')) #>> '{items,0,od,sph}', '-6.00', 'administración la ve por su función');
select t_eq(public.admin_order_rx(t_id('rev')) #>> '{items,0,reason}', 'fuera', 'y por qué quedó por revisar');
select t_eq(public.admin_order_rx(t_id('rev')) #>> '{log,0,actor}', '00000000-0000-4000-8000-00000000000a', 'queda registro de quién la miró');
select t_fails($$select public.admin_move_order(t_id('rev'), 'pending_payment', 'paid', 'Transferencia')$$, 'rx_pending', 'marcar pagado a mano no salta la revisión');
select t_fails($$select public.admin_confirm_order_rx(t_id('rev'), 1, '{}')$$, 'status_conflict', 'confirma sobre el total que está viendo');
select t_fails($$select public.admin_confirm_order_rx(t_id('rev'), 80000, '{}')$$, 'invalid_price', 'exige un precio por par');
select t_eq(public.admin_confirm_order_rx(t_id('rev'), 80000, jsonb_build_object((select id from t_line_id)::text, 45000)), 87000, 'confirma el precio con la receta');
select t_fails($$select public.admin_confirm_order_rx(t_id('rev'), 87000, jsonb_build_object((select id from t_line_id)::text, 1))$$, 'status_conflict', 'el precio confirmado no se mueve');
reset role;
select t_as(null);
select t_eq((t_order(t_id('rev'))).subtotal_clp, 83000, 'el total nuevo cuadra con sus líneas');
select t_eq((public.get_store_order(t_id('rev'), t_tok('rev')) ->> 'total_before_rx')::integer, 80000, 'quien compra ve el precio anterior y el nuevo');
select t_eq((public.renew_checkout('secreto-local', t_id('rev'), t_tok('rev')) ->> 'total_clp')::integer, 87000, 'recién ahora puede pagar, y el total nuevo');
select t_eq((select status from public.stock_reservations where order_id = t_id('rev')), 'activa', 'y se aparta el marco');
select t_eq(t_pay(t_id('rev'), '501', 'approved', '{"amount": 80000}') ->> 'problem', 'monto', 'pagar el precio viejo no sirve');
update public.store_orders set reserved_until = now() - interval '1 hour' where id = t_id('rev');
select public.expire_checkouts('secreto-local');
select t_eq((t_order(t_id('rev'))).status, 'pending_payment', 'con precio confirmado, no pagar en media hora no lo cierra');
select t_eq(t_pay(t_id('rev'), '502', 'approved') ->> 'status', 'paid', 'pagado con el precio confirmado');
select t_eq((select payload #>> '{items,0,unit_price}' from public.claim_lentia_jobs('secreto-local', 50, t_id('rev'))), '45000', 'Lentia recibe el precio confirmado');
select t_eq(t_has_rx('rev'), 1, 'pagado conserva su receta');

-- Pedir otra: se borra la que no sirve
insert into t_ids select 'foto', t_new(jsonb_build_array(t_photo()), mail => 'foto@ejemplo.invalid');
select t_as('00000000-0000-4000-8000-00000000000a');
set role authenticated;
select t_eq((public.admin_order_rx_file(((public.admin_order_rx(t_id('foto')) #>> '{items,0,item_id}'))::uuid)) ->> 'mime', 'image/jpeg', 'administración abre la foto');
select t_fails($$select public.admin_ask_order_rx(t_id('foto'), '')$$, 'reason_required', 'pedir otra exige decir por qué');
select public.admin_ask_order_rx(t_id('foto'), 'La foto salió borrosa');
reset role;
select t_as(null);
select t_eq(t_has_rx('foto'), 0, 'la foto que no servía se borra');
select t_eq(public.get_store_order(t_id('foto'), t_tok('foto')) ->> 'rx_message', 'La foto salió borrosa', 'quien compra ve el motivo');
select t_fails($$select public.renew_checkout('secreto-local', t_id('foto'), t_tok('foto'))$$, 'rx_pending', 'sin receta nueva no paga');
select t_fails($$select public.submit_order_rx('secreto-local', t_id('foto'), 'malo', jsonb_build_array(t_rx()))$$, 'not_found', 'sin el enlace no se manda otra');
select t_eq(public.submit_order_rx('secreto-local', t_id('foto'), t_tok('foto'), jsonb_build_array(t_rx())), 'lista', 'la nueva cabe');
select t_ok((public.renew_checkout('secreto-local', t_id('foto'), t_tok('foto')) ->> 'total_clp')::integer = 42000, 'y puede pagar al precio publicado');

-- Compras que no se terminan
select t_eq(public.buyer_cancel_order(t_id('foto'), 'malo'), false, 'sin el enlace nadie cancela');
select t_eq(public.buyer_cancel_order(t_id('foto'), t_tok('foto')), true, 'quien compra puede desistir');
select t_eq(t_has_rx('foto'), 0, 'y su receta se borra en el acto');
select t_eq((t_order(t_id('foto'))).cancel_reason, 'comprador', 'queda el motivo');
insert into t_ids select 'olvido', t_new(jsonb_build_array(t_photo()), mail => 'olvido@ejemplo.invalid');
update public.store_orders set open_until = now() - interval '1 hour' where id = t_id('olvido');
select public.expire_checkouts('secreto-local');
select t_eq((t_order(t_id('olvido'))).cancel_reason, 'expired', 'pasado el plazo se cierra');
select t_eq(t_has_rx('olvido'), 1, 'la receta espera unos días por si entra un pago tardío');
update public.store_orders set rx_purge_at = now() - interval '1 minute' where id = t_id('olvido');
select public.expire_checkouts('secreto-local');
select t_eq(t_has_rx('olvido'), 0, 'y después se borra con su archivo');
select t_eq(t_pay(t_id('olvido'), '503', 'approved') ->> 'status', 'paid', 'un pago muy tardío igual se reconoce');
select t_eq((select count(*)::integer from public.store_alerts where order_id = t_id('olvido') and kind = 'receta'), 1, 'pero avisa que falta la receta');
select t_eq(public.get_store_order(t_id('olvido'), t_tok('olvido')) ->> 'has_prescription', 'false', 'y la vuelve a pedir');
select t_eq(public.submit_order_rx('secreto-local', t_id('olvido'), t_tok('olvido'), jsonb_build_array(t_rx('{"od_sph": "-8.00"}'))), 'por_revisar', 'la recibe aunque ya esté pagado');
select t_as('00000000-0000-4000-8000-00000000000a');
select t_eq(public.admin_confirm_order_rx(t_id('olvido'), 42000, '{}'), 42000, 'revisarla después de pagado no cambia el precio');
select t_as(null);
insert into t_ids select 'corta', t_new(jsonb_build_array(t_rx()), mail => 'corta@ejemplo.invalid');
select public.cancel_unpaid_checkout('secreto-local', t_id('corta'), 'expired');
select t_eq(t_has_rx('corta'), 0, 'si nunca se abrió un cobro, se borra de inmediato');

-- La de la cuenta: solo la propia
select t_fails($$select t_new('[{"position": 1, "source": "cuenta", "consent_version": "p", "prescription_id": "80000000-0000-4000-8000-00000000000b"}]')$$, 'rx_required', 'sin sesión no se usa la receta de una cuenta');
select t_as('00000000-0000-4000-8000-00000000000c');
select t_fails($$select t_new('[{"position": 1, "source": "cuenta", "consent_version": "p", "prescription_id": "80000000-0000-4000-8000-00000000000b"}]')$$, 'rx_required', 'ni la de otra persona');
select t_as('00000000-0000-4000-8000-00000000000b');
select t_eq((t_order(t_new('[{"position": 1, "source": "cuenta", "consent_version": "p", "prescription_id": "80000000-0000-4000-8000-00000000000b"}]'))).rx_state, 'por_revisar', 'la propia sí, y se revisa');
-- Tope a las fotos sin pagar
select t_as(null);
update private.order_rx set file_bytes = 104857600 where file is not null and order_item_id = (select order_item_id from private.order_rx where file is not null limit 1);
select t_fails($$select t_new(jsonb_build_array(t_photo()))$$, 'rx_storage', 'nadie llena la base con fotos');
select t_eq(t_state(t_rx()), 'lista', 'escribir la graduación sigue funcionando');

-- ---------- Un marco sin stock conocido no se cobra ----------
select t_as(null);
select t_fails($$select t_buy(jsonb_build_array(t_line('rx', 2)), 80000, 'doble@ejemplo.invalid')$$, 'invalid_quantity', 'dos pares con receta no caben en una línea');
select t_ok(t_buy(jsonb_build_array(t_line('rx'), t_line('rx')), 80000, 'doble@ejemplo.invalid', rx => jsonb_build_array(t_rx(), t_rx('{"od_sph": "-2.00"}', 2))) is not null, 'cada uno con la suya, sí');
insert into public.products (id, slug, name, sku, pair_base_price_clp, is_sample, use) values ('10000000-0000-4000-8000-000000000005', 'cinco', 'Cinco', 'T-5', 28000, true, 'solar');
insert into public.product_images (product_id, path, kind) values ('10000000-0000-4000-8000-000000000005', 'cinco/a.webp', 'retouched');
update public.products set status = 'published' where slug = 'cinco';
create or replace function public.t_cinco(q integer default 1) returns jsonb language sql as $$ select jsonb_build_object('product_id', '10000000-0000-4000-8000-000000000005', 'variant_id', null, 'kind', 'sol', 'quantity', q) $$;
insert into t_ids select 'sinstock', t_buy(jsonb_build_array(t_cinco()), 32000, 'ss@ejemplo.invalid', conf => false);
select t_eq((t_order(t_id('sinstock'))).stock_state, 'por_confirmar', 'sin saldo ni vínculo queda por confirmar');
select t_ok((t_order(t_id('sinstock'))).reserved_until is null and (t_order(t_id('sinstock'))).open_until > now() + interval '6 days', 'y espera días, no media hora');
select t_fails($$select public.renew_checkout('secreto-local', t_id('sinstock'), t_tok('sinstock'))$$, 'stock_pending', 'no se puede pagar');
select public.set_checkout_preference('secreto-local', t_id('sinstock'), 'colada');
select t_ok((t_order(t_id('sinstock'))).mp_preference_id is null, 'ni se anota un cobro');
select t_eq(public.get_store_order(t_id('sinstock'), t_tok('sinstock')) ->> 'stock_state', 'por_confirmar', 'quien compra lo sabe');
select t_as('00000000-0000-4000-8000-00000000000a');
set role authenticated;
select public.admin_move_stock('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000009', 'entrada', 1, 'Compra', gen_random_uuid());
reset role;
select t_as(null);
insert into t_ids select 'mezcla', t_buy(jsonb_build_array(t_line('rx') || '{"variant_id": "20000000-0000-4000-8000-000000000009"}', t_cinco()), 70000, 'mz@ejemplo.invalid', conf => false);
select t_eq((t_order(t_id('mezcla'))).stock_state, 'por_confirmar', 'basta un marco sin dato para no cobrar el pedido');
select t_eq((t_order(t_id('mezcla'))).rx_state, 'lista', 'aunque la receta quepa');
set role anon;
select t_fails($$select public.admin_confirm_order_stock(t_id('sinstock'))$$, 'permission denied', 'anónimo no confirma stock');
reset role;
select t_as('00000000-0000-4000-8000-00000000000b');
set role authenticated;
select t_fails($$select public.admin_confirm_order_stock(t_id('sinstock'))$$, 'not_admin', 'un cliente no confirma su propio marco');
reset role;
select t_as('00000000-0000-4000-8000-00000000000a');
set role authenticated;
select t_fails($$select public.admin_move_order(t_id('sinstock'), 'pending_payment', 'paid', 'Transferencia')$$, 'stock_pending', 'marcar pagado a mano tampoco lo salta');
reset role;
select t_as('00000000-0000-4000-8000-00000000000d');
set role authenticated;
select public.admin_confirm_order_stock(t_id('sinstock'));
select t_fails($$select public.admin_confirm_order_stock(t_id('sinstock'))$$, 'status_conflict', 'se confirma una vez');
reset role;
select t_eq((t_order(t_id('sinstock'))).stock_confirmed_by, '00000000-0000-4000-8000-00000000000d'::uuid, 'queda quién lo confirmó');
select t_as(null);
select t_eq((public.renew_checkout('secreto-local', t_id('sinstock'), t_tok('sinstock')) ->> 'total_clp')::integer, 32000, 'confirmado, ya se puede pagar');
select t_eq(t_pay(t_id('sinstock'), '601', 'approved') ->> 'status', 'paid', 'y se paga');
-- Se cargó el saldo mientras esperaba: desde ahí se descuenta de verdad
insert into t_ids select 'luego', t_buy(jsonb_build_array(t_cinco()), 32000, 'l1@ejemplo.invalid', conf => false);
insert into t_ids select 'luego2', t_buy(jsonb_build_array(t_cinco()), 32000, 'l2@ejemplo.invalid', conf => false);
select t_as('00000000-0000-4000-8000-00000000000a');
set role authenticated;
select public.admin_move_stock('10000000-0000-4000-8000-000000000005', null, 'entrada', 1, 'Compra', gen_random_uuid());
select public.admin_confirm_order_stock(t_id('luego')), public.admin_confirm_order_stock(t_id('luego2'));
reset role;
select t_as(null);
select t_ok(public.renew_checkout('secreto-local', t_id('luego'), t_tok('luego')) is not null, 'el primero en pagar aparta la única unidad');
select t_fails($$select public.renew_checkout('secreto-local', t_id('luego2'), t_tok('luego2'))$$, 'out_of_stock', 'el segundo no se cobra aunque se haya confirmado');
select t_eq(t_pay(t_id('luego'), '602', 'approved') ->> 'status', 'paid', 'pagado');
select t_eq((select on_hand from public.stock_items where product_id = '10000000-0000-4000-8000-000000000005'), 0, 'y descuenta el saldo cargado');
insert into t_ids select 'colado', t_buy(jsonb_build_array(t_line('sol') || '{"product_id": "10000000-0000-4000-8000-000000000003"}'), 32000, 'cl@ejemplo.invalid', conf => false);
update public.store_orders set stock_state = 'por_confirmar' where id = t_id('colado');
select t_eq(t_pay(t_id('colado'), '603', 'approved') ->> 'status', 'paid', 'un pago que igual entró se reconoce');
select t_eq((select count(*)::integer from public.store_alerts where order_id = t_id('colado') and kind = 'sin_stock'), 1, 'y avisa que falta confirmar el marco');

-- Cuadre
select t_as('00000000-0000-4000-8000-00000000000a');
select t_ok((select count(*) from public.store_reconciliation) > 3, 'administración ve el cuadre');
select t_ok((select bool_and(charged_clp = total_clp) from public.store_reconciliation where status in ('paid', 'ordered', 'shipped')), 'cobrado = total en cada pedido pagado');
update public.lentia_outbox set status = 'hecho' where kind = 'venta';
create or replace function public.t_square(p text) returns boolean language sql as $$ select balanced from public.store_reconciliation where order_id = t_id(p) $$;
select t_ok(t_square('sinstock'), 'pagado y anotado en Lentia: cuadra');
select t_ok(not t_square('mixto'), 'un contracargo no cuadra solo');
select t_ok(not t_square('otro'), 'cancelado con la plata adentro no cuadra');
select t_ok(not t_square('a'), 'con un cobro repetido sin devolver no cuadra');
select t_pay(t_id('a'), '103', 'refunded', '{"refunded": 32000}');
select t_ok(t_square('a'), 'devueltos el repetido y el pedido completo, cuadra');
select t_eq((select iva_included_clp from public.store_reconciliation where order_id = t_id('mixto')), 146000 - 122689, 'IVA incluido en pesos enteros');
select t_ok((select sum(on_hand) from public.stock_items) = (select sum(delta) from public.stock_movements), 'saldo = suma de movimientos');
do $$ begin raise notice 'COMPRAS_OK'; end $$;
