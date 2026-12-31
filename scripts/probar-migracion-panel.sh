#!/usr/bin/env bash
# Levanta un Postgres local desechable, aplica todas las migraciones y la pendiente del panel, y corre las pruebas.
# No se conecta a Supabase. Uso: bash scripts/probar-migracion-panel.sh
set -euo pipefail
here="$(cd "$(dirname "$0")/.." && pwd)"
bin="${PG_BIN:-/usr/lib/postgresql/16/bin}"
as=(); if [ "$(id -u)" = 0 ]; then as=(setpriv --reuid=postgres --regid=postgres --clear-groups); fi # Postgres no corre como root
work="$(mktemp -d /tmp/panel-pg.XXXXXX)"; [ "$(id -u)" = 0 ] && chown postgres "$work"; chmod 755 "$work"
"${as[@]}" "$bin/initdb" -D "$work/data" -U postgres -A trust >/dev/null
"${as[@]}" "$bin/pg_ctl" -D "$work/data" -o "-k $work -p 55432 -c listen_addresses=''" -l "$work/log" -w start >/dev/null
trap '"${as[@]}" "$bin/pg_ctl" -D "$work/data" -m immediate stop >/dev/null' EXIT
run() { "$bin/psql" -h "$work" -p 55432 -U postgres -v ON_ERROR_STOP=1 -q "$@"; }
run -f "$here/tests/lib/supabase-local.sql"
for f in "$here"/supabase/migrations/*.sql; do run -f "$f" >/dev/null 2>"$work/err" || { echo "Falló $f"; cat "$work/err"; exit 1; }; done
run -f "$here/supabase/pendientes/03_panel_administracion.sql"
run -t -A -f "$here/tests/panel-administracion.sql" 2>&1 | sed -n 's/.*NOTICE:  //p;/ERROR/p'
