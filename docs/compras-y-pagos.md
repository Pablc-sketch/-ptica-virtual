# Compras, pagos y Lentia

La tienda y Lentia son dos bases separadas. Lentia manda en inventario, órdenes de trabajo y caja; la tienda guarda el pedido y no lleva otra caja.

## Recorrido
1. El carrito guarda elecciones en el navegador, nunca precios ni datos de la receta.
2. `create_checkout_order()` crea el pedido, calcula el total y aparta el stock en una sola transacción. Si el total que vio la persona cambió, lo rechaza y muestra el nuevo.
3. Si el marco está vinculado a Lentia, se aparta también allá. Sin respuesta de Lentia no se abre el cobro.
4. Mercado Pago recibe solo el total de la base, con vencimiento igual al de la reserva.
5. El aviso firmado de Mercado Pago solo trae un número: el servidor consulta el pago y compara monto, moneda y estado. Volver del navegador hace la misma consulta y no marca nada por sí solo.
6. El pago aprobado deja una venta en `lentia_outbox`. La venta en Lentia usa el mismo identificador del pedido, así que repetirla no la duplica.

| Caso | Qué pasa |
|---|---|
| Aviso repetido o atrasado | No cambia nada |
| Rechazado | El marco queda apartado 30 minutos más para reintentar |
| En revisión | Se aparta hasta que se resuelva, con tope de 5 días |
| Vence sin pago | Se cancela y vuelve el stock; si el pago llega tarde, el pedido revive y avisa si ya no hay marco |
| Monto, moneda o modo distinto | No se marca pagado y queda un aviso en `store_alerts` |
| Segundo cobro | Queda un aviso para devolverlo |
| Devolución | La pide administración; nunca supera lo pagado y la misma solicitud no devuelve dos veces |
| Lentia caída | El pago queda guardado y la cola reintenta; tras 15 intentos avisa |

`store_reconciliation` (solo administración) muestra por pedido lo cobrado, IVA incluido, comisión, neto, devuelto y si cuadra con Lentia.

## Límites conocidos
- El punto de venta de Lentia no mira lo apartado por la tienda. Si se vende en el local durante el pago, la venta en línea se registra igual y queda un aviso `sin_stock`.
- Una devolución parcial deja la caja al día, pero el detalle de la venta se ajusta a mano (aviso `ajustar_en_lentia`).
- El costo de laboratorio de la orden parte en cero hasta que se anote en Lentia.
- Sin cuenta, la receta llega por WhatsApp o creando una cuenta; no hay subida anónima.

## Vincular marcos
`admin_link_lentia(producto, variante, producto_lentia, etiqueta)` une un marco y color de la tienda con uno de Lentia. Cada marco tiene un solo dueño del stock: vinculado, manda Lentia; con saldo en la tienda, manda la tienda; sin ninguno, se vende a pedido. Antes de vincular hace falta un conteo físico y que el marco exista en Lentia.

## Variables del servidor
Se cargan en Vercel, nunca en el repositorio ni por chat. Ninguna empieza con `NEXT_PUBLIC_`.

| Variable | Para qué |
|---|---|
| `PAYMENTS_SECRET` | Ya existe. Igual a `private.app_settings.payments_secret` |
| `MP_ACCESS_TOKEN`, `MP_WEBHOOK_SECRET` | Cobrar y validar avisos. En Preview, solo de una cuenta de prueba |
| `LENTIA_SUPABASE_URL`, `LENTIA_PUBLISHABLE_KEY`, `LENTIA_STORE_SECRET` | Puente con Lentia. En su base se guarda solo el sha256 del secreto |
| `CRON_SECRET` | Llave de `/api/tareas/tienda` |
| `CHECKOUT_DEMO` | `1` activa la compra simulada en local y `0` la apaga en Preview. En producción no tiene efecto |

## Vistas previas
Usan la compra simulada: no escriben en la base, no apartan stock y no llaman a Lentia. Si `MP_ACCESS_TOKEN` es de una cuenta de prueba, el pago pasa por el ambiente de prueba de Mercado Pago; con cualquier duda usan el simulador propio.

## Activación
Cada paso necesita aprobación. Hacer un respaldo de ambas bases antes de empezar.
1. Unir la 03 del panel y publicar el código. Todo sigue cerrado.
2. Aplicar la 03 y la 04 en la base de la tienda, una tras otra. La 04 elimina `place_store_order()`; publicar el código nuevo antes de aplicarla.
3. Aplicar la migración de Lentia y llenar `tienda_interna.config`, con `activo = false`.
4. Cargar las variables y probar `/api/tareas/tienda`.
5. Vincular marcos y cargar precios de cristales y tarifas de entrega.
6. Poner `activo = true` en Lentia y, al final, `prices_confirmed` y `checkout_open`.
7. Registrar en Mercado Pago el aviso de pagos a `/api/pagos/mercadopago`.

La tarea se programa cada 5 minutos desde la base (`pg_cron` y `pg_net`), porque el plan de Vercel solo permite una al día:

```sql
select cron.schedule('tienda-pedidos', '*/5 * * * *', $$
  select net.http_get('https://opticaglobal.cl/api/tareas/tienda',
    headers => jsonb_build_object('Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'tienda_cron')));
$$);
```

## Volver atrás
`update store_settings set checkout_open = false` detiene las compras nuevas al instante; los pagos en curso se siguen registrando. `activo = false` en Lentia detiene el puente y la cola guarda lo pendiente. No hace falta borrar tablas ni pedidos.

## Pruebas
- `bash scripts/probar-compras.sh`: migraciones, permisos, concurrencia y recorrido completo con dos bases locales y Mercado Pago imitado. Usa `LENTIA_REPO` para ubicar el repositorio de Lentia.
- `node scripts/probar-paginas.mjs`: carrito, formulario, simulador y pedido por HTTP.
- `npm test`, `npm run lint`, `npx next typegen && npx tsc --noEmit`, `npx next build`.
