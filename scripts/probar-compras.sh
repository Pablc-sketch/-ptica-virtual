#!/usr/bin/env bash
# Pruebas de compra, pagos, devoluciones, permisos y Lentia en bases locales con datos inventados. Uso: bash scripts/probar-compras.sh
source "$(dirname "$0")/base-local.sh"
sql -d tienda -t -A -f "$here/tests/compras-y-pagos.sql" 2>&1 | sed -n 's/.*NOTICE:  //p;/ERROR/p' > "$work/salida"; grep -E "FALLO|ERROR" "$work/salida" && { tail -3 "$work/salida"; exit 1; }
echo "Tienda: $(grep -c ^PASS "$work/salida") comprobaciones de base pasan"; grep -q COMPRAS_OK "$work/salida"
if [ -n "${HAY_LENTIA:-}" ]; then
  sql -d lentia_test -t -A -f "$lentia/tests/db/pruebas-tienda.sql" 2>&1 | sed -n 's/.*NOTICE:  //p;/ERROR/p' > "$work/lentia"; grep -E "FALLO|ERROR" "$work/lentia" && { tail -3 "$work/lentia"; exit 1; }
  echo "Lentia: $(grep -c '^OK' "$work/lentia") comprobaciones de base pasan"; grep -q TIENDA_COMPLETA "$work/lentia"
fi
