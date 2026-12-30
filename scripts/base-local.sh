#!/usr/bin/env bash
# Postgres local desechable con las migraciones de la tienda (base "tienda") y, si está el repo de Lentia, las suyas ("lentia_test").
# No se conecta a Supabase. Uso: source scripts/base-local.sh ; deja PGHOST y PGPORT listos y se apaga al salir.
set -euo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
bin="${PG_BIN:-/usr/lib/postgresql/16/bin}"
as=(); if [ "$(id -u)" = 0 ]; then as=(setpriv --reuid=postgres --regid=postgres --clear-groups); fi
work="$(mktemp -d /tmp/compras-pg.XXXXXX)"; [ "$(id -u)" = 0 ] && chown postgres "$work"; chmod 755 "$work"
export PGHOST="$work" PGPORT="${PGPORT:-55433}" PGUSER=postgres
"${as[@]}" "$bin/initdb" -D "$work/data" -U postgres -A trust -E UTF8 --locale=C.UTF-8 >/dev/null
"${as[@]}" "$bin/pg_ctl" -D "$work/data" -o "-k $work -p $PGPORT -c listen_addresses='' -c fsync=off" -l "$work/log" -w start >/dev/null
apagar() { "${as[@]}" "$bin/pg_ctl" -D "$work/data" -m immediate stop >/dev/null 2>&1 || true; }
trap apagar EXIT
sql() { "$bin/psql" -v ON_ERROR_STOP=1 -q "$@"; }
[ -n "${SOLO_SERVIDOR:-}" ] && return 0 # el ensayo de puesta en marcha arma sus propias bases
sql -d postgres -c 'create database tienda'
sql -d tienda -f "$here/tests/lib/supabase-local.sql"
for f in "$here"/supabase/migrations/*.sql; do sql -d tienda -f "$f" >/dev/null 2>"$work/err" || { echo "Falló $f"; cat "$work/err"; exit 1; }; done
panel="$here/supabase/pendientes/03_panel_administracion.sql"
if [ ! -f "$panel" ]; then # la 03 vive en la rama del panel hasta la integración
  git -C "$here" show origin/panel-administracion:supabase/pendientes/03_panel_administracion.sql > "$work/03.sql"; panel="$work/03.sql"; fi
sql -d tienda -f "$panel" >/dev/null
sql -d tienda -f "$here/supabase/pendientes/04_compras_y_pagos.sql" >/dev/null
lentia="${LENTIA_REPO:-$here/../pablc-sketch/optica}"
if [ -f "$lentia/tests/db/rehacer.sh" ]; then
  # Los roles son del servidor completo y la tienda ya los creó; Lentia trae los mismos.
  bash "$lentia/tests/db/rehacer.sh" "$PGPORT" "$work" 2>&1 | tail -1; export HAY_LENTIA=1
fi
