# Compras, pagos y Lentia

La tienda y Lentia son dos bases separadas. Lentia manda en inventario, órdenes de trabajo y caja; la tienda guarda el pedido y no lleva otra caja.

## Recorrido
1. El carrito guarda elecciones en el navegador, nunca precios ni datos de la receta.
2. Cada par con aumento lleva su receta antes de pagar: escrita, en foto o la de la cuenta. Ver [Receta antes de pagar](#receta-antes-de-pagar).
3. `create_checkout_order()` crea el pedido, calcula el total y aparta el stock en una sola transacción. Si el total que vio la persona cambió, lo rechaza y muestra el nuevo.
4. Si nadie sabe si el marco está, el pedido se guarda sin cobrar. Ver [Marco sin stock conocido](#marco-sin-stock-conocido).
5. Si el marco está vinculado a Lentia, se aparta también allá. Sin respuesta de Lentia no se abre el cobro.
6. Mercado Pago recibe solo el total de la base, con vencimiento igual al de la reserva.
7. El aviso firmado de Mercado Pago solo trae un número: el servidor consulta el pago y compara monto, moneda y estado. Volver del navegador hace la misma consulta y no marca nada por sí solo.
8. El pago aprobado deja una venta en `lentia_outbox`. La venta en Lentia usa el mismo identificador del pedido, así que repetirla no la duplica.

| Caso | Qué pasa |
|---|---|
| Aviso repetido o atrasado | No cambia nada |
| Rechazado | El marco queda apartado 30 minutos más para reintentar |
| En revisión | Se aparta hasta que se resuelva, con tope de 5 días |
| Vence sin pago | Se cancela y vuelve el stock; si el pago llega tarde, el pedido revive y avisa si ya no hay marco |
| Monto, moneda o modo distinto | No se marca pagado y queda un aviso en `store_alerts` |
| Segundo cobro | Queda un aviso para devolverlo; el pedido no cuadra hasta que se devuelve |
| Devolución | La pide administración; nunca supera lo pagado y la misma solicitud no devuelve dos veces |
| Lentia caída | El pago queda guardado y la cola reintenta; tras 15 intentos avisa |

`store_reconciliation` (solo administración) muestra por pedido lo cobrado, IVA incluido, comisión, neto, devuelto y si cuadra con Lentia.

## Marco sin stock conocido
Un marco y color sin vínculo con Lentia y sin saldo en la tienda no tiene dueño del stock. Mientras siga así, su compra no se cobra: vale para cualquier pedido que lo incluya, aunque los demás marcos estén.

| `stock_state` | Qué significa | ¿Se puede pagar? |
|---|---|---|
| `ok` | Todos los marcos tienen saldo en Lentia o en la tienda | Sí, con la reserva normal |
| `por_confirmar` | Al menos uno no tiene dato | No. Tampoco marcándolo pagado a mano |
| `confirmado` | Administración o ventas lo buscó y está (`admin_confirm_order_stock()`) | Sí, durante 7 días |

- Mientras se espera no se aparta nada. Al pagar se comprueba otra vez el stock de los marcos que sí lo llevan.
- Confirmar no reserva la unidad: si dos personas piden el mismo marco sin saldo, hay que mirar que haya para las dos. Cargar el saldo o vincularlo lo resuelve solo.
- Si se cargó el saldo o se vinculó durante la espera, al confirmar pasa a descontarse de ahí.
- Con receta por revisar, las dos confirmaciones son independientes y hacen falta ambas.

**Hoy casi ningún marco está vinculado**, así que casi toda compra pasaría por esta confirmación. Se acaba al contar y vincular.

## Receta antes de pagar
Los lentes de sol y los de pantalla sin aumento no la piden. Decide la base (`private.rx_reason()`); la pantalla solo adelanta el aviso con la misma regla (`src/lib/checkout/rx.ts`), y una prueba compara las dos con 600 casos.

Cada par lleva la suya. Dos lentes iguales son dos líneas en la base, y en el segundo par hay que elegir "La misma receta" u "Otra receta": nada viene marcado.

| Receta | Estado del pedido (`rx_state`) | Qué pasa |
|---|---|---|
| Escrita y dentro del tope | `lista` | Se paga al precio publicado |
| Fuera del tope, foto, receta de la cuenta, prisma, para cerca sin adición, o cristal sin tope | `por_revisar` | Sin cobro y sin apartar el marco, hasta confirmar el precio |
| La óptica pide otra | `otra` | Se borra la que no servía y se manda de nuevo desde el pedido |
| La óptica confirma el precio | `confirmada` | Quien compra ve el total nuevo y el anterior, y decide si paga |

**Topes.** Están en `store_settings`: `rx_max_sph_*` y `rx_max_cyl_*` por cristal. Vacío significa que siempre se revisa. Antirreflejo y filtro azul parten en esfera 4,00 y cilindro 2,00: hasta ahí el precio de cristal de Lentia coincide con el de la tienda, y más allá sube. El básico parte vacío porque Lentia no tiene un precio de venta equivalente. **Los tres topes están por confirmar.** Se mira el ojo más exigente, como Lentia; de cerca se suma la adición, y la receta se prueba también con cilindro negativo.

```sql
update public.store_settings set rx_max_sph_basico = 4, rx_max_cyl_basico = 2; -- ejemplo: solo con el dato confirmado
```

**Dónde vive.** En `private.order_rx`, con la foto en la misma fila (hasta 3 MB; el teléfono la achica y le quita la ubicación). Ninguna sesión lee esa tabla. Administración usa `admin_order_rx()` y `admin_order_rx_file()`, que anotan quién miró en `private.order_rx_log`. Ventas ve que un pedido espera revisión, nunca la graduación. El enlace del pedido muestra solo el estado. La graduación no va en el carrito, la dirección, las cookies, los registros, los avisos, Mercado Pago ni la cola de Lentia.

**Cuánto dura.**
- Si quien compra cancela, o el cobro nunca se abrió, se borra en el acto.
- Si el pedido vence o se cancela, se borra a los 7 días (`rx_purge_days`): un pago en revisión puede demorar 5. Si el pago entra después, el pedido se reconoce, avisa y pide la receta otra vez.
- La espera de revisión, o de pago con precio confirmado, dura 7 días (`rx_open_hours`).
- En una compra terminada se conserva para la garantía. **Falta definir por cuánto tiempo.**
- La de la cuenta no se copia: se guarda cuál es y su dueño la borra cuando quiera.

El borrado lo hace la tarea programada: sin ella no se borra nada solo.

**Falta.** La tienda no manda avisos: administración escribe por WhatsApp. La graduación no pasa sola a la orden de trabajo de Lentia, se copia a mano.

## Límites conocidos
- El punto de venta de Lentia no mira lo apartado por la tienda. Si se vende en el local durante el pago, la venta en línea se registra igual, el saldo de Lentia queda en -1 hasta reponer o devolver, y se crea un aviso `sin_stock`.
- Una devolución parcial deja la caja al día, pero el detalle de la venta se ajusta a mano (aviso `ajustar_en_lentia`).
- El costo de laboratorio de la orden parte en cero hasta que se anote en Lentia.
- Las fotos de pedidos sin pagar tienen un tope conjunto de 100 MB para que nadie llene la base; al llegar, la tienda pide escribir la graduación.

## Vincular marcos
`admin_link_lentia(producto, variante, producto_lentia, etiqueta)` une un marco y color de la tienda con uno de Lentia. Cada marco tiene un solo dueño del stock: vinculado, manda Lentia; con saldo en la tienda, manda la tienda; sin ninguno, se confirma a mano antes de cobrar. Antes de vincular hace falta un conteo físico y que el marco exista en Lentia.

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
Usan la compra simulada: no escriben en la base, no apartan stock y no llaman a Lentia. Si `MP_ACCESS_TOKEN` es de una cuenta de prueba, el pago pasa por el ambiente de prueba de Mercado Pago; con cualquier duda usan el simulador propio, que dice el motivo. Guía: [probar-mercado-pago.md](probar-mercado-pago.md).

## Activación
La lista paso a paso, con qué revisar y cómo volver atrás, está en [puesta-en-marcha.md](puesta-en-marcha.md).

La tarea se programa cada 5 minutos desde la base (`pg_cron` y `pg_net`), porque el plan de Vercel solo permite una al día:

```sql
select cron.schedule('tienda-pedidos', '*/5 * * * *', $$
  select net.http_get('https://opticaglobal.cl/api/tareas/tienda',
    headers => jsonb_build_object('Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'tienda_cron')));
$$);
```

## Pruebas
- `bash scripts/probar-compras.sh`: migraciones, permisos, concurrencia y recorrido completo con dos bases locales y Mercado Pago imitado. Usa `LENTIA_REPO` para ubicar el repositorio de Lentia.
- `bash scripts/ensayar-puesta-en-marcha.sh`: aplica las migraciones paso a paso sobre bases con datos anteriores, abre, vende, cierra y vuelve atrás.
- `node scripts/probar-paginas.mjs`: carrito, formulario, simulador y pedido por HTTP.
- `npm test`, `npm run lint`, `npx next typegen && npx tsc --noEmit`, `npx next build`.
