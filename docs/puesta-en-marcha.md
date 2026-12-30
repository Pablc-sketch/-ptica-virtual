# Puesta en marcha de la compra

Lista corta para el día que el dueño diga que sí. Ensayada con bases locales y datos inventados: `LENTIA_REPO=/ruta/a/optica bash scripts/ensayar-puesta-en-marcha.sh`. Cada paso espera su aprobación y hasta el 7 nadie puede comprar.

| # | Paso | Qué revisar | Si algo falla |
|---|---|---|---|
| 0 | Respaldar las dos bases con `supabase db dump` (esquema y datos). El plan gratis de Supabase no guarda respaldos | Los archivos abren y tienen las tablas. Traen recetas y datos de clientes: guardarlos fuera del repositorio y borrarlos cuando ya no sirvan | No seguir |
| 1 | Lentia: aplicar `20261230120000_tienda_en_linea.sql` y llenar `tienda_interna.config` con `activo = false` | Ventas, stock y caja iguales | Se deja apagado; no toca nada más |
| 2 | Cargar las claves en Vercel (Production) y publicar la página nueva | Catálogo y fichas abren; la compra dice que está cerrada | Instant Rollback en Vercel |
| 3 | Tienda: aplicar `02`, `03` y `04`, en ese orden y seguidas | Misma cantidad de productos, clientes y recetas; `checkout_open` en `false` | Un error deshace ese archivo completo: corregir y repetir |
| 4 | Crear la cuenta de administración ([guía](ALTA-ADMIN.md)): hoy la base no tiene ninguno | Entra a `/admin` | Repetir la guía |
| 5 | Activar `pg_cron` y `pg_net`, guardar la llave y programar la tarea ([SQL](compras-y-pagos.md#activación)) | `/api/tareas/tienda` responde `ok` con su llave y 401 sin ella | `select cron.unschedule('tienda-pedidos')` |
| 6 | Contar y vincular marcos, cargar precios, entrega y [hasta qué graduación cubre el precio](compras-y-pagos.md#receta-antes-de-pagar), y registrar en Mercado Pago el aviso a `/api/pagos/mercadopago` | El stock que muestra la ficha es el de Lentia | Desvincular el marco |
| 7 | `activo = true` en Lentia; después `prices_confirmed` y `checkout_open` | Una compra real de bajo monto: pedido pagado, venta y orden en Lentia, y su devolución | Cerrar, como sigue |

El orden importa: con la página nueva y la base anterior la compra queda cerrada; al revés, el botón de la página anterior da error.

## Volver atrás
1. **Cerrar la compra:** `update public.store_settings set checkout_open = false;`. Es inmediato. Los pagos que ya iban en camino se registran igual.
2. **Apagar el puente:** `update tienda_interna.config set activo = false;` en Lentia. Las ventas pagadas esperan en la cola y entran una sola vez al encenderlo.
3. **Volver a la página anterior:** Instant Rollback en Vercel. El catálogo funciona con la base nueva, pero esa versión ya no registra pagos. Después de la primera venta, preferir el punto 1.
4. **Restaurar el respaldo:** solo si se dañaron datos. Borra lo vendido después del respaldo.

## Qué cubre el ensayo
Datos anteriores intactos en cada paso, archivos cortados a la mitad, orden equivocado, archivos aplicados dos veces, permisos, compra cerrada, primera venta, cierre con un pago en curso, puente apagado, página anterior con la base nueva y restauración exacta.

No cubre los servicios reales: Supabase usa Postgres 17 (el ensayo, 16), y la tarea programada, Vercel y Mercado Pago solo se prueban en su sitio.
