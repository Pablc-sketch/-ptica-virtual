-- PENDIENTE, NO APLICADA. Carrito, reserva de stock, pagos, devoluciones y cola hacia Lentia.
-- Va DESPUÉS de 03_panel_administracion.sql. Solo proyecto optica-virtual: no toca la base de Lentia.
-- Reglas: pesos enteros; el precio lo pone la base; un pedido se paga solo con lo que confirma la API de Mercado Pago;
-- la caja vive en Lentia (aquí no hay otra). Prueba: scripts/probar-compras.sh (Postgres local desechable).
begin;

-- ---------- Quién ve pedidos ----------
-- can_view_orders() (administración o ventas) la crea la 03. Esta migración va después y solo la usa.

create or replace function private.check_server(p_secret text)
returns void language plpgsql stable security definer set search_path = '' as $$
declare s text;
begin
  select value into s from private.app_settings where key = 'payments_secret';
  if s is null or p_secret is null or p_secret <> s then raise exception 'forbidden' using errcode = '42501'; end if;
end; $$;
revoke all on function private.check_server(text) from public;

-- ---------- Precios y despacho configurables ----------
-- Todo parte cerrado: no se puede vender hasta confirmar precios y tener al menos una forma de entrega.
alter table public.store_settings
  add column checkout_open boolean not null default false,
  add column prices_confirmed boolean not null default false,
  add column lens_extra_basico integer not null default 0 check (lens_extra_basico >= 0),
  add column lens_extra_antirreflejo integer not null default 10000 check (lens_extra_antirreflejo >= 0),
  add column lens_extra_filtro_azul integer not null default 20000 check (lens_extra_filtro_azul >= 0),
  add column lens_extra_sin_aumento integer not null default 10000 check (lens_extra_sin_aumento >= 0),
  add column reservation_minutes integer not null default 30 check (reservation_minutes between 10 and 1440),
  -- Hasta qué graduación alcanza el precio publicado: esfera y cilindro máximos, sin signo. Vacío: esa receta siempre queda por revisar.
  -- 4,00 y 2,00 son los topes en que el precio de cristal de Lentia coincide con el de la tienda. El básico no tiene tope conocido.
  add column rx_max_sph_basico numeric(4,2) check (rx_max_sph_basico between 0 and 20),
  add column rx_max_cyl_basico numeric(4,2) check (rx_max_cyl_basico between 0 and 10),
  add column rx_max_sph_antirreflejo numeric(4,2) default 4 check (rx_max_sph_antirreflejo between 0 and 20),
  add column rx_max_cyl_antirreflejo numeric(4,2) default 2 check (rx_max_cyl_antirreflejo between 0 and 10),
  add column rx_max_sph_filtro_azul numeric(4,2) default 4 check (rx_max_sph_filtro_azul between 0 and 20),
  add column rx_max_cyl_filtro_azul numeric(4,2) default 2 check (rx_max_cyl_filtro_azul between 0 and 10),
  -- Horas que un pedido espera la revisión de la receta o, ya con precio confirmado, el pago.
  add column rx_open_hours integer not null default 168 check (rx_open_hours between 24 and 720),
  -- Días que se guarda la receta de una compra cancelada. Un pago en revisión puede demorar 5: no baja de ahí.
  add column rx_purge_days integer not null default 7 check (rx_purge_days between 6 and 90),
  add constraint checkout_needs_prices check (not checkout_open or prices_confirmed);

create table public.shipping_rates (
  id uuid primary key default gen_random_uuid(),
  method text not null check (method in ('despacho', 'retiro')),
  region text check (region is null or char_length(region) between 2 and 60), -- null: todo Chile
  label text not null check (char_length(btrim(label)) between 2 and 80),
  price_clp integer not null check (price_clp between 0 and 1000000),
  active boolean not null default false,
  position integer not null default 0,
  updated_at timestamptz not null default now()
);
alter table public.shipping_rates enable row level security;
revoke all on public.shipping_rates from public, anon, authenticated;
grant select on public.shipping_rates to anon, authenticated;
grant insert, update, delete on public.shipping_rates to authenticated;
create policy "tarifas activas visibles" on public.shipping_rates for select to anon, authenticated using (active or (select public.is_admin()));
create policy "solo administracion cambia tarifas" on public.shipping_rates for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create trigger shipping_rates_touch before update on public.shipping_rates for each row execute function public.touch_updated_at();

create or replace function private.rx_limit(s public.store_settings, p_lens text)
returns jsonb language sql immutable set search_path = '' as $$
  select case when l.sph is not null and l.cyl is not null then jsonb_build_object('sph', l.sph, 'cyl', l.cyl) end from (values
    ('basico', s.rx_max_sph_basico, s.rx_max_cyl_basico), ('antirreflejo', s.rx_max_sph_antirreflejo, s.rx_max_cyl_antirreflejo), ('filtro-azul', s.rx_max_sph_filtro_azul, s.rx_max_cyl_filtro_azul)) l(lens, sph, cyl) where l.lens = p_lens;
$$;
revoke all on function private.rx_limit(public.store_settings, text) from public;

-- Lo que la tienda puede mostrar sin exponer costos.
create or replace function public.store_checkout_info()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('open', s.checkout_open, 'prices_confirmed', s.prices_confirmed, 'reservation_minutes', s.reservation_minutes,
    'extras', jsonb_build_object('basico', s.lens_extra_basico, 'antirreflejo', s.lens_extra_antirreflejo, 'filtro-azul', s.lens_extra_filtro_azul, 'sin-aumento', s.lens_extra_sin_aumento),
    'rx_limits', jsonb_build_object('basico', private.rx_limit(s, 'basico'), 'antirreflejo', private.rx_limit(s, 'antirreflejo'), 'filtro-azul', private.rx_limit(s, 'filtro-azul')))
  from public.store_settings s where s.id = 1;
$$;
revoke all on function public.store_checkout_info() from public;
grant execute on function public.store_checkout_info() to anon, authenticated;

-- ---------- Pedido con varias líneas ----------
drop function if exists public.place_store_order(uuid, uuid, text, integer, text, text, text, text, text, text, text, text, text);
drop function if exists public.create_store_order(uuid, uuid, uuid, integer);
drop function if exists public.set_store_order_preference(uuid, text);
drop function if exists public.set_store_order_preference(uuid, text, text);
drop function if exists public.confirm_store_order_payment(text, uuid, text, text, integer);
drop function if exists public.get_store_order(uuid, text);

alter table public.store_orders drop constraint store_orders_quantity_check;
alter table public.store_orders
  add constraint store_orders_quantity_check check (quantity between 1 and 10), -- unidades del pedido completo
  add column checkout_key uuid unique,          -- la misma compra enviada dos veces da el mismo pedido
  add column subtotal_clp integer check (subtotal_clp > 0),
  add column shipping_clp integer not null default 0 check (shipping_clp >= 0),
  add column shipping_method text check (shipping_method in ('despacho', 'retiro')),
  add column shipping_label text,
  add column payment_state text not null default 'sin_pago'
    check (payment_state in ('sin_pago', 'pendiente', 'rechazado', 'aprobado', 'devuelto_parcial', 'devuelto', 'contracargo')),
  add column refunded_clp integer not null default 0 check (refunded_clp >= 0),
  add column cancel_reason text check (cancel_reason in ('expired', 'refunded', 'manual', 'lentia_sin_stock', 'comprador')),
  add column reserved_until timestamptz,
  -- Estado de la receta. Nunca la graduación: eso vive aparte, en private.order_rx.
  add column rx_state text not null default 'no_aplica' check (rx_state in ('no_aplica', 'lista', 'por_revisar', 'otra', 'confirmada')),
  add column rx_message text check (char_length(rx_message) <= 200), -- por qué se pide otra receta; lo lee quien compró
  add column rx_purge_at timestamptz,
  -- Un marco sin saldo cargado ni vínculo con Lentia no se cobra hasta que alguien confirme que está.
  add column stock_state text not null default 'ok' check (stock_state in ('ok', 'por_confirmar', 'confirmado')),
  add column stock_confirmed_at timestamptz,
  add column stock_confirmed_by uuid references auth.users (id) on delete set null,
  add column open_until timestamptz,            -- hasta cuándo espera la revisión o, con precio confirmado, el pago
  add column total_before_rx_clp integer,       -- total antes de confirmar el precio con la receta
  add constraint store_orders_total_exact check (subtotal_clp is null or total_clp = subtotal_clp + shipping_clp),
  add constraint store_orders_refund_max check (refunded_clp <= total_clp);
create index store_orders_unpaid_idx on public.store_orders (created_at) where status in ('pending_payment', 'rejected');
create index store_orders_rx_purge_idx on public.store_orders (rx_purge_at) where rx_purge_at is not null;
-- El precio unitario de la cabecera deja de tener sentido con varias líneas: queda el de la primera.
drop policy "cada persona ve sus compras" on public.store_orders;
create policy "cada persona ve sus compras" on public.store_orders for select to authenticated
  using (user_id = (select auth.uid()) or (select public.can_view_orders()));

create table public.store_order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.store_orders (id) on delete cascade,
  position integer not null check (position between 1 and 10),
  product_id uuid not null references public.products (id),
  variant_id uuid references public.product_variants (id),
  kind text not null check (kind in ('sol', 'sin_aumento', 'receta')),
  lens_option text check (lens_option in ('basico', 'antirreflejo', 'filtro-azul')),
  rx_use text check (rx_use in ('lejos', 'cerca')),
  product_name text not null,
  color_name text,
  quantity integer not null check (quantity between 1 and 5),
  unit_price_clp integer not null check (unit_price_clp > 0),
  line_total_clp integer not null generated always as (quantity * unit_price_clp) stored,
  stock_owner text not null check (stock_owner in ('a_pedido', 'tienda', 'lentia')),
  lentia_product_id uuid,
  unique (order_id, position),
  check ((kind = 'receta') = (rx_use is not null)),
  check ((kind = 'sol') = (lens_option is null)),
  check ((stock_owner = 'lentia') = (lentia_product_id is not null))
);
create index store_order_items_order_idx on public.store_order_items (order_id);
alter table public.store_order_items enable row level security;
revoke all on public.store_order_items from public, anon, authenticated;
grant select on public.store_order_items to authenticated;
create policy "lineas de mis compras" on public.store_order_items for select to authenticated
  using ((select public.can_view_orders()) or exists (select 1 from public.store_orders o where o.id = order_id and o.user_id = (select auth.uid())));

-- ---------- Un solo dueño del stock por marco y color ----------
-- Vinculado a Lentia: manda Lentia y aquí no se lleva saldo. Con fila en stock_items: manda la tienda. Sin nada: se confirma a mano antes de cobrar.
create table public.lentia_links (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  variant_id uuid references public.product_variants (id) on delete cascade,
  lentia_product_id uuid not null unique,
  lentia_label text check (lentia_label is null or char_length(lentia_label) <= 160),
  confirmed_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  unique nulls not distinct (product_id, variant_id)
);
alter table public.lentia_links enable row level security;
revoke all on public.lentia_links from public, anon, authenticated;
grant select on public.lentia_links to authenticated;
create policy "solo administracion ve equivalencias" on public.lentia_links for select to authenticated using ((select public.is_admin()));

create or replace function public.stock_single_owner()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('stock:' || new.product_id::text || coalesce(new.variant_id::text, ''), 0));
  if tg_table_name = 'stock_items' then
    if exists (select 1 from public.lentia_links l where l.product_id = new.product_id and l.variant_id is not distinct from new.variant_id) then
      raise exception 'managed_by_lentia' using errcode = '22023'; end if;
  elsif exists (select 1 from public.stock_items s where s.product_id = new.product_id and s.variant_id is not distinct from new.variant_id) then
    raise exception 'managed_by_store' using errcode = '22023';
  end if;
  return new;
end; $$;
revoke all on function public.stock_single_owner() from public, anon, authenticated;
create trigger stock_items_single_owner before insert on public.stock_items for each row execute function public.stock_single_owner();
create trigger lentia_links_single_owner before insert or update on public.lentia_links for each row execute function public.stock_single_owner();

-- Vincular (p_lentia con valor) o desvincular (null). Para vincular no puede quedar saldo ni reserva en la tienda.
create or replace function public.admin_link_lentia(p_product uuid, p_variant uuid, p_lentia uuid, p_label text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare i public.stock_items;
begin
  if not public.is_admin() then raise exception 'not_admin' using errcode = '42501'; end if;
  if p_variant is not null and not exists (select 1 from public.product_variants v where v.id = p_variant and v.product_id = p_product) then
    raise exception 'variant_product_mismatch' using errcode = '22023'; end if;
  if p_lentia is null then
    delete from public.lentia_links l where l.product_id = p_product and l.variant_id is not distinct from p_variant;
    return;
  end if;
  select * into i from public.stock_items s where s.product_id = p_product and s.variant_id is not distinct from p_variant for update;
  if found then
    if i.on_hand > 0 or exists (select 1 from public.stock_reservations r where r.stock_item_id = i.id and r.status = 'activa') then
      raise exception 'store_stock_not_empty' using errcode = '22023'; end if;
    if exists (select 1 from public.stock_movements m where m.stock_item_id = i.id) then
      raise exception 'store_stock_has_history' using errcode = '22023'; end if;
    delete from public.stock_items where id = i.id;
  end if;
  insert into public.lentia_links (product_id, variant_id, lentia_product_id, lentia_label, confirmed_by)
  values (p_product, p_variant, p_lentia, nullif(btrim(coalesce(p_label, '')), ''), auth.uid())
  on conflict (product_id, variant_id) do update set lentia_product_id = excluded.lentia_product_id, lentia_label = excluded.lentia_label, confirmed_by = excluded.confirmed_by;
end; $$;
revoke all on function public.admin_link_lentia(uuid, uuid, uuid, text) from public, anon;
grant execute on function public.admin_link_lentia(uuid, uuid, uuid, text) to authenticated;

-- ---------- Reservas ----------
create table public.stock_reservations (
  id uuid primary key default gen_random_uuid(),
  order_item_id uuid not null unique references public.store_order_items (id) on delete cascade,
  order_id uuid not null references public.store_orders (id) on delete cascade,
  stock_item_id uuid not null references public.stock_items (id),
  quantity integer not null check (quantity > 0),
  status text not null default 'activa' check (status in ('activa', 'consumida', 'liberada')),
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index stock_reservations_active_idx on public.stock_reservations (stock_item_id, expires_at) where status = 'activa';
alter table public.stock_reservations enable row level security;
revoke all on public.stock_reservations from public, anon, authenticated;
grant select on public.stock_reservations to authenticated;
create policy "solo administracion ve reservas" on public.stock_reservations for select to authenticated using ((select public.can_view_orders()));
-- Un pedido puede tener varias líneas del mismo marco: un movimiento por línea, no por pedido.
alter table public.stock_movements add column order_item_id uuid references public.store_order_items (id) on delete set null;
drop index public.stock_movements_once_per_order;
create unique index stock_movements_once_per_item on public.stock_movements (order_item_id, kind) where order_item_id is not null;

-- Lo que queda para vender. Una reserva vencida deja de contar sola, sin esperar ninguna tarea.
create or replace function private.stock_available(p_item uuid, p_except_order uuid default null)
returns integer language sql volatile security definer set search_path = '' as $$
  select i.on_hand - coalesce((select sum(r.quantity) from public.stock_reservations r where r.stock_item_id = i.id and r.status = 'activa'
      and r.expires_at > now() and r.order_id is distinct from p_except_order), 0)::integer
  from public.stock_items i where i.id = p_item;
$$;
revoke all on function private.stock_available(uuid, uuid) from public;

-- Disponibilidad para la tienda: nunca la cantidad exacta, solo el estado. Los vinculados se consultan en Lentia desde el servidor.
create or replace function public.store_availability(p_products uuid[])
returns table (product_id uuid, variant_id uuid, owner text, state text) language sql volatile security definer set search_path = '' as $$
  select i.product_id, i.variant_id, 'tienda', case when a.n <= 0 then 'agotado' when a.n <= 2 then 'ultimas' else 'en_stock' end
    from public.stock_items i join public.products p on p.id = i.product_id and p.status = 'published'
    cross join lateral (select private.stock_available(i.id) n) a
    where i.product_id = any (p_products[1:200])
  union all
  select l.product_id, l.variant_id, 'lentia', 'sin_dato' from public.lentia_links l join public.products p on p.id = l.product_id and p.status = 'published'
    where l.product_id = any (p_products[1:200]);
$$;
revoke all on function public.store_availability(uuid[]) from public;
grant execute on function public.store_availability(uuid[]) to anon, authenticated;

create or replace function public.store_lentia_ids(p_secret text, p_products uuid[])
returns table (product_id uuid, variant_id uuid, lentia_product_id uuid) language plpgsql security definer set search_path = '' as $$
begin
  perform private.check_server(p_secret);
  return query select l.product_id, l.variant_id, l.lentia_product_id from public.lentia_links l where l.product_id = any (p_products[1:200]);
end; $$;
revoke all on function public.store_lentia_ids(text, uuid[]) from public;
grant execute on function public.store_lentia_ids(text, uuid[]) to anon, authenticated;

-- ---------- Pagos, devoluciones, avisos y cola ----------
create table public.store_payments (
  mp_payment_id text primary key check (mp_payment_id ~ '^[0-9]{1,20}$'),
  order_id uuid not null references public.store_orders (id) on delete restrict,
  status text not null,
  status_detail text,
  method text not null default 'otro' check (method in ('debito', 'credito', 'otro')),
  amount_clp integer check (amount_clp > 0),    -- null: moneda distinta de CLP
  currency text not null,
  refunded_clp integer not null default 0 check (refunded_clp >= 0),
  fee_clp integer check (fee_clp >= 0),
  net_clp integer,
  live_mode boolean not null,
  problem text check (problem in ('monto', 'moneda', 'modo_prueba')),
  approved_at timestamptz,
  provider_updated_at timestamptz not null,
  received_at timestamptz not null default now()
);
create index store_payments_order_idx on public.store_payments (order_id);

create table public.store_refunds (
  id uuid primary key,                          -- también es la llave de idempotencia ante Mercado Pago
  order_id uuid not null references public.store_orders (id) on delete restrict,
  mp_payment_id text not null references public.store_payments (mp_payment_id) on delete restrict,
  amount_clp integer not null check (amount_clp > 0),
  reason text not null check (char_length(btrim(reason)) between 3 and 300),
  status text not null default 'solicitada' check (status in ('solicitada', 'enviada', 'aprobada', 'rechazada', 'incierta')),
  mp_refund_id text,
  requested_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index store_refunds_order_idx on public.store_refunds (order_id);
create trigger store_refunds_touch before update on public.store_refunds for each row execute function public.touch_updated_at();

-- Lo que una persona tiene que mirar: plata que entró y no calza, stock que faltó, Lentia que no responde.
create table public.store_alerts (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.store_orders (id) on delete cascade,
  kind text not null check (kind in ('monto_distinto', 'moneda_distinta', 'pago_de_prueba', 'pago_duplicado', 'pago_en_cancelado', 'sin_stock', 'contracargo', 'reclamo', 'lentia', 'ajustar_en_lentia', 'receta')),
  ref text not null default '',
  detail text check (char_length(detail) <= 300),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid references auth.users (id) on delete set null,
  unique (order_id, kind, ref)
);
-- Se escribe en la misma transacción que cambia el pedido: si quedó pagado, la orden de Lentia ya está en la cola.
create table public.lentia_outbox (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.store_orders (id) on delete cascade,
  kind text not null check (kind in ('venta', 'devolucion', 'anulacion', 'liberar')),
  ref text not null default '',
  status text not null default 'pendiente' check (status in ('pendiente', 'hecho', 'revisar')),
  attempts integer not null default 0,
  next_attempt_at timestamptz not null default now(),
  last_error text check (char_length(last_error) <= 300),
  result jsonb,
  created_at timestamptz not null default now(),
  done_at timestamptz,
  unique (order_id, kind, ref)
);
create index lentia_outbox_due_idx on public.lentia_outbox (next_attempt_at) where status = 'pendiente';

do $$ declare t text; begin
  foreach t in array array['store_payments', 'store_refunds', 'store_alerts', 'lentia_outbox'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('create policy "solo administracion lee" on public.%I for select to authenticated using ((select public.is_admin()))', t);
  end loop;
end; $$;

create or replace function private.alert(p_order uuid, p_kind text, p_ref text, p_detail text)
returns void language sql security definer set search_path = '' as $$
  insert into public.store_alerts (order_id, kind, ref, detail) values (p_order, p_kind, coalesce(p_ref, ''), left(p_detail, 300)) on conflict (order_id, kind, ref) do nothing;
$$;
create or replace function private.enqueue_lentia(p_order uuid, p_kind text, p_ref text default '')
returns void language sql security definer set search_path = '' as $$
  insert into public.lentia_outbox (order_id, kind, ref) values (p_order, p_kind, p_ref) on conflict (order_id, kind, ref) do nothing;
$$;
revoke all on function private.alert(uuid, text, text, text) from public;
revoke all on function private.enqueue_lentia(uuid, text, text) from public;

create or replace function public.admin_resolve_alert(p_alert bigint)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not_admin' using errcode = '42501'; end if;
  update public.store_alerts set resolved_at = coalesce(resolved_at, now()), resolved_by = coalesce(resolved_by, auth.uid()) where id = p_alert;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
end; $$;
revoke all on function public.admin_resolve_alert(bigint) from public, anon;
grant execute on function public.admin_resolve_alert(bigint) to authenticated;

-- ---------- Receta de cada par ----------
-- Dato de salud. Está en el esquema privado: ninguna sesión la lee directo, tampoco ventas ni administración.
-- Se entrega solo por admin_order_rx() y admin_order_rx_file(), que exigen administrador y dejan registro de quién miró.
-- El archivo va en la misma fila y no en almacenamiento: quien compra sin cuenta no necesita permiso para subir, y borrar la fila lo borra todo.
create table private.order_rx (
  order_item_id uuid primary key references public.store_order_items (id) on delete cascade,
  order_id uuid not null references public.store_orders (id) on delete cascade,
  source text not null check (source in ('escrita', 'foto', 'cuenta')),
  od_sph numeric(4,2), od_cyl numeric(4,2), od_axis integer, od_add numeric(4,2),
  oi_sph numeric(4,2), oi_cyl numeric(4,2), oi_axis integer, oi_add numeric(4,2),
  pd numeric(4,1),
  prism boolean not null default false,
  file bytea, file_mime text, file_bytes integer,
  prescription_id uuid references public.prescriptions (id) on delete set null, -- la que ya tenía en su cuenta
  reason text check (reason in ('foto', 'cuenta', 'prisma', 'sin_adicion', 'sin_limite', 'fuera')), -- null: cabe en el precio
  consent_version text not null check (char_length(consent_version) between 1 and 40),
  created_at timestamptz not null default now(),
  check ((source = 'escrita') = (od_sph is not null and oi_sph is not null)),
  check ((source = 'foto') = (file is not null))
);
create index order_rx_order_idx on private.order_rx (order_id);
create table private.order_rx_log (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.store_orders (id) on delete cascade,
  action text not null check (action in ('recibida', 'vista', 'archivo', 'confirmada', 'pedida_otra', 'borrada')),
  actor_id uuid references auth.users (id) on delete set null,
  at timestamptz not null default now()
);
create index order_rx_log_order_idx on private.order_rx_log (order_id, id);
alter table private.order_rx enable row level security;
alter table private.order_rx_log enable row level security;
revoke all on private.order_rx, private.order_rx_log from public, anon, authenticated;

create or replace function private.rx_log(p_order uuid, p_action text)
returns void language sql security definer set search_path = '' as $$ insert into private.order_rx_log (order_id, action, actor_id) values (p_order, p_action, auth.uid()); $$;
revoke all on function private.rx_log(uuid, text) from public;

-- Los errores nunca llevan el valor escrito: solo el código, para que una graduación no termine en un registro.
create or replace function private.rx_num(p jsonb, k text, lo numeric, hi numeric, step numeric default 0.25)
returns numeric language plpgsql immutable set search_path = '' as $$
declare v numeric;
begin
  if nullif(p ->> k, '') is null then return null; end if;
  if (p ->> k) !~ '^-?[0-9]{1,3}([.][0-9]{1,2})?$' then raise exception 'invalid_rx' using errcode = '22023'; end if;
  v := (p ->> k)::numeric;
  if v < lo or v > hi or v % step <> 0 then raise exception 'invalid_rx' using errcode = '22023'; end if;
  return v;
end; $$;
revoke all on function private.rx_num(jsonb, text, numeric, numeric, numeric) from public;

create or replace function private.rx_file_mime(b bytea)
returns text language sql immutable set search_path = '' as $$
  select case when substring(b from 1 for 8) = '\x89504e470d0a1a0a' then 'image/png' when substring(b from 1 for 3) = '\xffd8ff' then 'image/jpeg'
    when substring(b from 1 for 4) = '\x52494646' and substring(b from 9 for 4) = '\x57454250' then 'image/webp' when substring(b from 1 for 5) = '\x255044462d' then 'application/pdf' end;
$$;
revoke all on function private.rx_file_mime(bytea) from public;

-- Por qué una receta no se puede cobrar al precio publicado. null: cabe. Misma regla que rxReason() en src/lib/checkout/rx.ts.
-- Como Lentia: mira esfera y cilindro del ojo más exigente y, para cerca, suma la adición. Además prueba la receta con cilindro negativo,
-- porque +4,00 +2,00 y +6,00 −2,00 son el mismo cristal.
create or replace function private.rx_reason(p_lens text, p_use text, x private.order_rx)
returns text language plpgsql stable security definer set search_path = '' as $$
declare lim jsonb; e record;
begin
  if x.source <> 'escrita' then return x.source; end if;
  if x.prism then return 'prisma'; end if;
  if p_use = 'cerca' and (x.od_add is null or x.oi_add is null) then return 'sin_adicion'; end if;
  select private.rx_limit(s, p_lens) into lim from public.store_settings s where s.id = 1;
  if lim is null then return 'sin_limite'; end if;
  for e in select v.sph + case when p_use = 'cerca' then v.addition else 0 end as sph, coalesce(v.cyl, 0) as cyl from (values (x.od_sph, x.od_cyl, x.od_add), (x.oi_sph, x.oi_cyl, x.oi_add)) v(sph, cyl, addition) loop
    if abs(e.sph) > (lim ->> 'sph')::numeric or abs(e.cyl) > (lim ->> 'cyl')::numeric or (e.cyl > 0 and abs(e.sph + e.cyl) > (lim ->> 'sph')::numeric) then return 'fuera'; end if;
  end loop;
  return null;
end; $$;
revoke all on function private.rx_reason(text, text, private.order_rx) from public;

-- Guarda una receta por cada par con aumento y dice si el pedido se puede pagar. Falta una: no se guarda nada.
-- p_rx: [{position, source, consent_version, od_sph, od_cyl, od_axis, od_add, oi_…, pd, prism, file (base64), prescription_id}]
create or replace function private.save_order_rx(p_order uuid, p_rx jsonb)
returns text language plpgsql security definer set search_path = '' as $$
declare i record; r jsonb; x private.order_rx; v_ok boolean := true;
begin
  if p_rx is null or jsonb_typeof(p_rx) <> 'array' or jsonb_array_length(p_rx) > 10 then p_rx := '[]'; end if;
  delete from private.order_rx where order_id = p_order;
  for i in select * from public.store_order_items where order_id = p_order and kind = 'receta' order by position loop
    select value into r from jsonb_array_elements(p_rx) where value ->> 'position' = i.position::text limit 1;
    if not found then raise exception 'rx_required:%', i.position using errcode = '22023'; end if;
    if nullif(r ->> 'consent_version', '') is null then raise exception 'rx_consent' using errcode = '22023'; end if;
    x := null; x.order_item_id := i.id; x.order_id := p_order; x.source := r ->> 'source'; x.consent_version := left(r ->> 'consent_version', 40); x.prism := false; x.created_at := now();
    if x.source = 'escrita' then
      x.od_sph := private.rx_num(r, 'od_sph', -30, 30); x.oi_sph := private.rx_num(r, 'oi_sph', -30, 30);
      x.od_cyl := private.rx_num(r, 'od_cyl', -12, 12); x.oi_cyl := private.rx_num(r, 'oi_cyl', -12, 12);
      x.od_axis := private.rx_num(r, 'od_axis', 0, 180, 1); x.oi_axis := private.rx_num(r, 'oi_axis', 0, 180, 1);
      x.od_add := private.rx_num(r, 'od_add', 0.25, 4); x.oi_add := private.rx_num(r, 'oi_add', 0.25, 4);
      x.pd := private.rx_num(r, 'pd', 40, 80, 0.5); x.prism := coalesce(r ->> 'prism', 'false') = 'true';
      if x.od_sph is null or x.oi_sph is null or (coalesce(x.od_cyl, 0) <> 0 and x.od_axis is null) or (coalesce(x.oi_cyl, 0) <> 0 and x.oi_axis is null) then
        raise exception 'rx_required:%', i.position using errcode = '22023'; end if;
    elsif x.source = 'foto' then
      begin x.file := decode(r ->> 'file', 'base64'); exception when others then raise exception 'rx_file' using errcode = '22023'; end;
      x.file_mime := private.rx_file_mime(x.file); x.file_bytes := octet_length(x.file);
      if x.file_mime is null or x.file_bytes not between 100 and 3145728 then raise exception 'rx_file' using errcode = '22023'; end if;
      -- Tope a lo que ocupan las fotos sin pagar, para que nadie llene la base. Escribir la graduación sigue funcionando.
      if (select coalesce(sum(q.file_bytes), 0) from private.order_rx q join public.store_orders o on o.id = q.order_id where o.paid_at is null) + x.file_bytes > 104857600 then
        raise exception 'rx_storage' using errcode = '22023'; end if;
    elsif x.source = 'cuenta' then
      select p.id into x.prescription_id from public.prescriptions p where p.id::text = r ->> 'prescription_id' and p.user_id = auth.uid() and p.status <> 'needs_new_file';
      if x.prescription_id is null then raise exception 'rx_required:%', i.position using errcode = '22023'; end if;
    else raise exception 'rx_required:%', i.position using errcode = '22023';
    end if;
    x.reason := private.rx_reason(i.lens_option, i.rx_use, x);
    insert into private.order_rx select x.*;
    v_ok := v_ok and x.reason is null;
  end loop;
  perform private.rx_log(p_order, 'recibida');
  return case when v_ok then 'lista' else 'por_revisar' end;
end; $$;
revoke all on function private.save_order_rx(uuid, jsonb) from public;

create or replace function private.drop_order_rx(p_order uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from private.order_rx where order_id = p_order;
  if found then perform private.rx_log(p_order, 'borrada'); end if;
  update public.store_orders set rx_purge_at = null where id = p_order and rx_purge_at is not null;
end; $$;
revoke all on function private.drop_order_rx(uuid) from public;

-- Falta la receta de algún par (nunca llegó, o se borró al vencer y después entró el pago).
create or replace function private.rx_missing(p_order uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.store_order_items i where i.order_id = p_order and i.kind = 'receta' and not exists (select 1 from private.order_rx x where x.order_item_id = i.id));
$$;
revoke all on function private.rx_missing(uuid) from public;

-- ---------- Crear la compra ----------
-- Solo el servidor de la tienda (secreto). El cliente manda elecciones; precio, nombre y despacho salen de la base.
-- p_items: [{product_id, variant_id, kind, lens_option, rx_use, quantity}]  p_contact: {name,email,phone,...dirección}
create or replace function public.create_checkout_order(p_secret text, p_key uuid, p_items jsonb, p_contact jsonb, p_shipping uuid, p_expected_total integer, p_rx jsonb default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  cfg public.store_settings; rate public.shipping_rates; o public.store_orders; it jsonb; p public.products; link public.lentia_links; stock public.stock_items;
  c_name text := btrim(coalesce(p_contact ->> 'name', '')); c_email text := lower(btrim(coalesce(p_contact ->> 'email', ''))); c_phone text := btrim(coalesce(p_contact ->> 'phone', ''));
  c_region text := btrim(coalesce(p_contact ->> 'region', '')); c_comuna text := btrim(coalesce(p_contact ->> 'comuna', '')); c_street text := btrim(coalesce(p_contact ->> 'street', ''));
  c_number text := btrim(coalesce(p_contact ->> 'street_number', '')); c_unit text := nullif(btrim(coalesce(p_contact ->> 'unit', '')), ''); c_notes text := nullif(btrim(coalesce(p_contact ->> 'notes', '')), '');
  v_variant uuid; v_color text; v_kind text; v_lens text; v_use text; v_qty integer; v_unit integer; v_owner text; v_lentia uuid; v_item uuid;
  v_order uuid := gen_random_uuid(); v_until timestamptz; v_n integer := 0; v_units integer := 0; v_sub integer := 0; v_first record; v_rx boolean := false; v_rx_state text; v_no_stock boolean := false; v_has_lentia boolean := false;
begin
  perform private.check_server(p_secret);
  if p_key is null then raise exception 'key_required' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended('checkout:' || p_key::text, 0));
  select * into o from public.store_orders where checkout_key = p_key;
  if found then
    return jsonb_build_object('order_id', o.id, 'access_token', o.access_token, 'total_clp', o.total_clp, 'status', o.status, 'repeated', true, 'rx_state', o.rx_state, 'stock_state', o.stock_state,
      'needs_lentia', exists (select 1 from public.store_order_items i where i.order_id = o.id and i.stock_owner = 'lentia'), 'reserved_until', o.reserved_until);
  end if;
  select * into cfg from public.store_settings where id = 1;
  if not cfg.checkout_open then raise exception 'checkout_closed' using errcode = '22023'; end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) not between 1 and 10 then raise exception 'invalid_items' using errcode = '22023'; end if;
  if char_length(c_name) not between 2 and 120 then raise exception 'invalid_name' using errcode = '22023'; end if;
  if c_email !~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$' or char_length(c_email) > 254 then raise exception 'invalid_email' using errcode = '22023'; end if;
  if c_phone !~ '^[+0-9][0-9 -]{5,29}$' then raise exception 'invalid_phone' using errcode = '22023'; end if;
  select * into rate from public.shipping_rates r where r.id = p_shipping and r.active;
  if not found then raise exception 'shipping_not_available' using errcode = '22023'; end if;
  if rate.method = 'despacho' then
    if char_length(c_region) not between 2 and 60 or char_length(c_comuna) not between 2 and 60 or char_length(c_street) not between 2 and 120
      or char_length(c_number) not between 1 and 20 or char_length(coalesce(c_unit, '')) > 40 or char_length(coalesce(c_notes, '')) > 300 then
      raise exception 'invalid_address' using errcode = '22023'; end if;
    if rate.region is not null and rate.region <> c_region then raise exception 'shipping_not_available' using errcode = '22023'; end if;
  end if;
  -- Freno a abusos: 5 compras sin pagar por correo en una hora.
  perform pg_advisory_xact_lock(hashtextextended('mail:' || c_email, 0));
  if (select count(*) from public.store_orders s where lower(s.buyer_email) = c_email and s.status = 'pending_payment' and s.created_at > now() - interval '1 hour') >= 5 then
    raise exception 'too_many_pending' using errcode = '22023'; end if;

  v_until := now() + make_interval(mins => cfg.reservation_minutes);
  create temp table if not exists pg_temp.checkout_lines (position integer, product_id uuid, variant_id uuid, kind text, lens_option text, rx_use text, product_name text, color_name text,
    quantity integer, unit_price_clp integer, stock_owner text, lentia_product_id uuid, stock_item_id uuid) on commit drop;
  truncate pg_temp.checkout_lines;
  for it in select value from jsonb_array_elements(p_items) loop
    v_n := v_n + 1; v_kind := it ->> 'kind'; v_lens := it ->> 'lens_option'; v_use := it ->> 'rx_use'; v_variant := (it ->> 'variant_id')::uuid; v_color := null; v_lentia := null; v_item := null;
    if coalesce(it ->> 'quantity', '') !~ '^[1-5]$' then raise exception 'invalid_quantity' using errcode = '22023'; end if;
    v_qty := (it ->> 'quantity')::integer;
    -- Una receta por par: dos lentes con aumento van en dos líneas, aunque sean del mismo marco.
    if v_kind = 'receta' and v_qty <> 1 then raise exception 'invalid_quantity' using errcode = '22023'; end if;
    select * into p from public.products where id = (it ->> 'product_id')::uuid;
    if not found or p.status <> 'published' or coalesce(p.pair_base_price_clp, 0) <= 0 then raise exception 'product_not_available' using errcode = '22023'; end if;
    if v_variant is null and exists (select 1 from public.product_variants v where v.product_id = p.id and v.status = 'published') then
      raise exception 'variant_required' using errcode = '22023'; end if;
    if v_variant is not null then
      select v.color_name into v_color from public.product_variants v where v.id = v_variant and v.product_id = p.id and v.status = 'published';
      if v_color is null then raise exception 'variant_not_available' using errcode = '22023'; end if;
    end if;
    if p.use = 'solar' then
      if v_kind is distinct from 'sol' or v_lens is not null or v_use is not null then raise exception 'lens_not_applicable' using errcode = '22023'; end if;
      v_unit := p.pair_base_price_clp;
    elsif v_kind = 'sin_aumento' then
      if v_lens is distinct from 'filtro-azul' or v_use is not null then raise exception 'lens_required' using errcode = '22023'; end if;
      v_unit := p.pair_base_price_clp + cfg.lens_extra_sin_aumento;
    elsif v_kind = 'receta' then
      if v_lens is null or v_lens not in ('basico', 'antirreflejo', 'filtro-azul') or v_use is null or v_use not in ('lejos', 'cerca') then raise exception 'lens_required' using errcode = '22023'; end if;
      v_unit := p.pair_base_price_clp + case v_lens when 'antirreflejo' then cfg.lens_extra_antirreflejo when 'filtro-azul' then cfg.lens_extra_filtro_azul else cfg.lens_extra_basico end;
      v_rx := true;
    else raise exception 'lens_required' using errcode = '22023';
    end if;
    select * into link from public.lentia_links l where l.product_id = p.id and l.variant_id is not distinct from v_variant;
    if found then v_owner := 'lentia'; v_lentia := link.lentia_product_id; v_has_lentia := true;
    else
      select s.id into v_item from public.stock_items s where s.product_id = p.id and s.variant_id is not distinct from v_variant;
      v_owner := case when v_item is null then 'a_pedido' else 'tienda' end;
      v_no_stock := v_no_stock or v_item is null;
    end if;
    insert into pg_temp.checkout_lines values (v_n, p.id, v_variant, v_kind, v_lens, v_use, p.name, v_color, v_qty, v_unit, v_owner, v_lentia, v_item);
    v_units := v_units + v_qty; v_sub := v_sub + v_qty * v_unit;
  end loop;
  if v_units > 10 then raise exception 'too_many_units' using errcode = '22023'; end if;
  -- Si el precio cambió mientras compraba, se le muestra el nuevo antes de cobrar.
  if p_expected_total is distinct from v_sub + rate.price_clp then raise exception 'total_changed:%', v_sub + rate.price_clp using errcode = '22023'; end if;

  -- Bloqueo en orden fijo: dos compras del último marco hacen fila y la segunda ve la reserva de la primera.
  for stock in select s.* from public.stock_items s where s.id in (select l.stock_item_id from pg_temp.checkout_lines l) order by s.id for update loop
    if private.stock_available(stock.id) < (select sum(l.quantity) from pg_temp.checkout_lines l where l.stock_item_id = stock.id) then
      raise exception 'out_of_stock:%', (select min(l.position) from pg_temp.checkout_lines l where l.stock_item_id = stock.id) using errcode = '22023'; end if;
  end loop;

  select * into v_first from pg_temp.checkout_lines where position = 1;
  insert into public.store_orders (id, user_id, product_id, variant_id, quantity, unit_price_clp, total_clp, subtotal_clp, shipping_clp, shipping_method, shipping_label,
    product_name, color_name, lens_option, needs_prescription, ship_to, buyer_name, buyer_email, buyer_phone, checkout_key, reserved_until)
  values (v_order, auth.uid(), v_first.product_id, v_first.variant_id, v_units, v_first.unit_price_clp, v_sub + rate.price_clp, v_sub, rate.price_clp, rate.method, rate.label,
    v_first.product_name || case v_n when 1 then '' when 2 then ' y 1 más' else ' y ' || (v_n - 1) || ' más' end, case when v_n = 1 then v_first.color_name end,
    case when v_n = 1 and v_first.kind = 'receta' then v_first.lens_option end, v_rx,
    case when rate.method = 'retiro' then jsonb_build_object('recipient', c_name, 'phone', c_phone, 'notes', c_notes)
      else jsonb_build_object('recipient', c_name, 'phone', c_phone, 'region', c_region, 'comuna', c_comuna, 'street', c_street, 'street_number', c_number, 'unit', c_unit, 'notes', c_notes) end,
    c_name, c_email, c_phone, p_key, v_until) returning * into o;
  insert into public.store_order_items (order_id, position, product_id, variant_id, kind, lens_option, rx_use, product_name, color_name, quantity, unit_price_clp, stock_owner, lentia_product_id)
  select v_order, position, product_id, variant_id, kind, lens_option, rx_use, product_name, color_name, quantity, unit_price_clp, stock_owner, lentia_product_id from pg_temp.checkout_lines;
  insert into public.stock_reservations (order_item_id, order_id, stock_item_id, quantity, expires_at)
  select i.id, v_order, l.stock_item_id, l.quantity, v_until from pg_temp.checkout_lines l join public.store_order_items i on i.order_id = v_order and i.position = l.position
  where l.stock_item_id is not null;
  if v_rx then v_rx_state := private.save_order_rx(v_order, p_rx); end if;
  -- Por revisar o por confirmar: no se cobra ni se aparta el marco, porque puede tomar días. Al pagar se vuelve a comprobar el stock.
  if v_rx_state = 'por_revisar' or v_no_stock then
    update public.stock_reservations set status = 'liberada' where order_id = v_order;
    update public.store_orders set reserved_until = null, open_until = now() + make_interval(hours => cfg.rx_open_hours) where id = v_order;
  end if;
  update public.store_orders set rx_state = coalesce(v_rx_state, 'no_aplica'), stock_state = case when v_no_stock then 'por_confirmar' else 'ok' end where id = v_order;
  return jsonb_build_object('rx_state', coalesce(v_rx_state, 'no_aplica'), 'stock_state', case when v_no_stock then 'por_confirmar' else 'ok' end, 'order_id', v_order, 'access_token', o.access_token, 'total_clp', o.total_clp, 'status', o.status, 'repeated', false, 'needs_lentia', v_has_lentia, 'reserved_until', v_until);
end; $$;
revoke all on function public.create_checkout_order(text, uuid, jsonb, jsonb, uuid, integer, jsonb) from public;
grant execute on function public.create_checkout_order(text, uuid, jsonb, jsonb, uuid, integer, jsonb) to anon, authenticated;

create or replace function public.set_checkout_preference(p_secret text, p_order uuid, p_preference text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.check_server(p_secret);
  update public.store_orders set mp_preference_id = left(p_preference, 120) where id = p_order and status in ('pending_payment', 'rejected') and rx_state in ('no_aplica', 'lista', 'confirmada') and stock_state <> 'por_confirmar';
end; $$;
revoke all on function public.set_checkout_preference(text, uuid, text) from public;
grant execute on function public.set_checkout_preference(text, uuid, text) to anon, authenticated;

-- Volver a pagar un pedido abierto: revisa que el stock siga y alarga la reserva.
create or replace function public.renew_checkout(p_secret text, p_order uuid, p_token text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare o public.store_orders; r record; mins integer; v_until timestamptz;
begin
  perform private.check_server(p_secret);
  select * into o from public.store_orders where id = p_order and access_token = p_token for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  if o.status not in ('pending_payment', 'rejected') or o.payment_state = 'pendiente' then raise exception 'not_payable' using errcode = '22023'; end if;
  if o.rx_state not in ('no_aplica', 'lista', 'confirmada') or private.rx_missing(o.id) then raise exception 'rx_pending' using errcode = '22023'; end if;
  if o.stock_state = 'por_confirmar' then raise exception 'stock_pending' using errcode = '22023'; end if;
  select reservation_minutes into mins from public.store_settings where id = 1 and checkout_open;
  if mins is null then raise exception 'checkout_closed' using errcode = '22023'; end if;
  v_until := now() + make_interval(mins => mins);
  for r in select s.id, sum(x.quantity) q from public.stock_reservations x join public.stock_items s on s.id = x.stock_item_id where x.order_id = p_order group by s.id order by s.id loop
    perform 1 from public.stock_items where id = r.id for update;
    if private.stock_available(r.id, p_order) < r.q then raise exception 'out_of_stock:0' using errcode = '22023'; end if;
  end loop;
  update public.stock_reservations set status = 'activa', expires_at = v_until where order_id = p_order and status <> 'consumida';
  update public.store_orders set reserved_until = v_until where id = p_order returning * into o;
  return jsonb_build_object('order_id', o.id, 'access_token', o.access_token, 'total_clp', o.total_clp, 'status', o.status, 'reserved_until', v_until, 'title', o.product_name, 'email', o.buyer_email,
    'needs_lentia', exists (select 1 from public.store_order_items i where i.order_id = o.id and i.stock_owner = 'lentia'));
end; $$;
revoke all on function public.renew_checkout(text, uuid, text) from public;
grant execute on function public.renew_checkout(text, uuid, text) to anon, authenticated;

-- Lo que Lentia debe apartar para un pedido.
create or replace function public.checkout_lentia_lines(p_secret text, p_order uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform private.check_server(p_secret);
  return (select jsonb_build_object('order_id', o.id, 'until', o.reserved_until, 'items', coalesce((select jsonb_agg(jsonb_build_object('product_id', x.lentia_product_id, 'quantity', x.q) order by x.lentia_product_id)
    from (select i.lentia_product_id, sum(i.quantity) q from public.store_order_items i where i.order_id = o.id and i.stock_owner = 'lentia' group by 1) x), '[]'::jsonb))
    from public.store_orders o where o.id = p_order);
end; $$;
revoke all on function public.checkout_lentia_lines(text, uuid) from public;
grant execute on function public.checkout_lentia_lines(text, uuid) to anon, authenticated;

-- Lentia dijo que no queda: el pedido se cierra antes de cobrar.
create or replace function public.cancel_unpaid_checkout(p_secret text, p_order uuid, p_reason text)
returns text language plpgsql security definer set search_path = '' as $$
declare s text;
begin
  perform private.check_server(p_secret);
  if p_reason not in ('expired', 'lentia_sin_stock') then raise exception 'invalid_reason' using errcode = '22023'; end if;
  select status into s from public.store_orders where id = p_order for update;
  if s in ('pending_payment', 'rejected') then
    update public.store_orders set status = 'cancelled', cancel_reason = p_reason where id = p_order;
    -- Nunca se abrió un cobro: no puede llegar un pago tardío y la receta no hace falta.
    if (select mp_preference_id is null from public.store_orders where id = p_order) then perform private.drop_order_rx(p_order); end if;
    return 'cancelled'; end if;
  return s;
end; $$;
revoke all on function public.cancel_unpaid_checkout(text, uuid, text) from public;
grant execute on function public.cancel_unpaid_checkout(text, uuid, text) to anon, authenticated;

-- ---------- Efectos de cada cambio de estado (reemplaza la función de la 03) ----------
alter table public.store_order_private drop constraint store_order_private_stock_result_check;
alter table public.store_order_private add constraint store_order_private_stock_result_check
  check (stock_result is null or stock_result in ('descontado', 'sin_control', 'faltante', 'devuelto', 'en_lentia'));

create or replace function public.store_order_after_status()
returns trigger language plpgsql security definer set search_path = '' as $$
declare s public.store_settings; r record; v_item public.stock_items; v_result text; v_frame integer; v_lens integer; v_missing boolean := false; v_taken boolean := false; v_lentia boolean;
begin
  if new.status is not distinct from old.status then return null; end if;
  insert into public.store_order_events (order_id, from_status, to_status, note, actor_id)
  values (new.id, old.status, new.status, nullif(left(coalesce(current_setting('panel.nota', true), ''), 300), ''), auth.uid());
  v_lentia := exists (select 1 from public.store_order_items i where i.order_id = new.id and i.stock_owner = 'lentia');

  if new.status = 'paid' and old.status in ('pending_payment', 'rejected', 'cancelled') then
    for r in select x.*, i.product_name from public.stock_reservations x join public.store_order_items i on i.id = x.order_item_id
             where x.order_id = new.id and x.status <> 'consumida' order by x.stock_item_id, x.id loop
      select * into v_item from public.stock_items where id = r.stock_item_id for update;
      -- Con la reserva viva el marco es suyo. Si venció, solo lo toma si nadie más lo tiene apartado.
      if v_item.on_hand >= r.quantity and ((r.status = 'activa' and r.expires_at > now()) or private.stock_available(v_item.id, new.id) >= r.quantity) then
        update public.stock_items set on_hand = on_hand - r.quantity, updated_at = now() where id = v_item.id;
        insert into public.stock_movements (stock_item_id, kind, delta, balance_after, order_id, order_item_id, actor_id)
        values (v_item.id, 'venta', -r.quantity, v_item.on_hand - r.quantity, new.id, r.order_item_id, auth.uid());
        update public.stock_reservations set status = 'consumida' where id = r.id;
        v_taken := true;
      else
        update public.stock_reservations set status = 'liberada' where id = r.id;
        v_missing := true;
        perform private.alert(new.id, 'sin_stock', r.order_item_id::text, 'Se pagó ' || r.product_name || ' y ya no quedaba. Repón o devuelve.');
      end if;
    end loop;
    v_result := case when v_missing then 'faltante' when v_taken then 'descontado' when v_lentia then 'en_lentia' else 'sin_control' end;
    select * into s from public.store_settings where id = 1;
    -- Si falta el costo de una línea, el total queda sin dato en vez de quedar corto.
    select case when bool_and(c.frame_cost_clp is not null) then sum(c.frame_cost_clp * i.quantity) end,
      case when bool_and(i.kind = 'sol' or l.cost is not null) then sum(coalesce(l.cost, 0) * i.quantity) end into v_frame, v_lens
      from public.store_order_items i left join public.product_costs c on c.product_id = i.product_id
      cross join lateral (select case i.lens_option when 'basico' then s.cost_lens_basico when 'antirreflejo' then s.cost_lens_antirreflejo when 'filtro-azul' then s.cost_lens_filtro_azul end cost) l
      where i.order_id = new.id;
    insert into public.store_order_private as sp (order_id, cost_frame_clp, cost_lens_clp, cost_packaging_clp, cost_shipping_clp, cost_fee_clp, stock_result)
    values (new.id, v_frame, v_lens, s.cost_packaging, case when new.shipping_method = 'retiro' then 0 else s.cost_shipping end,
      coalesce((select sum(q.fee_clp)::integer from public.store_payments q where q.order_id = new.id and q.status = 'approved' and q.problem is null),
        round(new.total_clp::numeric * s.payment_fee_bp / 10000)::integer), v_result)
    on conflict (order_id) do update set
      cost_frame_clp = coalesce(sp.cost_frame_clp, excluded.cost_frame_clp), cost_lens_clp = coalesce(sp.cost_lens_clp, excluded.cost_lens_clp),
      cost_packaging_clp = coalesce(sp.cost_packaging_clp, excluded.cost_packaging_clp), cost_shipping_clp = coalesce(sp.cost_shipping_clp, excluded.cost_shipping_clp),
      cost_fee_clp = coalesce(sp.cost_fee_clp, excluded.cost_fee_clp), stock_result = excluded.stock_result;
    perform private.enqueue_lentia(new.id, 'venta');
    if new.rx_state in ('por_revisar', 'otra') or private.rx_missing(new.id) then perform private.alert(new.id, 'receta', '', 'Se pagó y falta revisar o recibir la receta. No fabriques todavía.'); end if;
    if new.stock_state = 'por_confirmar' then perform private.alert(new.id, 'sin_stock', 'por_confirmar', 'Se pagó sin haber confirmado que el marco esté. Confírmalo o devuelve.'); end if;
  elsif new.status = 'cancelled' then
    for r in select x.*, m.stock_item_id item, -m.delta sold from public.stock_reservations x left join public.stock_movements m on m.order_item_id = x.order_item_id and m.kind = 'venta'
             where x.order_id = new.id and x.status <> 'liberada' order by x.stock_item_id, x.id loop
      if r.status = 'consumida' then
        update public.stock_items set on_hand = on_hand + r.sold, updated_at = now() where id = r.item returning * into v_item;
        insert into public.stock_movements (stock_item_id, kind, delta, balance_after, reason, order_id, order_item_id, actor_id)
        values (r.item, 'devolucion', r.sold, v_item.on_hand, 'Pedido cancelado', new.id, r.order_item_id, auth.uid());
        update public.store_order_private set stock_result = 'devuelto' where order_id = new.id;
      end if;
      update public.stock_reservations set status = 'liberada' where id = r.id;
    end loop;
    if exists (select 1 from public.lentia_outbox b where b.order_id = new.id and b.kind = 'venta') then perform private.enqueue_lentia(new.id, 'anulacion');
    elsif v_lentia then perform private.enqueue_lentia(new.id, 'liberar');
    end if;
  end if;
  return null;
end; $$;

create or replace function public.store_order_before_status()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'cancelled' and old.status <> 'cancelled' then new.cancel_reason := coalesce(new.cancel_reason, 'manual');
  elsif new.status <> 'cancelled' then new.cancel_reason := null; end if;
  if new.status = 'cancelled' and new.rx_state <> 'no_aplica' then
    new.rx_purge_at := coalesce(new.rx_purge_at, now() + make_interval(days => coalesce((select s.rx_purge_days from public.store_settings s where s.id = 1), 7)));
  else new.rx_purge_at := null; end if;
  -- Marcar pagado a mano tampoco salta la revisión. Un pago real que ya entró siempre se reconoce, y avisa.
  if new.status = 'paid' and old.status in ('pending_payment', 'rejected') and new.mp_payment_id is null and new.rx_state in ('por_revisar', 'otra') then
    raise exception 'rx_pending' using errcode = '22023'; end if;
  if new.status = 'paid' and old.status in ('pending_payment', 'rejected') and new.mp_payment_id is null and new.stock_state = 'por_confirmar' then
    raise exception 'stock_pending' using errcode = '22023'; end if;
  return new;
end; $$;
create trigger store_orders_before_status before update of status on public.store_orders for each row execute function public.store_order_before_status();

-- ---------- Registrar lo que dice Mercado Pago ----------
-- El servidor ya consultó el pago en la API. Se puede llamar mil veces con lo mismo y en desorden: el resultado es el mismo.
create or replace function public.record_store_payment(p_secret text, p_order uuid, p jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare o public.store_orders; old public.store_payments; pay public.store_payments; v_problem text; v_state text; v_good integer; v_in integer; v_back integer; v_until timestamptz; v_main text; v_full boolean;
  v_id text := p ->> 'id'; v_status text := p ->> 'status'; v_amount integer; v_updated timestamptz := (p ->> 'updated_at')::timestamptz; v_live boolean := coalesce((p ->> 'live_mode')::boolean, false);
begin
  perform private.check_server(p_secret);
  if v_id is null or v_status is null or v_updated is null then raise exception 'invalid_payment' using errcode = '22023'; end if;
  select * into o from public.store_orders where id = p_order for update;
  if not found then return jsonb_build_object('result', 'not_found'); end if;
  if p ->> 'currency' = 'CLP' then
    if coalesce(p ->> 'amount', '') !~ '^[1-9][0-9]{0,8}$' then raise exception 'invalid_amount' using errcode = '22023'; end if;
    v_amount := (p ->> 'amount')::integer;
  end if;
  v_problem := case when v_amount is null then 'moneda' when v_amount <> o.total_clp then 'monto'
    when not v_live and not exists (select 1 from private.app_settings a where a.key = 'allow_test_payments' and a.value = 'true') then 'modo_prueba' end;
  select * into old from public.store_payments where mp_payment_id = v_id;
  if found then
    if old.order_id <> p_order then raise exception 'payment_order_mismatch' using errcode = '22023'; end if;
    -- Un aviso atrasado no puede devolver el pago a un estado anterior.
    if old.provider_updated_at > v_updated then return jsonb_build_object('result', 'stale', 'status', o.status, 'payment_state', o.payment_state); end if;
  end if;
  insert into public.store_payments (mp_payment_id, order_id, status, status_detail, method, amount_clp, currency, refunded_clp, fee_clp, net_clp, live_mode, problem, approved_at, provider_updated_at)
  values (v_id, p_order, v_status, left(p ->> 'status_detail', 80), coalesce(p ->> 'method', 'otro'), v_amount, left(p ->> 'currency', 8), coalesce((p ->> 'refunded')::integer, 0),
    (p ->> 'fee')::integer, (p ->> 'net')::integer, v_live, v_problem, (p ->> 'approved_at')::timestamptz, v_updated)
  on conflict (mp_payment_id) do update set status = excluded.status, status_detail = excluded.status_detail, method = excluded.method, refunded_clp = greatest(public.store_payments.refunded_clp, excluded.refunded_clp),
    fee_clp = coalesce(excluded.fee_clp, public.store_payments.fee_clp), net_clp = coalesce(excluded.net_clp, public.store_payments.net_clp), approved_at = coalesce(public.store_payments.approved_at, excluded.approved_at),
    provider_updated_at = excluded.provider_updated_at, received_at = now()
  returning * into pay;

  -- La plata que entró y no calza nunca se pierde en silencio, y nunca marca el pedido como pagado.
  if pay.problem is not null then
    if pay.status in ('approved', 'authorized', 'in_mediation', 'charged_back') then
      perform private.alert(p_order, case pay.problem when 'monto' then 'monto_distinto' when 'moneda' then 'moneda_distinta' else 'pago_de_prueba' end, v_id,
        'Pago ' || v_id || ' por ' || coalesce(pay.amount_clp::text, '?') || ' ' || pay.currency || '; el pedido es de ' || o.total_clp || ' CLP.'); end if;
    return jsonb_build_object('result', 'problem', 'problem', pay.problem, 'status', o.status, 'payment_state', o.payment_state);
  end if;

  if pay.status = 'charged_back' then perform private.alert(p_order, 'contracargo', v_id, 'El banco revirtió el pago ' || v_id || '.');
  elsif pay.status = 'in_mediation' then perform private.alert(p_order, 'reclamo', v_id, 'Hay un reclamo abierto en Mercado Pago por el pago ' || v_id || '.'); end if;

  -- El primer pago aprobado es el del pedido; otro aprobado es un cobro de más.
  select q.mp_payment_id into v_main from public.store_payments q where q.order_id = p_order and q.problem is null and q.approved_at is not null order by q.approved_at, q.mp_payment_id limit 1;
  if v_main is not null and o.mp_payment_id is not null and o.paid_at is not null then v_main := o.mp_payment_id; end if;
  if pay.status = 'approved' and v_main is distinct from v_id and pay.refunded_clp < pay.amount_clp then
    perform private.alert(p_order, 'pago_duplicado', v_id, 'Llegó un segundo pago (' || v_id || ') por ' || pay.amount_clp || '. Hay que devolverlo.');
    return jsonb_build_object('result', 'duplicate', 'status', o.status, 'payment_state', o.payment_state);
  end if;
  if v_main is not null and v_main <> v_id then
    return jsonb_build_object('result', 'secondary', 'status', o.status, 'payment_state', o.payment_state); end if;

  if pay.approved_at is not null then
    v_full := pay.status = 'refunded' or pay.refunded_clp >= pay.amount_clp;
    v_back := case when v_full then pay.amount_clp else pay.refunded_clp end;
    v_state := case when pay.status = 'charged_back' then 'contracargo' when v_full then 'devuelto' when v_back > 0 then 'devuelto_parcial' else 'aprobado' end;
    update public.store_orders set payment_state = v_state, refunded_clp = v_back, mp_payment_id = v_id where id = p_order;
    if o.status in ('pending_payment', 'rejected') or (o.status = 'cancelled' and o.cancel_reason = 'expired') then
      if v_full or pay.status = 'charged_back' then
        if o.status <> 'cancelled' then update public.store_orders set status = 'cancelled', cancel_reason = 'refunded' where id = p_order; end if;
      else
        update public.store_orders set status = 'paid', paid_at = coalesce(pay.approved_at, now()) where id = p_order;
      end if;
    elsif o.status = 'cancelled' and o.paid_at is null and not v_full then
      perform private.alert(p_order, 'pago_en_cancelado', v_id, 'Pagaron un pedido cancelado (' || v_id || '). Hay que devolver ' || pay.amount_clp || '.');
    elsif v_full and o.status in ('paid', 'ordered') then
      perform set_config('panel.nota', 'Pago devuelto completo', true);
      update public.store_orders set status = 'cancelled', cancel_reason = 'refunded' where id = p_order;
      perform set_config('panel.nota', '', true);
    end if;
    -- Cada nuevo monto devuelto va una vez a Lentia, después de la venta.
    if v_back > o.refunded_clp and exists (select 1 from public.lentia_outbox b where b.order_id = p_order and b.kind = 'venta') then
      perform private.enqueue_lentia(p_order, 'devolucion', v_back::text);
      if not v_full then perform private.alert(p_order, 'ajustar_en_lentia', v_back::text, 'Se devolvió una parte (' || v_back || '). La caja de Lentia queda al día; revisa el detalle de la venta.'); end if;
    end if;
  elsif o.status in ('pending_payment', 'rejected') and v_main is null then
    if pay.status in ('pending', 'in_process', 'authorized') then
      -- Pago en revisión: se guarda el marco hasta que Mercado Pago resuelva, con tope de 5 días.
      v_until := least(greatest(coalesce((p ->> 'expires_at')::timestamptz, now() + interval '3 days'), o.reserved_until, now() + interval '1 hour'), now() + interval '5 days');
      update public.store_orders set payment_state = 'pendiente', reserved_until = v_until where id = p_order;
      update public.stock_reservations set expires_at = greatest(expires_at, v_until) where order_id = p_order and status = 'activa';
    elsif pay.status in ('rejected', 'cancelled') and not exists (select 1 from public.store_payments q where q.order_id = p_order and q.problem is null and q.status in ('pending', 'in_process', 'authorized')) then
      update public.store_orders set payment_state = 'rechazado', status = 'rejected', reserved_until = least(reserved_until, now() + interval '30 minutes') where id = p_order;
      update public.stock_reservations r set expires_at = least(r.expires_at, now() + interval '30 minutes') where r.order_id = p_order and r.status = 'activa';
    end if;
  end if;
  select * into o from public.store_orders where id = p_order;
  return jsonb_build_object('result', 'ok', 'status', o.status, 'payment_state', o.payment_state);
end; $$;
revoke all on function public.record_store_payment(text, uuid, jsonb) from public;
grant execute on function public.record_store_payment(text, uuid, jsonb) to anon, authenticated;

-- Cierra lo que venció sin pago. La reserva ya no contaba; esto ordena el estado y avisa a Lentia.
create or replace function public.expire_checkouts(p_secret text)
returns integer language plpgsql security definer set search_path = '' as $$
declare r record; n integer := 0;
begin
  perform private.check_server(p_secret);
  perform set_config('panel.nota', 'Venció sin pago', true);
  for r in select id from public.store_orders where status in ('pending_payment', 'rejected') and greatest(reserved_until, open_until) < now() - interval '10 minutes' order by created_at limit 200 for update skip locked loop
    update public.store_orders set status = 'cancelled', cancel_reason = 'expired' where id = r.id; n := n + 1;
  end loop;
  perform set_config('panel.nota', '', true);
  -- Recetas de compras que no se terminaron: se borran con su archivo al cumplirse el plazo.
  for r in select id from public.store_orders where rx_purge_at < now() order by rx_purge_at limit 200 for update skip locked loop perform private.drop_order_rx(r.id); end loop;
  return n;
end; $$;
revoke all on function public.expire_checkouts(text) from public;
grant execute on function public.expire_checkouts(text) to anon, authenticated;

-- ---------- Devoluciones ----------
create or replace function public.admin_request_refund(p_id uuid, p_order uuid, p_payment text, p_amount integer, p_reason text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare pay public.store_payments; f public.store_refunds; v_used integer;
begin
  if not public.is_admin() then raise exception 'not_admin' using errcode = '42501'; end if;
  perform 1 from public.store_orders where id = p_order for update;
  select * into f from public.store_refunds where id = p_id;
  if found then
    if f.order_id <> p_order or f.mp_payment_id <> p_payment or f.amount_clp <> p_amount then raise exception 'refund_conflict' using errcode = '22023'; end if;
    return jsonb_build_object('id', f.id, 'payment', f.mp_payment_id, 'amount', f.amount_clp, 'status', f.status, 'repeated', true);
  end if;
  select * into pay from public.store_payments where mp_payment_id = p_payment and order_id = p_order;
  if not found or pay.status <> 'approved' or pay.amount_clp is null then raise exception 'payment_not_refundable' using errcode = '22023'; end if;
  if p_reason is null or char_length(btrim(p_reason)) not between 3 and 300 then raise exception 'reason_required' using errcode = '22023'; end if;
  -- Cuenta lo ya devuelto y lo que está en camino: nunca más que lo pagado.
  select greatest(pay.refunded_clp, coalesce(sum(amount_clp) filter (where status = 'aprobada'), 0)) + coalesce(sum(amount_clp) filter (where status in ('solicitada', 'enviada', 'incierta')), 0)
    into v_used from public.store_refunds where mp_payment_id = p_payment;
  if p_amount is null or p_amount <= 0 or p_amount > pay.amount_clp - v_used then raise exception 'refund_too_high' using errcode = '22023'; end if;
  insert into public.store_refunds (id, order_id, mp_payment_id, amount_clp, reason, requested_by) values (p_id, p_order, p_payment, p_amount, btrim(p_reason), auth.uid());
  return jsonb_build_object('id', p_id, 'payment', p_payment, 'amount', p_amount, 'status', 'solicitada', 'repeated', false);
end; $$;
revoke all on function public.admin_request_refund(uuid, uuid, text, integer, text) from public, anon;
grant execute on function public.admin_request_refund(uuid, uuid, text, integer, text) to authenticated;

create or replace function public.record_refund_result(p_secret text, p_id uuid, p_status text, p_mp_refund text default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.check_server(p_secret);
  if p_status not in ('enviada', 'aprobada', 'rechazada', 'incierta') then raise exception 'invalid_status' using errcode = '22023'; end if;
  update public.store_refunds set status = p_status, mp_refund_id = coalesce(p_mp_refund, mp_refund_id) where id = p_id and status not in ('aprobada', 'rechazada');
end; $$;
revoke all on function public.record_refund_result(text, uuid, text, text) from public;
grant execute on function public.record_refund_result(text, uuid, text, text) to anon, authenticated;

-- ---------- Cola hacia Lentia ----------
create or replace function public.claim_lentia_jobs(p_secret text, p_limit integer default 10, p_order uuid default null)
returns table (id bigint, order_id uuid, kind text, payload jsonb) language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
begin
  perform private.check_server(p_secret);
  return query
  with due as (
    select b.id from public.lentia_outbox b where b.status = 'pendiente' and b.next_attempt_at <= now() and (p_order is null or b.order_id = p_order)
      -- La devolución y la anulación esperan a que la venta exista en Lentia.
      and (b.kind in ('venta', 'liberar') or exists (select 1 from public.lentia_outbox v where v.order_id = b.order_id and v.kind = 'venta' and v.status = 'hecho'))
      and (b.kind <> 'anulacion' or not exists (select 1 from public.lentia_outbox d where d.order_id = b.order_id and d.kind = 'devolucion' and d.status = 'pendiente'))
    order by b.id limit least(greatest(p_limit, 1), 50) for update skip locked
  ), taken as (
    update public.lentia_outbox b set attempts = b.attempts + 1, next_attempt_at = now() + interval '2 minutes' from due where b.id = due.id returning b.*
  )
  select t.id, t.order_id, t.kind, case t.kind
    when 'venta' then jsonb_build_object('order_id', o.id, 'ref', upper(left(o.id::text, 8)), 'paid_at', o.paid_at, 'total', o.total_clp, 'shipping', o.shipping_clp, 'shipping_label', o.shipping_label,
      'buyer', jsonb_build_object('name', o.buyer_name, 'email', o.buyer_email, 'phone', o.buyer_phone),
      'items', (select jsonb_agg(jsonb_build_object('product_id', i.lentia_product_id, 'name', i.product_name, 'color', i.color_name, 'kind', i.kind, 'lens', i.lens_option, 'use', i.rx_use, 'quantity', i.quantity, 'unit_price', i.unit_price_clp) order by i.position)
        from public.store_order_items i where i.order_id = o.id),
      'payment', (select jsonb_build_object('id', q.mp_payment_id, 'amount', q.amount_clp, 'method', q.method, 'approved_at', q.approved_at) from public.store_payments q where q.mp_payment_id = o.mp_payment_id and q.order_id = o.id and q.problem is null))
    when 'devolucion' then jsonb_build_object('order_id', o.id, 'payment_id', o.mp_payment_id, 'refunded', t.ref::integer, 'total', o.total_clp)
    else jsonb_build_object('order_id', o.id, 'reason', o.cancel_reason) end
  from taken t join public.store_orders o on o.id = t.order_id order by t.id;
end; $$;
revoke all on function public.claim_lentia_jobs(text, integer, uuid) from public;
grant execute on function public.claim_lentia_jobs(text, integer, uuid) to anon, authenticated;

create or replace function public.finish_lentia_job(p_secret text, p_id bigint, p_ok boolean, p_result jsonb default null, p_error text default null, p_retry boolean default true)
returns text language plpgsql security definer set search_path = '' as $$
declare b public.lentia_outbox;
begin
  perform private.check_server(p_secret);
  select * into b from public.lentia_outbox where id = p_id for update;
  if not found or b.status = 'hecho' then return coalesce(b.status, 'not_found'); end if;
  if p_ok then
    update public.lentia_outbox set status = 'hecho', done_at = now(), result = p_result, last_error = null where id = p_id;
    -- Se vendió en el local entre la reserva y el pago: la venta queda registrada y alguien tiene que resolverlo.
    if jsonb_typeof(p_result -> 'missing') = 'array' and jsonb_array_length(p_result -> 'missing') > 0 then
      perform private.alert(b.order_id, 'sin_stock', b.id::text, 'Lentia no tenía stock para ' || jsonb_array_length(p_result -> 'missing') || ' marco(s) de este pedido pagado.'); end if;
    return 'hecho';
  end if;
  if not p_retry or b.attempts >= 15 then
    update public.lentia_outbox set status = 'revisar', last_error = left(p_error, 300) where id = p_id;
    perform private.alert(b.order_id, 'lentia', b.kind || b.ref, 'Lentia no aceptó la ' || b.kind || ': ' || coalesce(left(p_error, 200), 'sin detalle'));
    return 'revisar';
  end if;
  update public.lentia_outbox set last_error = left(p_error, 300), next_attempt_at = now() + least(power(2, b.attempts), 60) * interval '1 minute' where id = p_id;
  return 'pendiente';
end; $$;
revoke all on function public.finish_lentia_job(text, bigint, boolean, jsonb, text, boolean) from public;
grant execute on function public.finish_lentia_job(text, bigint, boolean, jsonb, text, boolean) to anon, authenticated;

create or replace function public.admin_retry_lentia(p_id bigint)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not_admin' using errcode = '42501'; end if;
  update public.lentia_outbox set status = 'pendiente', attempts = 0, next_attempt_at = now() where id = p_id and status = 'revisar';
end; $$;
revoke all on function public.admin_retry_lentia(bigint) from public, anon;
grant execute on function public.admin_retry_lentia(bigint) to authenticated;

-- ---------- Lo que ve quien compró ----------
create or replace function public.get_store_order(p_order uuid, p_token text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', o.id, 'status', o.status, 'payment_state', o.payment_state, 'cancel_reason', o.cancel_reason, 'total', o.total_clp, 'subtotal', coalesce(o.subtotal_clp, o.total_clp),
    'shipping', o.shipping_clp, 'shipping_method', o.shipping_method, 'shipping_label', o.shipping_label, 'refunded', o.refunded_clp, 'created_at', o.created_at, 'paid_at', o.paid_at,
    'shipped_at', o.shipped_at, 'delivered_at', o.delivered_at, 'carrier', o.carrier, 'tracking', o.tracking_code, 'needs_prescription', o.needs_prescription, 'has_prescription', exists (select 1 from private.order_rx x where x.order_id = o.id) and not private.rx_missing(o.id), 'rx_state', o.rx_state, 'stock_state', o.stock_state, 'rx_message', o.rx_message, 'total_before_rx', o.total_before_rx_clp, 'open_until', o.open_until,
    'reserved_until', o.reserved_until, 'claimed', o.user_id is not null,
    'items', (select coalesce(jsonb_agg(jsonb_build_object('name', i.product_name, 'color', i.color_name, 'kind', i.kind, 'lens', i.lens_option, 'use', i.rx_use, 'quantity', i.quantity, 'unit_price', i.unit_price_clp, 'line_total', i.line_total_clp) order by i.position), '[]'::jsonb)
      from public.store_order_items i where i.order_id = o.id))
  from public.store_orders o where o.id = p_order and o.access_token = p_token;
$$;
revoke all on function public.get_store_order(uuid, text) from public;
grant execute on function public.get_store_order(uuid, text) to anon, authenticated;

-- Quien compró sin cuenta puede sumar el pedido a la suya con el enlace que recibió.
create or replace function public.claim_store_order(p_order uuid, p_token text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'login_required' using errcode = '28000'; end if;
  update public.store_orders set user_id = auth.uid() where id = p_order and access_token = p_token and user_id is null;
  return found or exists (select 1 from public.store_orders where id = p_order and access_token = p_token and user_id = auth.uid());
end; $$;
revoke all on function public.claim_store_order(uuid, text) from public, anon;
grant execute on function public.claim_store_order(uuid, text) to authenticated;

-- Mandar la receta de nuevo: cuando se pidió otra, o cuando el pago entró y ya no estaba.
create or replace function public.submit_order_rx(p_secret text, p_order uuid, p_token text, p_rx jsonb)
returns text language plpgsql security definer set search_path = '' as $$
declare o public.store_orders; v text;
begin
  perform private.check_server(p_secret);
  select * into o from public.store_orders where id = p_order and access_token = p_token for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  if not ((o.status in ('pending_payment', 'rejected') and o.rx_state = 'otra') or (o.status = 'paid' and o.needs_prescription and private.rx_missing(o.id))) then raise exception 'rx_not_expected' using errcode = '22023'; end if;
  v := private.save_order_rx(p_order, p_rx);
  update public.store_orders set rx_state = v, rx_message = null, open_until = case when paid_at is null then now() + make_interval(hours => (select rx_open_hours from public.store_settings where id = 1)) end where id = p_order;
  if o.status = 'paid' and v = 'por_revisar' then perform private.alert(p_order, 'receta', 'nueva', 'Llegó la receta de un pedido ya pagado y hay que revisarla antes de fabricar.'); end if;
  return v;
end; $$;
revoke all on function public.submit_order_rx(text, uuid, text, jsonb) from public;
grant execute on function public.submit_order_rx(text, uuid, text, jsonb) to anon, authenticated;

-- Quien compra desiste antes de pagar: se cierra el pedido y su receta se borra en el acto.
create or replace function public.buyer_cancel_order(p_order uuid, p_token text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  update public.store_orders set status = 'cancelled', cancel_reason = 'comprador' where id = p_order and access_token = p_token and status in ('pending_payment', 'rejected') and payment_state <> 'pendiente';
  if not found then return false; end if;
  perform private.drop_order_rx(p_order);
  return true;
end; $$;
revoke all on function public.buyer_cancel_order(uuid, text) from public;
grant execute on function public.buyer_cancel_order(uuid, text) to anon, authenticated;

-- ---------- Confirmar que el marco está (administración o ventas, que ya mueven stock) ----------
create or replace function public.admin_confirm_order_stock(p_order uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare o public.store_orders; i public.store_order_items; v_link uuid; v_item uuid;
begin
  if not public.is_staff() then raise exception 'not_admin' using errcode = '42501'; end if;
  select * into o from public.store_orders where id = p_order for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  if o.stock_state <> 'por_confirmar' or o.status not in ('pending_payment', 'rejected', 'paid') then raise exception 'status_conflict' using errcode = '40001'; end if;
  -- Si entretanto se vinculó a Lentia o se cargó su saldo, pasa a descontarse de ahí y al pagar se comprueba como cualquier otro.
  if o.status <> 'paid' then
    for i in select * from public.store_order_items where order_id = p_order and stock_owner = 'a_pedido' order by position loop
      select l.lentia_product_id into v_link from public.lentia_links l where l.product_id = i.product_id and l.variant_id is not distinct from i.variant_id;
      select s.id into v_item from public.stock_items s where s.product_id = i.product_id and s.variant_id is not distinct from i.variant_id;
      if v_link is not null then update public.store_order_items set stock_owner = 'lentia', lentia_product_id = v_link where id = i.id;
      elsif v_item is not null then
        update public.store_order_items set stock_owner = 'tienda' where id = i.id;
        insert into public.stock_reservations (order_item_id, order_id, stock_item_id, quantity, status, expires_at) values (i.id, p_order, v_item, i.quantity, 'liberada', now());
      end if;
    end loop;
  end if;
  update public.store_orders set stock_state = 'confirmado', stock_confirmed_at = now(), stock_confirmed_by = auth.uid(),
    open_until = case when paid_at is null then now() + make_interval(hours => (select rx_open_hours from public.store_settings where id = 1)) end where id = p_order;
end; $$;
revoke all on function public.admin_confirm_order_stock(uuid) from public, anon;
grant execute on function public.admin_confirm_order_stock(uuid) to authenticated;

-- ---------- Revisar la receta de un pedido (solo administración) ----------
create or replace function public.admin_order_rx(p_order uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v jsonb;
begin
  if not public.is_admin() then raise exception 'not_admin' using errcode = '42501'; end if;
  select jsonb_agg(jsonb_build_object('item_id', i.id, 'position', i.position, 'name', i.product_name, 'color', i.color_name, 'lens', i.lens_option, 'use', i.rx_use, 'quantity', i.quantity, 'unit_price', i.unit_price_clp,
      'source', x.source, 'reason', x.reason, 'prism', x.prism, 'pd', x.pd, 'file_mime', x.file_mime, 'prescription_id', x.prescription_id,
      'od', jsonb_build_object('sph', x.od_sph, 'cyl', x.od_cyl, 'axis', x.od_axis, 'add', x.od_add), 'oi', jsonb_build_object('sph', x.oi_sph, 'cyl', x.oi_cyl, 'axis', x.oi_axis, 'add', x.oi_add)) order by i.position)
    into v from public.store_order_items i left join private.order_rx x on x.order_item_id = i.id where i.order_id = p_order and i.kind = 'receta';
  if v is null then return null; end if;
  if exists (select 1 from private.order_rx where order_id = p_order) then perform private.rx_log(p_order, 'vista'); end if;
  return (select jsonb_build_object('state', o.rx_state, 'message', o.rx_message, 'total_before', o.total_before_rx_clp, 'open_until', o.open_until, 'purge_at', o.rx_purge_at, 'items', v,
    'log', (select coalesce(jsonb_agg(jsonb_build_object('action', l.action, 'at', l.at, 'actor', l.actor_id) order by l.id desc), '[]') from (select * from private.order_rx_log where order_id = p_order order by id desc limit 10) l)) from public.store_orders o where o.id = p_order);
end; $$;
revoke all on function public.admin_order_rx(uuid) from public, anon;
grant execute on function public.admin_order_rx(uuid) to authenticated;

create or replace function public.admin_order_rx_file(p_item uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare x private.order_rx;
begin
  if not public.is_admin() then raise exception 'not_admin' using errcode = '42501'; end if;
  select * into x from private.order_rx where order_item_id = p_item and file is not null;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  perform private.rx_log(x.order_id, 'archivo');
  return jsonb_build_object('mime', x.file_mime, 'data', encode(x.file, 'base64'));
end; $$;
revoke all on function public.admin_order_rx_file(uuid) from public, anon;
grant execute on function public.admin_order_rx_file(uuid) to authenticated;

-- Confirmar el precio de cada par ya con la receta a la vista. p_prices: {"<línea>": precio por par}. Recién ahí se puede pagar.
create or replace function public.admin_confirm_order_rx(p_order uuid, p_expected_total integer, p_prices jsonb)
returns integer language plpgsql security definer set search_path = '' as $$
declare o public.store_orders; i record; v_sub integer;
begin
  if not public.is_admin() then raise exception 'not_admin' using errcode = '42501'; end if;
  select * into o from public.store_orders where id = p_order for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  if o.rx_state <> 'por_revisar' or o.status not in ('pending_payment', 'rejected', 'paid') or o.total_clp is distinct from p_expected_total then raise exception 'status_conflict' using errcode = '40001'; end if;
  if o.status = 'paid' then -- ya cobrado: se da por buena la receta y el precio no cambia
    update public.store_orders set rx_state = 'confirmada' where id = p_order; perform private.rx_log(p_order, 'confirmada'); return o.total_clp; end if;
  for i in select id, unit_price_clp from public.store_order_items where order_id = p_order and kind = 'receta' loop
    if coalesce(p_prices ->> i.id::text, '') !~ '^[1-9][0-9]{0,6}$' then raise exception 'invalid_price' using errcode = '22023'; end if;
    update public.store_order_items set unit_price_clp = (p_prices ->> i.id::text)::integer where id = i.id;
  end loop;
  select sum(line_total_clp)::integer into v_sub from public.store_order_items where order_id = p_order;
  update public.store_orders set subtotal_clp = v_sub, total_clp = v_sub + shipping_clp, unit_price_clp = (select unit_price_clp from public.store_order_items where order_id = p_order and position = 1),
    total_before_rx_clp = o.total_clp, rx_state = 'confirmada', rx_message = null, reserved_until = null, open_until = now() + make_interval(hours => (select rx_open_hours from public.store_settings where id = 1)) where id = p_order;
  perform private.rx_log(p_order, 'confirmada');
  return v_sub + o.shipping_clp;
end; $$;
revoke all on function public.admin_confirm_order_rx(uuid, integer, jsonb) from public, anon;
grant execute on function public.admin_confirm_order_rx(uuid, integer, jsonb) to authenticated;

-- No se lee o falta algo: se pide otra y la que no sirve se borra.
create or replace function public.admin_ask_order_rx(p_order uuid, p_message text)
returns void language plpgsql security definer set search_path = '' as $$
declare o public.store_orders;
begin
  if not public.is_admin() then raise exception 'not_admin' using errcode = '42501'; end if;
  if p_message is null or char_length(btrim(p_message)) not between 5 and 200 then raise exception 'reason_required' using errcode = '22023'; end if;
  select * into o from public.store_orders where id = p_order for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  if o.rx_state <> 'por_revisar' or o.status not in ('pending_payment', 'rejected', 'paid') then raise exception 'status_conflict' using errcode = '40001'; end if;
  perform private.drop_order_rx(p_order);
  update public.store_orders set rx_state = 'otra', rx_message = btrim(p_message), open_until = case when paid_at is null then now() + make_interval(hours => (select rx_open_hours from public.store_settings where id = 1)) end where id = p_order;
  perform private.rx_log(p_order, 'pedida_otra');
end; $$;
revoke all on function public.admin_ask_order_rx(uuid, text) from public, anon;
grant execute on function public.admin_ask_order_rx(uuid, text) to authenticated;

-- ---------- Cuadre ----------
-- Por pedido: lo cobrado debe ser igual al total y lo devuelto igual en los dos lados. IVA incluido al 19 %, en pesos enteros.
create or replace view public.store_reconciliation with (security_invoker = true) as
  select o.id as order_id, o.created_at, o.paid_at, o.status, o.payment_state, o.subtotal_clp, o.shipping_clp, o.total_clp,
    o.total_clp - round(o.total_clp / 1.19)::integer as iva_included_clp, coalesce(q.charged, 0) as charged_clp, coalesce(q.refunded, 0) as refunded_clp, q.fee as fee_clp, q.net as net_clp,
    b.status as lentia_status, (b.result ->> 'folio') as lentia_folio,
    -- Lo que quedó en caja es lo que el pedido dice: sirve también tras devolver un cobro repetido o un pedido completo.
    (coalesce(q.charged, 0) - coalesce(q.refunded, 0) = o.total_clp - o.refunded_clp and (o.status <> 'cancelled' or o.refunded_clp = o.total_clp) and o.payment_state <> 'contracargo' and b.status is not distinct from 'hecho') as balanced
  from public.store_orders o
  left join lateral (select sum(amount_clp)::integer charged, sum(case when p.status = 'refunded' then p.amount_clp else p.refunded_clp end)::integer refunded, sum(fee_clp)::integer fee, sum(net_clp)::integer net from public.store_payments p
    where p.order_id = o.id and p.problem is null and p.approved_at is not null) q on true
  left join public.lentia_outbox b on b.order_id = o.id and b.kind = 'venta'
  where o.paid_at is not null and (select public.is_admin()); -- ventas ve pedidos, no el cuadre
revoke all on public.store_reconciliation from public, anon, authenticated;
grant select on public.store_reconciliation to authenticated;

commit;
