-- Una óptica inventada con una venta del local antes de conectar la tienda.
insert into public.tenants(id, nombre_comercial) values ('0a000000-0000-4000-8000-000000000001', 'Óptica ficticia');
insert into auth.users(id, email) values ('0a000000-0000-4000-8000-00000000000a', 'tienda-admin@example.invalid');
insert into public.users(id, tenant_id, nombre, email, rol) values ('0a000000-0000-4000-8000-00000000000a', '0a000000-0000-4000-8000-000000000001', 'Admin', 'tienda-admin@example.invalid', 'admin');
insert into public.suscripciones(tenant_id, fecha_renovacion) values ('0a000000-0000-4000-8000-000000000001', current_date + 30) on conflict do nothing;
insert into public.sucursales(id, tenant_id, nombre) values ('0a000000-0000-4000-8000-0000000000b1', '0a000000-0000-4000-8000-000000000001', 'Casa');
insert into public.productos(id, tenant_id, categoria, nombre) values ('0a000000-0000-4000-8000-0000000000c1', '0a000000-0000-4000-8000-000000000001', 'armazon', 'Marco A');
insert into public.inventario(tenant_id, sucursal_id, producto_id, stock_actual) values ('0a000000-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-0000000000b1', '0a000000-0000-4000-8000-0000000000c1', 5);
insert into public.mercadopago_sync(tenant_id, collector_id) values ('0a000000-0000-4000-8000-000000000001', '555');
insert into public.ventas(id, tenant_id, sucursal_id, total) values ('0c000000-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-0000000000b1', 28000);
insert into public.venta_items(tenant_id, venta_id, producto_id, descripcion, precio_unitario) values ('0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-0000000000c1', 'Marco A', 28000);
