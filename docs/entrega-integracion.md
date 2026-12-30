# Entrega: tienda, compra y panel juntos

Rama `integracion`. Une el rediseño de la tienda, el probador, `compras-lentia` y `panel-administracion`. **No está en producción** y no cambió la base real.

## Cómo está armado

| Parte | Dónde | Nota |
|---|---|---|
| Tienda | `src/app`, `src/components/estudio` | Next.js 16.5.3. El catálogo se lee sin sesión y se guarda por un minuto |
| Diseño | `src/app/estudio.css`, `src/app/tienda.css` | Colores y tipografía en variables; fondos en `src/lib/studio.ts` |
| Portada | `src/lib/site-content` | Usa lo que se publica en el panel; si no hay nada, el respaldo del código |
| Precios | `src/lib/store-price.ts` | Un solo lugar. Hoy son provisorios |
| Compra | `src/lib/checkout`, `src/app/comprar` | El servidor recalcula el total; sin claves queda cerrada en producción |
| Panel | `src/app/admin`, `src/lib/admin` | En las pruebas usa datos inventados |
| Probador | `src/lib/tryon` | Todo pasa en el equipo de la persona |
| Datos del vendedor | `src/data/business.ts` | Lo que falta aparece como "Por completar" fuera de producción |

## Probador

- Pide la cámara solo cuando se toca el botón. No sube ni guarda la imagen, y al cerrar apaga la cámara.
- Ubica la cara con MediaPipe en un hilo aparte (`face.worker.ts`), con tarjeta gráfica o, si falla, con el procesador.
- Calcula la escala con el tamaño del iris (`pose.ts`). Sirve para ver proporción y estilo. No mide distancia pupilar.
- Dibuja el frente fotografiado del marco (`public/tryon/marcos`, hecho con `scripts/prepare-tryon-frames.py`) con curva, sombra, varillas y una cabeza invisible que tapa lo que va detrás.
- Sin gráficos 3D sigue con un frente plano. Sin cámara, funciona con una foto. Si no encuentra la cara, el marco se mueve con el dedo.
- Los modelos 3D sin aprobar en el panel no entran al probador. En la ficha se ven solo en las versiones de prueba, rotulados.

## Qué se probó

| Prueba | Resultado |
|---|---|
| `npx vitest run` | 293 pasan, 12 se saltan (necesitan una base local) |
| `node scripts/probar-paginas.mjs` | 32 de 32: precios, compra simulada, pagos aprobados, rechazados y en revisión, y producción cerrada sin claves |
| `bash scripts/probar-compras.sh` | 134 de base pasan. La parte de Lentia se probó en su rama |
| `bash scripts/probar-migracion-panel.sh` | Pasa completa |
| `npx tsc --noEmit`, `npx eslint .`, `npm audit` | Sin errores ni vulnerabilidades conocidas |
| Probador en un PC con tarjeta gráfica | Tres rostros de ejemplo, caras giradas y un video simulado: 28 cuadros por segundo. Se probó también perder los gráficos 3D y apagar la cámara |

**Sin probar:** una cámara real con una persona, iPhone y Android físicos, un pago con credenciales de prueba de Mercado Pago y las migraciones en la base real.

## Qué falta para publicar

1. Precio con receta definitivo (hoy $38.000, provisorio).
2. Razón social, RUT, domicilio y correo del vendedor.
3. Tarifas de despacho.
4. Autorización sanitaria o convenio para vender con receta.
5. Credencial de prueba de Mercado Pago en Vercel, solo en Preview: [guía](activar-mercado-pago.md).
6. Medidas de los marcos que no las tienen, y comparar el Riviera en 3D con el real.
7. Revisión de un abogado de los textos de cambios, condiciones y privacidad.

## Cómo pasar a producción

1. Respaldo de la base.
2. Aplicar en orden `supabase/pendientes/02`, `03` y `04`. Detalle en su [README](../supabase/pendientes/README.md).
3. Cargar las claves en Vercel (Production). Nunca en el código.
4. Unir el pull request. Vercel publica solo.
5. Una compra real de bajo monto y su devolución.

## Cómo volver atrás

- **La página:** en Vercel, Deployments, elegir la versión anterior y "Instant Rollback". No toca la base.
- **Solo la compra:** quitar `MP_ACCESS_TOKEN` en Vercel y volver a publicar. La tienda queda abierta y el pago se cierra.
- **Solo la portada:** en el panel, Portada, Versiones anteriores.
- **La base:** las migraciones agregan tablas y no borran las que ya estaban. Si algo falla, se vuelve a la página anterior y se restaura el respaldo solo si hace falta.

## Costos

Todo lo usado es de código abierto o ya estaba contratado (Vercel y Supabase). Mercado Pago cobra comisión por venta. Meshy y otros generadores pagados no están conectados. Antes de publicar conviene revisar el plan de Vercel: el gratuito es para uso no comercial.

## Uso diario

[Manual del panel](manual-panel.md).
