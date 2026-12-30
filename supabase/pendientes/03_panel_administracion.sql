-- PENDIENTE, NO APLICADA. Panel de administración: roles, historial y despacho de pedidos, costos, stock, motor 3D,
-- portada editable, datos para Google, registro de cambios y visitas anónimas.
-- Solo proyecto optica-virtual. No toca Lentia, recetas, usuarios ni permisos de administración.
-- Se aplica JUNTO con el despliegue del panel nuevo: quita el cambio directo de estado que usaba el panel anterior.
-- Prueba: tests/panel-administracion.sql (Postgres local, ver docs/panel-administracion.md).
begin;

-- ---------- Roles ----------
-- admin: todo. ventas: pedidos y stock, sin costos, recetas, precios, publicación ni personas. customer: sin panel.
-- Esta migración NO cambia el permiso de nadie: solo permite que exista "ventas".
alter table public.profiles drop constraint profiles_role_check;
alter table public.profiles add constraint profiles_role_check check (role in ('admin', 'ventas', 'customer'));
create or replace function public.panel_role()
returns text language sql stable security definer set search_path = ''
as $$ select p.role from public.profiles p where p.id = (select auth.uid()) and p.role in ('admin', 'ventas'); $$;
create or replace function public.is_staff()
returns boolean language sql stable security definer set search_path = '' as $$ select coalesce(public.panel_role() is not null, false); $$;
-- Quién puede mirar pedidos. La usa también la migración de compras.
create or replace function public.can_view_orders()
returns boolean language sql stable security definer set search_path = '' as $$ select public.is_staff(); $$;
revoke all on function public.panel_role(), public.is_staff(), public.can_view_orders() from public;
grant execute on function public.panel_role(), public.is_staff(), public.can_view_orders() to anon, authenticated;
create policy "ventas lee pedidos" on public.store_orders for select to authenticated using ((select public.can_view_orders()));

-- ---------- Ajustes y costos (solo administración) ----------
create table public.store_settings (
  id integer primary key default 1 check (id = 1),
  cost_lens_basico integer check (cost_lens_basico >= 0),
  cost_lens_antirreflejo integer check (cost_lens_antirreflejo >= 0),
  cost_lens_filtro_azul integer check (cost_lens_filtro_azul >= 0),
  cost_packaging integer check (cost_packaging >= 0),
  cost_shipping integer check (cost_shipping >= 0),
  payment_fee_bp integer check (payment_fee_bp between 0 and 3000), -- centésimas de punto: 380 = 3,80 %
  model3d_credit_cap integer not null default 100 check (model3d_credit_cap between 0 and 100000),
  model3d_credit_clp integer check (model3d_credit_clp >= 0),
  updated_at timestamptz not null default now()
);
insert into public.store_settings (id) values (1);

create table public.product_costs (
  product_id uuid primary key references public.products (id) on delete cascade,
  frame_cost_clp integer not null check (frame_cost_clp >= 0),
  updated_at timestamptz not null default now()
);

-- ---------- Pedidos ----------
alter table public.store_orders
  add column carrier text check (carrier is null or char_length(carrier) between 2 and 60),
  add column tracking_code text check (tracking_code is null or tracking_code ~ '^[A-Za-z0-9-]{4,40}$'),
  add column shipped_at timestamptz,
  add column delivered_at timestamptz;

-- Nota interna y costos van aparte: la persona que compró con cuenta puede leer su fila de store_orders.
create table public.store_order_private (
  order_id uuid primary key references public.store_orders (id) on delete cascade,
  note text check (note is null or char_length(note) <= 1000),
  cost_frame_clp integer check (cost_frame_clp >= 0),
  cost_lens_clp integer check (cost_lens_clp >= 0),
  cost_packaging_clp integer check (cost_packaging_clp >= 0),
  cost_shipping_clp integer check (cost_shipping_clp >= 0),
  cost_fee_clp integer check (cost_fee_clp >= 0),
  stock_result text check (stock_result is null or stock_result in ('descontado', 'sin_control', 'faltante', 'devuelto')),
  updated_at timestamptz not null default now()
);

create table public.store_order_events (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.store_orders (id) on delete cascade,
  from_status text not null,
  to_status text not null,
  note text check (note is null or char_length(note) <= 300),
  actor_id uuid references auth.users (id) on delete set null, -- null: lo registró el pago
  created_at timestamptz not null default now()
);
create index store_order_events_order_idx on public.store_order_events (order_id, created_at);

-- ---------- Stock ----------
-- Una fila por marco y color que se controla. Sin fila = se pide a la importadora cuando se vende.
create table public.stock_items (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  variant_id uuid references public.product_variants (id) on delete cascade,
  on_hand integer not null default 0 check (on_hand between 0 and 100000),
  min_stock integer not null default 1 check (min_stock between 0 and 1000),
  updated_at timestamptz not null default now(),
  unique nulls not distinct (product_id, variant_id)
);
create table public.stock_movements (
  id bigint generated always as identity primary key,
  stock_item_id uuid not null references public.stock_items (id) on delete cascade,
  kind text not null check (kind in ('entrada', 'salida', 'ajuste', 'venta', 'devolucion')),
  delta integer not null,
  balance_after integer not null check (balance_after >= 0),
  reason text check (reason is null or char_length(reason) <= 200),
  order_id uuid references public.store_orders (id) on delete set null,
  request_id uuid unique,
  actor_id uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  check (kind = 'ajuste' or delta <> 0),
  check ((kind in ('entrada', 'devolucion') and delta > 0) or (kind in ('salida', 'venta') and delta < 0) or kind = 'ajuste')
);
create index stock_movements_item_idx on public.stock_movements (stock_item_id, id desc);
create unique index stock_movements_once_per_order on public.stock_movements (order_id, kind) where order_id is not null;

-- ---------- Motor 3D ----------
create table public.model_jobs (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  origin text not null check (origin in ('fotos', 'archivo', 'blender')),
  license text not null check (license in ('propia', 'cc-by-meshy')),
  status text not null default 'borrador'
    check (status in ('borrador', 'enviando', 'generando', 'revision', 'aprobado', 'rechazado', 'fallido', 'incierto')),
  photo_paths text[] not null default '{}' check (cardinality(photo_paths) <= 4),
  options jsonb not null default '{}',
  estimated_credits integer check (estimated_credits >= 0),
  consumed_credits integer check (consumed_credits >= 0),
  provider_task_id text check (provider_task_id is null or provider_task_id ~ '^[A-Za-z0-9_-]{8,80}$'),
  progress integer not null default 0 check (progress between 0 and 100),
  frame jsonb check (frame is null or (jsonb_typeof(frame) = 'object' and pg_column_size(frame) < 20000)), -- medidas, anclajes y partes supuestas
  draft_path text check (draft_path is null or draft_path ~* '\.glb$'),
  size_bytes bigint check (size_bytes >= 0),
  error text check (error is null or char_length(error) <= 300),
  submitted_at timestamptz,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (status not in ('revision', 'aprobado') or draft_path is not null)
);
create index model_jobs_created_idx on public.model_jobs (created_at desc);
create unique index model_jobs_provider_task on public.model_jobs (provider_task_id) where provider_task_id is not null;

-- Un modelo por color. Los de antes quedan como "sin color" y siguen siendo únicos por marco.
alter table public.product_models
  add column variant_id uuid references public.product_variants (id) on delete cascade,
  add column origin text not null default 'archivo' check (origin in ('fotos', 'archivo', 'blender')),
  add column license text not null default 'propia' check (license in ('propia', 'cc-by-meshy')),
  add column accuracy text not null default 'referencial' check (accuracy in ('referencial', 'comprobado')),
  add column frame jsonb,
  add column job_id uuid references public.model_jobs (id) on delete set null,
  -- El probador usa medidas: no puede haber "comprobado" sin ellas.
  drop constraint product_models_product_id_key,
  add constraint product_models_one_per_color unique nulls not distinct (product_id, variant_id),
  add constraint product_models_checked check (accuracy = 'referencial' or frame is not null);

-- ---------- Seguridad de filas: todo lo nuevo es solo administración ----------
do $$ declare t text; begin
  foreach t in array array['store_settings','product_costs','store_order_private','store_order_events','stock_items','stock_movements','model_jobs'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('create policy "solo administracion lee" on public.%I for select to authenticated using ((select public.is_admin()))', t);
  end loop;
  foreach t in array array['store_order_events','stock_items','stock_movements'] loop
    execute format('create policy "ventas lee" on public.%I for select to authenticated using ((select public.is_staff()))', t);
  end loop;
  -- Escritura directa solo donde no hay reglas que saltarse. Stock e historial cambian únicamente por las funciones de abajo.
  foreach t in array array['store_settings','product_costs','store_order_private','model_jobs'] loop
    execute format('grant insert, update on public.%I to authenticated', t);
    execute format('create policy "solo administracion agrega" on public.%I for insert to authenticated with check ((select public.is_admin()))', t);
    execute format('create policy "solo administracion edita" on public.%I for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()))', t);
    execute format('create trigger %I before update on public.%I for each row execute function public.touch_updated_at()', t || '_touch', t);
  end loop;
end; $$;

-- ---------- Cambios de estado ----------
-- Misma tabla que src/lib/admin/order-status.ts (una prueba compara ambas).
create or replace function public.store_order_can_move(p_from text, p_to text)
returns boolean language sql immutable set search_path = '' as $$
  select (p_from, p_to) in (
    ('pending_payment', 'paid'), ('pending_payment', 'cancelled'),
    ('rejected', 'paid'), ('rejected', 'cancelled'),
    ('paid', 'ordered'), ('paid', 'shipped'), ('paid', 'cancelled'),
    ('ordered', 'shipped'), ('ordered', 'paid'), ('ordered', 'cancelled'),
    ('shipped', 'delivered'), ('shipped', 'ordered'),
    ('delivered', 'shipped')
  );
$$;

-- Historial, costos y stock siguen a cualquier cambio de estado, venga del panel o de Mercado Pago.
-- Nunca impide confirmar un pago: si falta stock lo deja anotado como "faltante".
create or replace function public.store_order_after_status()
returns trigger language plpgsql security definer set search_path = '' as $$
declare s public.store_settings; v_frame integer; v_lens integer; v_item public.stock_items; v_result text; v_sold integer;
begin
  if new.status is not distinct from old.status then return null; end if;
  insert into public.store_order_events (order_id, from_status, to_status, note, actor_id)
  values (new.id, old.status, new.status, nullif(left(coalesce(current_setting('panel.nota', true), ''), 300), ''), auth.uid());

  if new.status = 'paid' and old.status in ('pending_payment', 'rejected') then
    select * into s from public.store_settings where id = 1;
    select c.frame_cost_clp into v_frame from public.product_costs c where c.product_id = new.product_id;
    v_lens := case new.lens_option when 'basico' then s.cost_lens_basico when 'antirreflejo' then s.cost_lens_antirreflejo
      when 'filtro-azul' then s.cost_lens_filtro_azul else 0 end;
    select * into v_item from public.stock_items i
      where i.product_id = new.product_id and i.variant_id is not distinct from new.variant_id for update;
    if not found then v_result := 'sin_control';
    elsif v_item.on_hand < new.quantity then v_result := 'faltante';
    else
      update public.stock_items set on_hand = on_hand - new.quantity, updated_at = now() where id = v_item.id;
      insert into public.stock_movements (stock_item_id, kind, delta, balance_after, reason, order_id, actor_id)
      values (v_item.id, 'venta', -new.quantity, v_item.on_hand - new.quantity, null, new.id, auth.uid());
      v_result := 'descontado';
    end if;
    insert into public.store_order_private as sp (order_id, cost_frame_clp, cost_lens_clp, cost_packaging_clp, cost_shipping_clp, cost_fee_clp, stock_result)
    values (new.id, v_frame * new.quantity, v_lens * new.quantity, s.cost_packaging, s.cost_shipping,
      round(new.total_clp::numeric * s.payment_fee_bp / 10000)::integer, v_result)
    on conflict (order_id) do update set
      cost_frame_clp = coalesce(sp.cost_frame_clp, excluded.cost_frame_clp), cost_lens_clp = coalesce(sp.cost_lens_clp, excluded.cost_lens_clp),
      cost_packaging_clp = coalesce(sp.cost_packaging_clp, excluded.cost_packaging_clp), cost_shipping_clp = coalesce(sp.cost_shipping_clp, excluded.cost_shipping_clp),
      cost_fee_clp = coalesce(sp.cost_fee_clp, excluded.cost_fee_clp), stock_result = excluded.stock_result;
  elsif new.status = 'cancelled' then
    select m.stock_item_id, -m.delta into v_item.id, v_sold from public.stock_movements m where m.order_id = new.id and m.kind = 'venta';
    if found then
      update public.stock_items set on_hand = on_hand + v_sold, updated_at = now() where id = v_item.id returning on_hand into v_item.on_hand;
      insert into public.stock_movements (stock_item_id, kind, delta, balance_after, reason, order_id, actor_id)
      values (v_item.id, 'devolucion', v_sold, v_item.on_hand, 'Pedido cancelado', new.id, auth.uid());
      update public.store_order_private set stock_result = 'devuelto' where order_id = new.id;
    end if;
  end if;
  return null;
end; $$;
revoke all on function public.store_order_after_status() from public, anon, authenticated;
create trigger store_orders_after_status after update of status on public.store_orders
  for each row execute function public.store_order_after_status();

create or replace function public.admin_move_order(p_order uuid, p_expected text, p_to text, p_note text default null, p_carrier text default null, p_tracking text default null)
returns text language plpgsql security definer set search_path = '' as $$
declare o public.store_orders; v_note text := nullif(btrim(coalesce(p_note, '')), ''); v_carrier text := nullif(btrim(coalesce(p_carrier, '')), '');
  v_tracking text := nullif(btrim(coalesce(p_tracking, '')), '');
begin
  if not public.is_staff() then raise exception 'not_admin' using errcode = '42501'; end if;
  -- Ventas prepara y despacha. Cobrar a mano, cancelar o corregir hacia atrás es del administrador.
  if not public.is_admin() and (p_expected, p_to) not in (('paid', 'ordered'), ('paid', 'shipped'), ('ordered', 'shipped'), ('shipped', 'delivered')) then
    raise exception 'not_admin' using errcode = '42501'; end if;
  select * into o from public.store_orders where id = p_order for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  if o.status is distinct from p_expected then raise exception 'status_conflict' using errcode = '40001'; end if;
  if not coalesce(public.store_order_can_move(o.status, p_to), false) then raise exception 'invalid_transition' using errcode = '22023'; end if;
  -- Marcar pagado a mano, corregir hacia atrás o cancelar exige explicar por qué.
  if v_note is null and (p_to = 'cancelled' or (p_to = 'paid') or (o.status, p_to) in (('shipped', 'ordered'), ('delivered', 'shipped'))) then
    raise exception 'note_required' using errcode = '22023'; end if;
  if char_length(v_note) > 300 then raise exception 'note_too_long' using errcode = '22023'; end if;
  if p_to = 'shipped' and coalesce(v_carrier, o.carrier) is null then raise exception 'carrier_required' using errcode = '22023'; end if;
  perform set_config('panel.nota', coalesce(v_note, ''), true);
  update public.store_orders set status = p_to,
    carrier = case when p_to = 'shipped' then coalesce(v_carrier, carrier) else carrier end,
    tracking_code = case when p_to = 'shipped' then coalesce(v_tracking, tracking_code) else tracking_code end,
    paid_at = case when p_to = 'paid' then coalesce(paid_at, now()) else paid_at end,
    shipped_at = case when p_to = 'shipped' then coalesce(shipped_at, now()) when p_to = 'ordered' then null else shipped_at end,
    delivered_at = case when p_to = 'delivered' then now() when p_to = 'shipped' then null else delivered_at end
  where id = p_order;
  perform set_config('panel.nota', '', true);
  return p_to;
end; $$;
revoke all on function public.admin_move_order(uuid, text, text, text, text, text) from public, anon;
grant execute on function public.admin_move_order(uuid, text, text, text, text, text) to authenticated;
revoke update (status) on public.store_orders from authenticated;

-- ---------- Movimientos de stock ----------
-- ajuste: p_quantity es lo contado. entrada y salida: unidades que se suman o restan. p_request evita duplicar si se reenvía.
create or replace function public.admin_move_stock(p_product uuid, p_variant uuid, p_kind text, p_quantity integer, p_reason text, p_request uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare i public.stock_items; v_new integer; v_prev integer; v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  if not public.is_staff() then raise exception 'not_admin' using errcode = '42501'; end if;
  if p_request is null then raise exception 'request_required' using errcode = '22023'; end if;
  if p_kind is null or p_kind not in ('entrada', 'salida', 'ajuste') then raise exception 'invalid_kind' using errcode = '22023'; end if;
  if p_quantity is null or p_quantity < (case when p_kind = 'ajuste' then 0 else 1 end) or p_quantity > 10000 then raise exception 'invalid_quantity' using errcode = '22023'; end if;
  if char_length(v_reason) > 200 then raise exception 'reason_too_long' using errcode = '22023'; end if;
  if p_kind = 'salida' and v_reason is null then raise exception 'reason_required' using errcode = '22023'; end if;
  if p_variant is not null and not exists (select 1 from public.product_variants v where v.id = p_variant and v.product_id = p_product) then
    raise exception 'variant_product_mismatch' using errcode = '22023'; end if;
  insert into public.stock_items (product_id, variant_id) values (p_product, p_variant) on conflict (product_id, variant_id) do nothing;
  select * into i from public.stock_items s where s.product_id = p_product and s.variant_id is not distinct from p_variant for update;
  select m.balance_after into v_prev from public.stock_movements m where m.request_id = p_request;
  if found then return v_prev; end if;
  v_new := case p_kind when 'entrada' then i.on_hand + p_quantity when 'salida' then i.on_hand - p_quantity else p_quantity end;
  if v_new < 0 then raise exception 'not_enough_stock' using errcode = '22023'; end if;
  update public.stock_items set on_hand = v_new, updated_at = now() where id = i.id;
  insert into public.stock_movements (stock_item_id, kind, delta, balance_after, reason, request_id, actor_id)
  values (i.id, p_kind, v_new - i.on_hand, v_new, v_reason, p_request, auth.uid());
  return v_new;
end; $$;
revoke all on function public.admin_move_stock(uuid, uuid, text, integer, text, uuid) from public, anon;
grant execute on function public.admin_move_stock(uuid, uuid, text, integer, text, uuid) to authenticated;

create or replace function public.admin_set_min_stock(p_item uuid, p_min integer)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not_admin' using errcode = '42501'; end if;
  if p_min is null or p_min not between 0 and 1000 then raise exception 'invalid_quantity' using errcode = '22023'; end if;
  update public.stock_items set min_stock = p_min, updated_at = now() where id = p_item;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
end; $$;
revoke all on function public.admin_set_min_stock(uuid, integer) from public, anon;
grant execute on function public.admin_set_min_stock(uuid, integer) to authenticated;

-- ---------- Envío único al generador 3D ----------
-- Reserva créditos bajo el tope mensual y pasa el trabajo a "enviando" una sola vez: dos clics no cobran dos modelos.
create or replace function public.admin_claim_model_job(p_job uuid, p_credits integer)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_cap integer; v_used integer;
begin
  if not public.is_admin() then raise exception 'not_admin' using errcode = '42501'; end if;
  select model3d_credit_cap into v_cap from public.store_settings where id = 1 for update;
  select coalesce(sum(coalesce(consumed_credits, estimated_credits, 0)), 0) into v_used from public.model_jobs
    where submitted_at >= date_trunc('month', now() at time zone 'America/Santiago') at time zone 'America/Santiago';
  if v_used + p_credits > v_cap then raise exception 'credit_cap' using errcode = '22023'; end if;
  update public.model_jobs set status = 'enviando', submitted_at = now(), error = null
    where id = p_job and status = 'borrador' and origin = 'fotos' and estimated_credits = p_credits and cardinality(photo_paths) between 3 and 4;
  return found;
end; $$;
revoke all on function public.admin_claim_model_job(uuid, integer) from public, anon;
grant execute on function public.admin_claim_model_job(uuid, integer) to authenticated;

-- ---------- Archivos de trabajo privados ----------
-- Fotos de origen y modelos sin aprobar. Al aprobar, el GLB se copia al bucket público product-models.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('modelos-trabajo', 'modelos-trabajo', false, 31457280, array['image/jpeg', 'image/png', 'image/webp', 'model/gltf-binary'])
on conflict (id) do nothing;
create policy "modelos en trabajo solo administracion" on storage.objects for all to authenticated
  using (bucket_id = 'modelos-trabajo' and (select public.is_admin()))
  with check (bucket_id = 'modelos-trabajo' and (select public.is_admin()));

-- ---------- Personas del panel ----------
create or replace function public.admin_list_staff()
returns table (id uuid, email text, full_name text, role text, created_at timestamptz) language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not_admin' using errcode = '42501'; end if;
  return query select p.id, u.email::text, p.full_name, p.role, p.created_at from public.profiles p join auth.users u on u.id = p.id
    where p.role in ('admin', 'ventas') order by p.role, u.email;
end; $$;
-- Nadie se cambia a sí mismo y siempre queda un administrador.
create or replace function public.admin_set_role(p_email text, p_role text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_old text;
begin
  if not public.is_admin() then raise exception 'not_admin' using errcode = '42501'; end if;
  if p_role is null or p_role not in ('admin', 'ventas', 'customer') then raise exception 'invalid_role' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtext('panel.roles'));
  select p.id, p.role into v_id, v_old from public.profiles p join auth.users u on u.id = p.id
    where lower(u.email) = lower(btrim(p_email)) and u.email_confirmed_at is not null;
  if v_id is null then raise exception 'no_account' using errcode = 'P0002'; end if;
  if v_id = auth.uid() then raise exception 'own_role' using errcode = '22023'; end if;
  if v_old = 'admin' and p_role <> 'admin' and (select count(*) from public.profiles where role = 'admin') < 2 then raise exception 'last_admin' using errcode = '22023'; end if;
  update public.profiles set role = p_role where id = v_id;
end; $$;
revoke all on function public.admin_list_staff(), public.admin_set_role(text, text) from public, anon;
grant execute on function public.admin_list_staff(), public.admin_set_role(text, text) to authenticated;

-- ---------- Portada editable ----------
-- Cada publicación es una fila nueva. Volver atrás publica una copia de la versión elegida: el historial no se reescribe.
create table public.site_content (
  id bigint generated always as identity primary key,
  status text not null check (status in ('borrador', 'publicado', 'anterior')),
  body jsonb not null check (jsonb_typeof(body) = 'object' and octet_length(body::text) <= 60000),
  copied_from bigint references public.site_content (id) on delete set null,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  published_at timestamptz,
  check ((status = 'borrador') = (published_at is null))
);
create unique index site_content_one_draft on public.site_content (status) where status = 'borrador';
create unique index site_content_one_live on public.site_content (status) where status = 'publicado';
alter table public.site_content enable row level security;
revoke all on public.site_content from public, anon, authenticated;
grant select on public.site_content to authenticated;
create policy "solo administracion lee" on public.site_content for select to authenticated using ((select public.is_admin()));
-- La tienda lee solo lo publicado y sin saber quién lo escribió.
create or replace function public.store_content()
returns jsonb language sql stable security definer set search_path = '' as $$ select body from public.site_content where status = 'publicado'; $$;
revoke all on function public.store_content() from public;
grant execute on function public.store_content() to anon, authenticated;

create or replace function public.admin_save_content(p_body jsonb)
returns bigint language plpgsql security definer set search_path = '' as $$
declare v_id bigint;
begin
  if not public.is_admin() then raise exception 'not_admin' using errcode = '42501'; end if;
  if p_body is null or jsonb_typeof(p_body) <> 'object' then raise exception 'invalid_content' using errcode = '22023'; end if;
  if octet_length(p_body::text) > 60000 then raise exception 'content_too_big' using errcode = '22023'; end if;
  insert into public.site_content (status, body, created_by) values ('borrador', p_body, auth.uid())
  on conflict (status) where status = 'borrador' do update set body = excluded.body, created_by = excluded.created_by, updated_at = now(), copied_from = null returning id into v_id;
  return v_id;
end; $$;
create or replace function public.admin_publish_content(p_version bigint default null) -- null: el borrador
returns bigint language plpgsql security definer set search_path = '' as $$
declare v public.site_content; v_id bigint;
begin
  if not public.is_admin() then raise exception 'not_admin' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtext('panel.portada'));
  if p_version is null then select * into v from public.site_content where status = 'borrador' for update;
    if not found then raise exception 'draft_missing' using errcode = 'P0002'; end if;
  else select * into v from public.site_content where id = p_version and status = 'anterior';
    if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  end if;
  update public.site_content set status = 'anterior' where status = 'publicado';
  if p_version is null then update public.site_content set status = 'publicado', published_at = now(), created_by = auth.uid() where id = v.id returning id into v_id;
  else insert into public.site_content (status, body, copied_from, created_by, published_at) values ('publicado', v.body, v.id, auth.uid(), now()) returning id into v_id; end if;
  return v_id;
end; $$;
create or replace function public.admin_discard_content()
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not_admin' using errcode = '42501'; end if;
  delete from public.site_content where status = 'borrador';
end; $$;
revoke all on function public.admin_save_content(jsonb), public.admin_publish_content(bigint), public.admin_discard_content() from public, anon;
grant execute on function public.admin_save_content(jsonb), public.admin_publish_content(bigint), public.admin_discard_content() to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('contenido-tienda', 'contenido-tienda', true, 5242880, array['image/webp', 'image/jpeg', 'image/avif']) on conflict (id) do nothing;
create policy "fotos de portada solo administracion" on storage.objects for all to authenticated
  using (bucket_id = 'contenido-tienda' and (select public.is_admin())) with check (bucket_id = 'contenido-tienda' and (select public.is_admin()));

-- ---------- Datos para Google y orden del catálogo ----------
create table public.product_seo (
  product_id uuid primary key references public.products (id) on delete cascade,
  title text check (title is null or char_length(title) between 5 and 60),
  description text check (description is null or char_length(description) between 20 and 160),
  sort_order integer check (sort_order between 1 and 10000),
  tags text[] not null default '{}' check (cardinality(tags) <= 8),
  updated_at timestamptz not null default now()
);
alter table public.product_seo enable row level security;
revoke all on public.product_seo from public, anon, authenticated;
grant select on public.product_seo to anon, authenticated;
grant insert, update on public.product_seo to authenticated;
-- La persona que visita solo ve los datos de marcos publicados.
create policy "datos de marcos visibles" on public.product_seo for select to anon, authenticated
  using ((select public.is_admin()) or exists (select 1 from public.products p where p.id = product_id and p.status = 'published'));
create policy "solo administracion agrega" on public.product_seo for insert to authenticated with check ((select public.is_admin()));
create policy "solo administracion edita" on public.product_seo for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create trigger product_seo_touch before update on public.product_seo for each row execute function public.touch_updated_at();

-- ---------- Registro de cambios ----------
-- Solo se agrega: no hay permiso para editar ni borrar, tampoco para administración. No registra recetas ni datos de clientes.
create table public.admin_audit (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor_id uuid references auth.users (id) on delete set null,
  table_name text not null,
  row_id text,
  action text not null check (action in ('crea', 'cambia', 'borra')),
  subject text,
  changes jsonb not null default '[]'
);
create index admin_audit_at_idx on public.admin_audit (id desc);
alter table public.admin_audit enable row level security;
revoke all on public.admin_audit from public, anon, authenticated;
grant select on public.admin_audit to authenticated;
create policy "solo administracion lee" on public.admin_audit for select to authenticated using ((select public.is_admin()));
create or replace function private.audit_row()
returns trigger language plpgsql security definer set search_path = '' as $$
declare a jsonb := case when tg_op = 'INSERT' then '{}'::jsonb else to_jsonb(old) end; b jsonb := case when tg_op = 'DELETE' then '{}'::jsonb else to_jsonb(new) end;
  r jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end; v_changes jsonb := '[]'; v_subject text; v_product uuid;
begin
  if auth.uid() is null then return null; end if; -- tareas del servidor: ya quedan en el historial del pedido
  if tg_op = 'UPDATE' then
    select coalesce(jsonb_agg(jsonb_build_object('field', k, 'from', left(a ->> k, 200), 'to', left(b ->> k, 200)) order by k), '[]') into v_changes
      from jsonb_object_keys(b) k where a -> k is distinct from b -> k and k not in ('updated_at', 'created_at', 'body', 'frame', 'verified_at', 'created_by');
    if v_changes = '[]'::jsonb and tg_table_name <> 'site_content' then return null; end if;
  end if;
  v_product := case when tg_table_name = 'products' then null else nullif(r ->> 'product_id', '')::uuid end;
  v_subject := case tg_table_name when 'products' then r ->> 'name' when 'store_settings' then 'Costos y topes'
    when 'site_content' then case r ->> 'status' when 'borrador' then case when tg_op = 'DELETE' then 'Borrador descartado' else 'Borrador guardado' end when 'publicado' then 'Versión ' || (r ->> 'id') || ' publicada' else 'Versión ' || (r ->> 'id') || ' archivada' end
    when 'profiles' then (select split_part(u.email, '@', 1) || '@…' from auth.users u where u.id = (r ->> 'id')::uuid)
    else coalesce((select p.name from public.products p where p.id = v_product), 'Marco') || coalesce(', ' || (r ->> 'color_name'), '') end;
  insert into public.admin_audit (actor_id, table_name, row_id, action, subject, changes)
  values (auth.uid(), tg_table_name, coalesce(r ->> 'id', r ->> 'product_id'), case tg_op when 'INSERT' then 'crea' when 'UPDATE' then 'cambia' else 'borra' end, left(v_subject, 160), v_changes);
  return null;
end; $$;
revoke all on function private.audit_row() from public, anon, authenticated;
do $$ declare t text; begin
  foreach t in array array['products', 'product_variants', 'product_costs', 'product_seo', 'store_settings', 'site_content', 'product_models'] loop
    execute format('create trigger %I after insert or update or delete on public.%I for each row execute function private.audit_row()', t || '_audit', t);
  end loop;
end; $$;
create trigger profiles_audit after update of role on public.profiles for each row execute function private.audit_row();

-- ---------- Visitas anónimas ----------
-- Una fila por visita, tipo, marco y día. Sin IP, correo ni cuenta. La clave de visita es aleatoria, cambia cada día y se borra a los 30 días.
-- Las compras no se registran aquí: se cuentan desde los pedidos pagados, así recargar la página no suma otra venta.
create table public.store_visits (
  day date not null default (now() at time zone 'America/Santiago')::date,
  visit uuid not null,
  kind text not null check (kind in ('visita', 'ficha', 'probador', 'carrito', 'pago')),
  product_id uuid references public.products (id) on delete cascade,
  unique nulls not distinct (day, visit, kind, product_id)
);
create table public.store_visit_days (
  day date not null, kind text not null, product_id uuid references public.products (id) on delete cascade, people integer not null check (people > 0),
  unique nulls not distinct (day, kind, product_id)
);
do $$ declare t text; begin
  foreach t in array array['store_visits', 'store_visit_days'] loop
    execute format('alter table public.%I enable row level security', t); execute format('revoke all on public.%I from public, anon, authenticated', t);
  end loop;
end; $$;
create or replace function public.track_visit(p_visit uuid, p_kind text, p_product uuid default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v_day date := (now() at time zone 'America/Santiago')::date;
begin
  if p_visit is null or p_kind is null or p_kind not in ('visita', 'ficha', 'probador', 'carrito', 'pago') then return; end if;
  if p_product is not null and not exists (select 1 from public.products where id = p_product and status = 'published') then p_product := null; end if;
  -- Freno: una misma visita no llena la tabla, ni un día completo pasa de un tope sano para esta tienda.
  if (select count(*) from public.store_visits where day = v_day and visit = p_visit) >= 80 then return; end if;
  if (select count(*) from public.store_visits where day = v_day) >= 50000 then return; end if;
  insert into public.store_visits (day, visit, kind, product_id) values (v_day, p_visit, p_kind, null) on conflict do nothing;
  if p_product is not null then insert into public.store_visits (day, visit, kind, product_id) values (v_day, p_visit, p_kind, p_product) on conflict do nothing; end if;
end; $$;
-- Pasa a totales lo que tiene más de 30 días y borra el detalle.
create or replace function private.compact_visits()
returns void language sql security definer set search_path = '' as $$
  with gone as (delete from public.store_visits where day < (now() at time zone 'America/Santiago')::date - 30 returning day, kind, product_id)
  insert into public.store_visit_days (day, kind, product_id, people) select day, kind, product_id, count(*) from gone group by 1, 2, 3
  on conflict (day, kind, product_id) do update set people = public.store_visit_days.people + excluded.people;
$$;
create or replace function public.admin_visits(p_from date, p_to date)
returns table (day date, kind text, product_id uuid, people bigint) language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not_admin' using errcode = '42501'; end if;
  perform private.compact_visits();
  return query select v.day, v.kind, v.product_id, count(*) from public.store_visits v where v.day between p_from and p_to group by 1, 2, 3
    union all select d.day, d.kind, d.product_id, d.people::bigint from public.store_visit_days d where d.day between p_from and p_to;
end; $$;
revoke all on function public.track_visit(uuid, text, uuid), private.compact_visits(), public.admin_visits(date, date) from public, anon, authenticated;
grant execute on function public.track_visit(uuid, text, uuid) to anon, authenticated;
grant execute on function public.admin_visits(date, date) to authenticated;

commit;
