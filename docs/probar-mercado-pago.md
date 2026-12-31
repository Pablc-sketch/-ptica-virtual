# Probar el pago con la credencial de prueba

No cobra dinero, no escribe en la base ni toca el stock.

## Cargar la credencial (lo hace el dueño de la cuenta)
1. En Mercado Pago Developers, Tus integraciones, abrir la aplicación de Checkout Pro y copiar el Access Token de **Credenciales de prueba**. Empieza con `APP_USR`, igual que el real: lo que cambia es la sección.
2. En la misma aplicación, Cuentas de prueba, crear un **Comprador** de Chile.
3. En Vercel, proyecto `optica-global-virtual`, Environment Variables: `MP_ACCESS_TOKEN` marcado como sensible y **solo en Preview**. Volver a desplegar la vista previa. Nunca por chat ni en el repositorio.

Si el pago sigue abriendo el simulador, esa página dice por qué. Una credencial real no se usa en las pruebas.

## Qué probar
En una ventana de incógnito, con la sesión del Comprador de prueba y las [tarjetas de prueba](https://www.mercadopago.cl/developers/es/docs/checkout-pro-preferences/integration-test/test-purchases) de Mercado Pago. El nombre del titular decide el resultado.

| # | Titular | Debe pasar |
|---|---|---|
| 1 | `APRO` | Vuelve al pedido y dice "Pago recibido", con el mismo total del carrito |
| 2 | `OTHE` | "El pago no se completó" y ofrece pagar de nuevo |
| 3 | `APRO`, en el mismo pedido del 2 | Queda pagado una sola vez |
| 4 | `CONT` | "Tu pago está en revisión" y no deja pagar otra vez |
| 5 | `FUND` | Igual que el 2 |
| 6 | Cerrar Mercado Pago sin pagar | El pedido sigue ahí, sin pago |

Repetir el 1 desde un celular.

Antes de pagar, el pedido de prueba pide confirmar que el marco está, porque ninguno tiene stock cargado: usa el botón **Confirmar que el marco está** de la misma página.

Los de sol no piden receta. Con receta, escribe una inventada: esfera −1,00 en los dos ojos entra en el precio y deja pagar; −6,00 queda por revisar, y la misma página trae los botones para confirmar el precio o pedir otra.

## Qué no se puede probar así
La vista previa está protegida, por lo que Mercado Pago no puede enviarle avisos: el pedido se actualiza al volver. El aviso firmado, la reserva de stock y la venta en Lentia están probados en local (`scripts/probar-compras.sh`) y se confirman con la primera compra real.
