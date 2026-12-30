# Migraciones PENDIENTES (no aplicadas)

Estos archivos son propuestas para revisión. **No están aplicados** en `zezqhjikapaelbjavjms` y ningún código desplegado
depende de ellos. Al aplicarlos (por el conector de Codex), Supabase asigna la versión: entonces se mueven a
`supabase/migrations/` con el nombre real del historial y se borra la copia de aquí.

| Archivo | Qué hace | Prueba con rollback |
|---|---|---|
| `02_endurecer_grants.sql` | Quita privilegios de tabla que RLS no necesita (TRUNCATE/TRIGGER/REFERENCES y escrituras sin policy) | `tests/grants-hardening.sql` |
| `03_panel_administracion.sql` | Permiso de ventas, historial, despacho y costos de pedidos, stock por color, motor 3D, portada editable, datos para Google, registro de cambios y visitas anónimas. Crea dos carpetas de archivos con sus reglas. Se aplica junto con el panel nuevo y antes que la 04 | `tests/panel-administracion.sql` (Postgres local) |
| `04_compras_y_pagos.sql` | Carrito con varias líneas, reserva de stock, pagos, devoluciones, avisos, tarifas y cola hacia Lentia. Reemplaza las funciones de compra anteriores. Parte cerrada | `scripts/probar-compras.sh` (Postgres local) |

Orden, revisión y vuelta atrás: [puesta-en-marcha.md](../../docs/puesta-en-marcha.md), ensayada con `scripts/ensayar-puesta-en-marcha.sh`.

Ninguno borra archivos. La 03 agrega reglas en `storage.objects` solo para sus carpetas nuevas: `modelos-trabajo` (privada) y `contenido-tienda` (fotos de la portada, públicas).

La revisión documental ya fue autorizada y aplicada el 21/10/2026 como `supabase/migrations/20261021192923_revision_documental_recetas.sql`. Incluye protección contra versión nula y transiciones inválidas. La prevalidación con reversión pasó; la lectura posterior confirmó versión, RLS y permisos. Las pruebas ampliadas posteriores devolvieron un error del conector (requestState), por lo que no se presentan como ejecutadas con éxito.
