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
create or replace function public.t_buy(items jsonb, total integer, mail text default 'ana@ejemplo.invalid', k uuid default gen_random_uuid(), ship uuid default '40000000-0000-4000-8000-000000000001') returns uuid language sql as $$
  select (public.create_checkout_order('secreto-local', k, items, jsonb_build_object('name', 'Persona Prueba', 'email', mail, 'phone', '+56 9 1111 1111', 'region', 'Metropolitana', 'comuna', 'Quilicura', 'street', 'Calle', 'street_number', '1'), ship, total) ->> 'order_id')::uuid $$;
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
insert into t_ids select 'mixto', t_buy(jsonb_build_array(t_line('rx', 2), t_line('pantalla'), t_line('sol')), 38000 * 2 + 38000 + 28000 + 4000, k => '50000000-0000-4000-8000-000000000001');
select t_eq((t_order(t_id('mixto'))).total_clp, 146000, 'total = líneas + despacho');
select t_eq((select sum(line_total_clp)::integer from public.store_order_items where order_id = t_id('mixto')), (t_order(t_id('mixto'))).subtotal_clp, 'subtotal = suma de líneas');
select t_eq((t_order(t_id('mixto'))).product_name, 'Uno y 2 más', 'resumen para el panel');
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
select public.attach_order_prescription(t_id('propio'), '80000000-0000-4000-8000-00000000000b');
select t_fails($$select public.attach_order_prescription(t_id('propio'), '80000000-0000-4000-8000-00000000000c')$$, 'not_found', 'no adjunta la receta de otra persona');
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
select t_ok((select count(*) from public.store_order_items where order_id = t_id('mixto')) = 3, 'ventas ve cada línea del pedido');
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

-- Cuadre
select t_as('00000000-0000-4000-8000-00000000000a');
select t_ok((select count(*) from public.store_reconciliation) > 3, 'administración ve el cuadre');
select t_ok((select bool_and(charged_clp = total_clp) from public.store_reconciliation where status in ('paid', 'ordered', 'shipped')), 'cobrado = total en cada pedido pagado');
select t_eq((select iva_included_clp from public.store_reconciliation where order_id = t_id('mixto')), 146000 - 122689, 'IVA incluido en pesos enteros');
select t_ok((select on_hand from public.stock_items) = (select sum(delta) from public.stock_movements), 'saldo = suma de movimientos');
do $$ begin raise notice 'COMPRAS_OK'; end $$;
