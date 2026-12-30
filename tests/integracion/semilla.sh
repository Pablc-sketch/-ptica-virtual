#!/usr/bin/env bash
# Copias limpias de las dos bases con datos inventados para tests/integracion. Lo llama scripts/probar-compras.sh.
set -euo pipefail
q() { "${PG_BIN:-/usr/lib/postgresql/16/bin}/psql" -X -q -v ON_ERROR_STOP=1 "$@" >/dev/null; }
q -d postgres -c 'create database tienda_it template tienda' -c 'create database lentia_it template lentia_test'
q -d tienda_it <<'SQL'
insert into auth.users (id, email) values ('00000000-0000-4000-8000-00000000000a', 'admin@example.invalid'), ('00000000-0000-4000-8000-00000000000b', 'ana@example.invalid'), ('00000000-0000-4000-8000-00000000000d', 'ventas@example.invalid');
update public.profiles set role = 'ventas' where id = '00000000-0000-4000-8000-00000000000d';
update public.profiles set role = 'admin' where id = '00000000-0000-4000-8000-00000000000a';
insert into public.products (id, slug, name, sku, pair_base_price_clp, is_sample, use) values
  ('10000000-0000-4000-8000-000000000001', 'en-lentia', 'En Lentia', 'T-1', 28000, true, 'optical'), ('10000000-0000-4000-8000-000000000002', 'en-tienda', 'En tienda', 'T-2', 28000, true, 'solar'),
  ('10000000-0000-4000-8000-000000000003', 'libre', 'Libre', 'T-3', 28000, true, 'solar'), ('10000000-0000-4000-8000-000000000004', 'en-lentia-dos', 'En Lentia dos', 'T-4', 28000, true, 'optical'),
  ('10000000-0000-4000-8000-000000000005', 'sin-dato', 'Sin dato', 'T-5', 28000, true, 'solar');
insert into public.product_images (product_id, path, kind) select id, id || '/a.webp', 'retouched' from public.products;
update public.products set status = 'published';
update private.app_settings set value = 'secreto-it' where key = 'payments_secret';
update public.store_settings set prices_confirmed = true, checkout_open = true;
insert into public.shipping_rates (id, method, label, price_clp, active) values ('40000000-0000-4000-8000-000000000001', 'despacho', 'Despacho', 4000, true);
insert into public.lentia_links (product_id, lentia_product_id) values ('10000000-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-0000000000c1'), ('10000000-0000-4000-8000-000000000004', '0a000000-0000-4000-8000-0000000000c2');
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-00000000000a', false);
set role authenticated;
select public.admin_move_stock('10000000-0000-4000-8000-000000000002', null, 'entrada', 1, 'Compra', gen_random_uuid());
select public.admin_move_stock('10000000-0000-4000-8000-000000000003', null, 'entrada', 50, 'Compra', gen_random_uuid());
SQL
q -d lentia_it <<'SQL'
insert into public.tenants(id, nombre_comercial) values ('0a000000-0000-4000-8000-000000000001', 'Óptica ficticia');
insert into auth.users(id, email) values ('0a000000-0000-4000-8000-00000000000a', 'tienda-admin@example.invalid');
insert into public.users(id, tenant_id, nombre, email, rol) values ('0a000000-0000-4000-8000-00000000000a', '0a000000-0000-4000-8000-000000000001', 'Admin', 'tienda-admin@example.invalid', 'admin');
insert into public.suscripciones(tenant_id, fecha_renovacion) values ('0a000000-0000-4000-8000-000000000001', current_date + 30) on conflict do nothing;
insert into public.sucursales(id, tenant_id, nombre) values ('0a000000-0000-4000-8000-0000000000b1', '0a000000-0000-4000-8000-000000000001', 'Casa');
insert into public.productos(id, tenant_id, categoria, nombre) values ('0a000000-0000-4000-8000-0000000000c1', '0a000000-0000-4000-8000-000000000001', 'armazon', 'Marco A'), ('0a000000-0000-4000-8000-0000000000c2', '0a000000-0000-4000-8000-000000000001', 'armazon', 'Marco B');
insert into public.inventario(tenant_id, sucursal_id, producto_id, stock_actual) values ('0a000000-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-0000000000b1', '0a000000-0000-4000-8000-0000000000c1', 1), ('0a000000-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-0000000000b1', '0a000000-0000-4000-8000-0000000000c2', 9);
insert into public.mercadopago_sync(tenant_id, collector_id) values ('0a000000-0000-4000-8000-000000000001', '555');
insert into tienda_interna.config values ('0a000000-0000-4000-8000-000000000001', encode(sha256('llave-it'), 'hex'), '0a000000-0000-4000-8000-0000000000b1', '0a000000-0000-4000-8000-00000000000a', true);
SQL
