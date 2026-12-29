# Panel de administración

Rutas en `/admin`: Hoy, Pedidos, Stock, Análisis, Marcos, Motor 3D, Precios y costos, Clientes, Cotizaciones y Recetas.

## Cómo se conecta
- Toda lectura y escritura pasa por `getAdmin()` (`src/lib/admin/index.ts`). En modo real exige administración (`requireAdmin`) antes de devolver datos.
- **Versión de prueba:** en una vista previa de Vercel el panel usa datos inventados y no crea ningún cliente de Supabase ni de Meshy. En producción ese modo no se puede encender (`src/lib/admin/demo-mode.ts`). En local: `ADMIN_DEMO=1`.
- Lo que se toca en la versión de prueba queda en una cookie de quien la usa, por un día.

## Base de datos (pendiente de aplicar)
`supabase/pendientes/03_panel_administracion.sql`. Se aplica junto con el despliegue: el panel anterior cambiaba el estado directo y esta migración lo impide.
- Pedidos: historial, transporte, seguimiento, costos copiados al pagar y nota interna en tabla aparte (quien compra puede leer su fila de `store_orders`).
- Stock por color: el saldo solo cambia con un movimiento. Una venta pagada descuenta, una cancelación devuelve. Si no alcanza, el pago entra igual y el pedido queda marcado.
- Motor 3D: trabajos, tope mensual de créditos y envío único. Fotos y modelos sin aprobar van al bucket privado `modelos-trabajo`.
- Todo lo nuevo es solo administración por seguridad de filas.

Prueba local, sin Supabase: `bash scripts/probar-migracion-panel.sh` (usuario distinto de root, Postgres 16 o superior).

## Motor 3D
1. 3 o 4 fotos del mismo marco. Se revisan nitidez, luz, fondo y tamaño en el equipo de quien sube; se reducen a 2.048 px y pierden los datos de ubicación.
2. Se muestra el costo en créditos y hay que aceptarlo.
3. El servidor llama a Meshy con `MESHY_API_KEY` (variable de entorno del servidor, marcada como sensible, solo en producción). Si la respuesta se pierde, el trabajo queda "Revisar en Meshy" y no se repite solo.
4. Al terminar se descarga el GLB, se valida y espera revisión. Solo al aprobarlo se copia a `product-models` y se puede ver en la ficha.

También se puede subir un GLB hecho fuera. Los hechos con la cuenta gratis de Meshy tienen licencia CC BY 4.0: la ficha pública debe nombrar a Meshy (`product_models.license = 'cc-by-meshy'`).

**Pendiente en la parte pública:** la ficha debe decir que el modelo es referencial y mostrar el crédito a Meshy cuando corresponda.

## Margen
Cobrado menos marco, cristales, empaque, envío y comisión. No descuenta IVA ni otros impuestos. Si falta un costo, el margen queda sin calcular.

## Stock y Lentia
Revisado el 29-12-2026: ningún código de proveedor de la tienda existe en el inventario de Lentia, así que hoy son dos stocks de productos distintos. Si un mismo marco llega a venderse en operativos y en la tienda, Lentia debería ser la única fuente y esta pantalla leer de ahí.
