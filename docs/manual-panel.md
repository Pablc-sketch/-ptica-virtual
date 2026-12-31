# Manual del panel de Óptica Global

Guía corta para el día a día. Se entra en `/admin` con una cuenta que tenga permiso.

## Gestionar un pedido
1. Abre **Hoy**. Arriba está lo pendiente, con el pago más antiguo primero.
2. Entra al pedido. Si lleva receta, ábrela ahí mismo y revísala antes de fabricar. Los que dicen **Receta por revisar** no se han cobrado: confirma el precio o pide otra receta, y avísale por WhatsApp.
3. Los que dicen **Marco por confirmar** tampoco se han cobrado: no tienen stock cargado. Busca el marco y aprieta **Sí, está**, o cancela el pedido. Avisa por WhatsApp en los dos casos. Lo puede hacer Ventas; cancelar, solo un administrador.
4. En **Qué sigue** marca **pedido a importadora** o **Despachar**. Al despachar, elige el transporte y escribe el seguimiento.
5. Cuando llegue, **Confirmar entrega**.

Si te equivocas, abre **Otros cambios** y vuelve un paso atrás con un motivo. Todo queda en el historial.

## Devolver dinero
En el pedido, abre **Devolver dinero**, escribe el monto y el motivo, y confirma. No deja devolver más de lo pagado. Si devuelves todo antes de despachar, el pedido se cancela y las unidades vuelven al stock.
Cancelar un pedido no devuelve el dinero: son dos pasos distintos.

## Cuadrar los pagos y cerrar avisos
En **Cuadre y avisos** se compara cada pedido pagado con Mercado Pago y con Lentia. Solo lo ve un administrador.
1. Parte por **Avisos por revisar**: vienen ordenados por urgencia y cada uno dice qué hacer.
2. Resuélvelo donde corresponde (el pedido, Mercado Pago o Lentia) y aprieta **Ya lo resolví**. Cerrar un aviso no mueve dinero.
3. Si Lentia rechazó una venta, corrige el motivo allá y aprieta **Enviar otra vez**.
4. En **Pedido por pedido**, filtra por **No cuadran**. Cada uno dice cuánto falta o sobra.

**Espera a Lentia** es normal en un pedido recién pagado. Si sigue así al día siguiente, revísalo.

## Publicar un marco
1. **Marcos**, crear marco: nombre, código, medidas y colores.
2. Sube las fotos y márcalas como revisadas.
3. En **Precios y costos** escribe el precio y lo que te cuesta.
4. Vuelve al marco y aprieta **Publicar**.
5. En **Orden y Google** elige su lugar en el catálogo y sus etiquetas.

## Cambiar la portada
1. Abre **Portada** y cambia marcos, textos, fotos, colecciones u orden.
2. Mira la vista previa en celular y computador.
3. **Guardar borrador** no cambia la tienda. **Publicar** muestra la lista de cambios antes de aplicarlos.
4. Para deshacer, baja a **Versiones anteriores** y vuelve a la que quieras.

## Agregar un modelo 3D
1. Sigue `docs/digitalizar-marcos.md` para tomar fotos, medir y crear el modelo en Blender.
2. En **Motor 3D**, crear modelo: elige el marco y su color, sube el `.glb` y la ficha `.json`.
3. Si el tamaño no calza, usa **Ajustar al tamaño real**. Si pesa mucho, **Aligerar texturas**.
4. Compara con el marco en la mano y aprueba. Solo entra al probador si mediste todo y no queda nada supuesto.

## Dar acceso a otra persona
La persona crea su cuenta en la tienda y confirma su correo. Luego, en **Equipo**, escribe ese correo y elige **Ventas** o **Administrador**. Ventas prepara pedidos y mueve stock; no ve costos ni recetas.

## Saber quién cambió algo
**Cambios** muestra precios, marcos, portada, costos y permisos, con fecha y persona. No se puede editar ni borrar.
