-- Lo que hace la página publicada hoy, dentro de una transacción que se deshace.
begin;
set local role anon;
select count(*) from public.products p join public.product_images i on i.product_id = p.id where p.status = 'published';
select set_config('ensayo.compra', order_id || '|' || access_token, true) from public.place_store_order('10000000-0000-4000-8000-000000000003', null, null, 1, 'Persona Ficticia', 'otra@example.invalid', '+56911111111', 'Metropolitana', 'Quilicura', 'Calle', '1', null, null);
select public.set_store_order_preference(split_part(current_setting('ensayo.compra'), '|', 1)::uuid, split_part(current_setting('ensayo.compra'), '|', 2), 'pref');
select public.confirm_store_order_payment('secreto-it', split_part(current_setting('ensayo.compra'), '|', 1)::uuid, '800000002', 'approved', 28000);
select 'ESTADO ' || status from public.get_store_order(split_part(current_setting('ensayo.compra'), '|', 1)::uuid, split_part(current_setting('ensayo.compra'), '|', 2));
rollback;
