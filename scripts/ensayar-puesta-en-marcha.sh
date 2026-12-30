#!/usr/bin/env bash
# Ensaya la puesta en marcha y la vuelta atrás con bases locales desechables y datos inventados. No se conecta a Supabase, Vercel ni Mercado Pago.
# Uso: LENTIA_REPO=/ruta/a/optica bash scripts/ensayar-puesta-en-marcha.sh   (la lista para la vez real está en docs/puesta-en-marcha.md)
export PGPORT="${PGPORT:-55434}" SOLO_SERVIDOR=1
source "$(dirname "$0")/base-local.sh"
lentia="${LENTIA_REPO:-$here/../pablc-sketch/optica}"; e="$here/tests/ensayo"; pend="$here/supabase/pendientes"; mig=20261230120000_tienda_en_linea.sql
[ -f "$lentia/supabase/migrations/$mig" ] || { echo "Falta el repositorio de Lentia con $mig (LENTIA_REPO)"; exit 1; }
paso() { echo; echo "$1"; }
ok() { echo "  OK  $1"; n=$((${n:-0} + 1)); }
mal() { echo "  FALLO  $1"; [ -n "${2:-}" ] && echo "$2" | tail -20; exit 1; }
igual() { [ "$1" = "$2" ] && ok "$3" || mal "$3" "$(diff <(echo "$2") <(echo "$1"))"; }
uno() { sql -d "$1" -t -A -c "$2"; }
falla() { local s; if s="$(sql -d "$1" "${@:4}" 2>&1)"; then mal "$3 (no falló)"; fi; grep -q "$2" <<<"$s" && ok "$3" || mal "$3" "$s"; }
huella() { sql -d "$1" -t -A -v cols="$2" -f "$e/huella.sql"; }
permisos() { sql -d "$1" -t -A -v cols="$2" -f "$e/permisos.sql"; }
esquema() { "$bin/pg_dump" -s -d "$1" | grep -vE '^\\(un)?restrict' | md5sum; }
pagina_anterior() { sql -d tienda -t -A -f "$e/pagina-anterior.sql" 2>&1; }
# Lo que hace el servidor nuevo, contra la base en su estado actual.
servidor() { (cd "$here" && ENSAYO="$1" STORE_DB=tienda LENTIA_DB=lentia_test npx vitest run tests/integracion/arranque.test.ts > "$work/$1" 2>&1) && ok "$2" || mal "$2" "$(cat "$work/$1")"; }

paso "0. Bases como están hoy y respaldo"
sql -d postgres -c 'create database tienda'; sql -d tienda -f "$here/tests/lib/supabase-local.sql"
for f in "$here"/supabase/migrations/*.sql; do sql -d tienda -f "$f" >/dev/null 2>&1; done
sql -d tienda -f "$e/tienda-hoy.sql" >/dev/null
mkdir -p "$work/lentia/supabase/migrations"; cp -r "$lentia/tests" "$work/lentia/"; cp "$lentia"/supabase/migrations/*.sql "$work/lentia/supabase/migrations/"; rm "$work/lentia/supabase/migrations/$mig"
bash "$work/lentia/tests/db/rehacer.sh" "$PGPORT" "$work" > "$work/rehacer" 2>&1 || mal "base de Lentia" "$(cat "$work/rehacer")"
sql -d lentia_test -f "$e/lentia-hoy.sql"
cols="$(sql -d tienda -t -A -f "$e/columnas.sql")"; colsl="$(sql -d lentia_test -t -A -f "$e/columnas.sql")"
antes="$(huella tienda "$cols")"; antesl="$(huella lentia_test "$colsl")"
"$bin/pg_dump" -Fc -d tienda -f "$work/tienda.dump"; "$bin/pg_dump" -Fc -d lentia_test -f "$work/lentia.dump"
carpetas="$(uno tienda "select string_agg(b::text, ' ' order by b::text) from storage.buckets b")"
ok "respaldo de las dos bases ($(wc -l <<<"$antes") y $(wc -l <<<"$antesl") tablas)"

paso "1. Lentia: agregar el puente, apagado"
sql -1 -d lentia_test -f "$lentia/supabase/migrations/$mig" >/dev/null
igual "$(huella lentia_test "$colsl")" "$antesl" "ventas, stock y caja iguales"
falla lentia_test no_autorizado "sin configurar no deja entrar" -c "set role anon; select * from public.tienda_stock('x', '{}')"
uno lentia_test "insert into tienda_interna.config (tenant_id, secreto_sha256, sucursal_id, responsable_id) values ('0a000000-0000-4000-8000-000000000001', encode(sha256('llave-it'), 'hex'), '0a000000-0000-4000-8000-0000000000b1', '0a000000-0000-4000-8000-00000000000a')"
falla lentia_test tienda_inactiva "configurado pero apagado" -c "set role anon; select * from public.tienda_stock('llave-it', '{}')"

paso "2. Publicar la página nueva, todavía con la base anterior"
servidor antes "el catálogo responde, la compra está cerrada y un aviso de pago queda para reintentar"
igual "$(huella tienda "$cols")" "$antes" "no escribió nada"

paso "3. Tienda: 02, 03 y 04 en orden"
falla tienda "" "la 04 antes que la 03 no se aplica" -f "$pend/04_compras_y_pagos.sql"
igual "$(huella tienda "$cols")" "$antes" "y no deja nada a medias"
sql -d tienda -f "$pend/02_endurecer_grants.sql"; p02="$(permisos tienda "$cols")"
grep -q 'ESTADO paid' <<<"$(pagina_anterior)" && ok "02: la página anterior sigue funcionando" || mal "02: la página anterior sigue funcionando" "$(pagina_anterior)"
for m in 03_panel_administracion 04_compras_y_pagos; do
  s="$(esquema tienda)"; sed 's/^commit;$/select 1\/0; commit;/' "$pend/$m.sql" > "$work/cortada.sql"
  falla tienda "division by zero" "${m:0:2}: un corte al final la deshace" -f "$work/cortada.sql"; igual "$(esquema tienda)" "$s" "${m:0:2}: la base queda como antes del intento"
  [ "$m" = 04_compras_y_pagos ] && { grep -q 'ESTADO paid' <<<"$(pagina_anterior)" && ok "con la 03 la página anterior sigue funcionando" || mal "con la 03 la página anterior sigue funcionando" "$(pagina_anterior)"; }
  sql -d tienda -f "$pend/$m.sql" >/dev/null; igual "$(huella tienda "$cols")" "$antes" "${m:0:2}: productos, clientes, recetas y compras iguales"
  s="$(esquema tienda)"; falla tienda ERROR "${m:0:2}: aplicarla dos veces no pasa" -f "$pend/$m.sql"; igual "$(esquema tienda)" "$s" "${m:0:2}: y no cambia nada"
done
igual "$(permisos tienda "$cols")" "$p02" "los permisos de las tablas que ya estaban no se abren"
igual "$(uno tienda "select count(*) from information_schema.columns c join json_to_recordset(\$j\$$cols\$j\$) r(s text, t text, c json) on c.table_schema = r.s and c.table_name = r.t where c.is_nullable = 'NO' and c.column_default is null and c.is_identity = 'NO' and c.is_generated = 'NEVER' and quote_ident(c.column_name) not in (select json_array_elements_text(r.c))")" 0 "lo que escribe la página anterior sigue entrando"
igual "$(uno tienda "select string_agg(b::text, ' ' order by b::text) from storage.buckets b where id not in ('modelos-trabajo', 'contenido-tienda')")" "$carpetas" "las carpetas de fotos, modelos y recetas iguales; solo se agregan dos"
igual "$(uno tienda "select checkout_open or prices_confirmed from public.store_settings")" f "la compra parte cerrada"

paso "4. Claves, tarea programada y equivalencias, con la compra cerrada"
servidor cerrada "con todas las claves puestas nadie puede comprar; la tarea responde y las compras anteriores se ven"
falla tienda checkout_needs_prices "no abre sin confirmar precios" -c "update public.store_settings set checkout_open = true"
sql -d tienda >/dev/null <<'SQL'
insert into public.shipping_rates (id, method, label, price_clp, active) values ('40000000-0000-4000-8000-000000000001', 'despacho', 'Despacho', 4000, true);
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-00000000000a', false); set role authenticated;
select public.admin_link_lentia('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-0000000000c1', 'Marco A');
SQL
ok "marco vinculado y tarifa cargada"

paso "5. Abrir, vender, cerrar y apagar el puente"
uno lentia_test "update tienda_interna.config set activo = true"; uno tienda "update public.store_settings set prices_confirmed = true, checkout_open = true"
servidor abierta "una venta llega a Lentia; al cerrar se registra el pago en curso; con el puente apagado la venta espera y entra una sola vez"
igual "$(uno lentia_test "select count(*) from public.ventas where id = '0c000000-0000-4000-8000-000000000001' and total = 28000")" 1 "la venta del local sigue igual"

paso "6. Volver a la página anterior con la base nueva"
s="$(uno tienda "select count(*) from public.store_orders")"; r="$(pagina_anterior || true)"
grep -q "place_store_order" <<<"$r" && ok "el catálogo sigue; su compra antigua no funciona y no cobra" || mal "compra antigua" "$r"
igual "$(uno tienda "select count(*) from public.store_orders")" "$s" "no crea pedidos"

paso "7. Restaurar los respaldos en bases aparte"
for b in tienda lentia; do sql -d postgres -c "create database vuelta_$b"; "$bin/pg_restore" -d "vuelta_$b" --exit-on-error "$work/$b.dump"; done
igual "$(huella vuelta_tienda "$cols")" "$antes" "tienda: vuelve exacta"; igual "$(huella vuelta_lentia "$colsl")" "$antesl" "Lentia: vuelve exacta"
[ "$(uno vuelta_lentia "select count(*) from public.ventas")" -lt "$(uno lentia_test "select count(*) from public.ventas")" ] && ok "ojo: el respaldo no trae las ventas hechas después"
echo; echo "Ensayo completo: $n comprobaciones pasan"
