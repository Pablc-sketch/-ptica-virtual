-- Datos inventados con la forma de hoy: marcos publicados con y sin color, una clienta con receta y dos compras de la versión anterior.
insert into auth.users (id, email) values ('00000000-0000-4000-8000-00000000000a', 'admin@example.invalid'), ('00000000-0000-4000-8000-00000000000b', 'ana@example.invalid');
update public.profiles set role = 'admin' where id = '00000000-0000-4000-8000-00000000000a';
insert into public.products (id, slug, name, sku, pair_base_price_clp, is_sample, use) values
  ('10000000-0000-4000-8000-000000000001', 'optico', 'Óptico', 'T-1', 28000, true, 'optical'), ('10000000-0000-4000-8000-000000000003', 'sol', 'De sol', 'T-3', 28000, true, 'solar');
insert into public.product_images (product_id, path, kind) select id, id || '/a.webp', 'retouched' from public.products;
update public.products set status = 'published';
insert into public.product_variants (id, product_id, color_name, color_hex, status) values ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'Negro', '#111111', 'published');
insert into public.product_procurement (product_id, supplier_code, confirmed) values ('10000000-0000-4000-8000-000000000001', 'FICTICIO-1', true);
insert into public.product_models (product_id, glb_path, size_bytes) values ('10000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001/a.glb', 1000);
insert into public.customer_addresses (user_id, recipient, phone, region, comuna, street, street_number, is_default) values ('00000000-0000-4000-8000-00000000000b', 'Ana Ficticia', '+56911111111', 'Metropolitana', 'Quilicura', 'Calle', '1', true);
update private.app_settings set value = 'secreto-it' where key = 'payments_secret';
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-00000000000b', false);
create table ensayo_compras as select 'pagada' k, * from public.place_store_order('10000000-0000-4000-8000-000000000003', null, null, 1, 'Ana Ficticia', 'ana@example.invalid', '+56911111111', 'Metropolitana', 'Quilicura', 'Calle', '1', null, null);
insert into ensayo_compras select 'pendiente', * from public.place_store_order('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 'antirreflejo', 1, 'Ana Ficticia', 'ana@example.invalid', '+56911111111', 'Metropolitana', 'Quilicura', 'Calle', '1', null, null);
select public.confirm_store_order_payment('secreto-it', (select order_id from ensayo_compras where k = 'pagada'), '800000001', 'approved', 28000);
