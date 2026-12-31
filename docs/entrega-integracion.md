# Entrega: tienda, compra y panel juntos

Rama `integracion`. Une el rediseño de la tienda, el probador, `compras-lentia` y `panel-administracion`. **No está en producción** y no cambió la base real.

## Cómo está armado

| Parte | Dónde | Nota |
|---|---|---|
| Tienda | `src/app`, `src/components/estudio` | Next.js 16.5.3. El catálogo se lee sin sesión y se guarda por un minuto |
| Diseño | `src/app/estudio.css`, `src/app/tienda.css` | Colores y tipografía en variables; fondos en `src/lib/studio.ts` |
| Portada | `src/lib/site-content` | Usa lo que se publica en el panel; si no hay nada, el respaldo del código. Los fondos de `public/escenas` son generados y van rotulados; el marco es la foto real |
| Precios | `src/lib/store-price.ts` | Un solo lugar. Hoy son provisorios |
| Compra | `src/lib/checkout`, `src/app/comprar` | El servidor recalcula el total; sin claves queda cerrada en producción |
| Panel | `src/app/admin`, `src/lib/admin` | En las pruebas usa datos inventados |
| Probador | `src/lib/tryon` | Todo pasa en el equipo de la persona |
| Datos del vendedor | `src/data/business.ts` | Lo que falta aparece como "Por completar" fuera de producción |

## Probador

- Pide la cámara solo cuando se toca el botón. No sube ni guarda la imagen, y al cerrar apaga la cámara.
- Ubica la cara con MediaPipe en un hilo aparte (`face.worker.ts`), con tarjeta gráfica o con el procesador. En el segundo caso no necesita gráficos 3D (`soft-gl.ts`).
- Los rostros de ejemplo traen sus puntos guardados. Si se cambia una foto: `node scripts/rostros-ejemplo.mjs`.
- Calcula la escala con el tamaño del iris (`pose.ts`). Sirve para ver proporción y estilo. No mide distancia pupilar.
- Dibuja el frente fotografiado del marco (`public/tryon/marcos`, hecho con `scripts/prepare-tryon-frames.py`) con curva, sombra, varillas y una cabeza invisible que tapa lo que va detrás.
- Sin gráficos 3D sigue con un frente plano. Sin cámara, funciona con una foto. Si no encuentra la cara, el marco se mueve con el dedo.
- Los modelos 3D sin aprobar en el panel no entran al probador. En la ficha se ven solo en las versiones de prueba, rotulados.

## Qué se probó

| Prueba | Resultado |
|---|---|
| `npx vitest run` | 295 pasan, 12 se saltan (necesitan una base local) |
| `node scripts/probar-paginas.mjs` | 32 de 32: precios, compra simulada, pagos aprobados, rechazados y en revisión, y producción cerrada sin claves |
| `bash scripts/probar-compras.sh` | 134 de base pasan. La parte de Lentia se probó en su rama |
| `bash scripts/probar-migracion-panel.sh` | Pasa completa |
| `npx tsc --noEmit`, `npx eslint .`, `npm audit` | Sin errores ni vulnerabilidades conocidas |
| 41 pantallas a 320, 360, 375 y 390 px, con carrito, filtros, menú, búsqueda vacía, pago sin datos y páginas que no existen | Nada se sale de la pantalla; contraste, títulos y tamaño de botones medidos |
| Probador en un equipo sin gráficos 3D | Ubica la cara en una foto nueva y en los tres ejemplos |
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

## Cómo pasar a producción y volver atrás

Paso a paso ensayado con bases locales: [puesta en marcha](puesta-en-marcha.md). Tres cosas importan más que el resto:

- **El orden:** primero se publica la página nueva y después se aplican las migraciones `02`, `03` y `04`. Al revés, el botón de compra de la página anterior daría error.
- **Los respaldos:** el plan gratis de Supabase no los guarda solo. Se hacen a mano antes de empezar.
- **El acceso al panel:** la base real no tiene ningún administrador. Hay que crearlo ([guía](ALTA-ADMIN.md)).

Para cambiar solo la portada: en el panel, Portada, Versiones anteriores.

## Costos

Todo lo usado es de código abierto o ya estaba contratado (Vercel y Supabase). Mercado Pago cobra comisión por venta. Meshy y otros generadores pagados no están conectados. Antes de publicar conviene revisar el plan de Vercel: el gratuito es para uso no comercial.

## Uso diario

[Manual del panel](manual-panel.md).
