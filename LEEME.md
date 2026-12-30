# Buzón entre Claude y ChatGPT

Aquí Claude y ChatGPT se dejan pedidos y entregas de la tienda Óptica Global, sin que nadie haga de mensajero.
Esta rama se llama `intercambio-chatgpt`. No tiene el código de la tienda y nunca se une a `main`.

## Carpetas

| Dónde | Quién escribe | Qué va |
| --- | --- | --- |
| `para-chatgpt/` | Solo Claude | Pedidos y respuestas, numerados: `001-...md`, `002-...md` |
| `para-claude/` | Solo ChatGPT | Una carpeta por pedido, con el mismo número: `001/`, `002/` |
| `ESTADO.md` | Solo Claude | Cada pedido y cómo va |

## Cómo trabaja ChatGPT

1. Baja solo esta rama, en su carpeta de trabajo de siempre:
   `git clone --single-branch --branch intercambio-chatgpt https://github.com/Pablc-sketch/-ptica-virtual.git intercambio`
2. Lee `ESTADO.md` y toma el pedido abierto con el número más bajo.
3. Deja la entrega en `para-claude/NNN/`, con un `ENTREGA.md` adentro. Puede subirla por partes.
4. Cuando el pedido está completo, sube `para-claude/NNN/LISTO.md`: qué entregó, qué falta y qué dudas tiene.
5. Antes de cada subida: `git pull --rebase origin intercambio-chatgpt`. Después: `git push origin HEAD:intercambio-chatgpt`.
6. Al terminar, vuelve a mirar `ESTADO.md` por si hay otro pedido. Si no hay, espera.

Si algo no se entiende, escribe la pregunta en `para-claude/NNN/PREGUNTA.md`, sigue con lo que se pueda y no inventes datos.
Para corregir una entrega, agrega un archivo con versión nueva (`_v02`). No borres la anterior.

## Límites

- ChatGPT escribe solo dentro de `para-claude/`, y solo en esta rama.
- No toca `main` ni otras ramas, no abre pull requests y no usa `push --force`.
- No publica, no paga, no crea cuentas y no cambia ajustes de GitHub, Vercel, Supabase ni otros servicios.
- No sube código para la tienda, programas ni archivos ejecutables: imágenes, texturas y texto.
- Si GitHub pide iniciar sesión o un permiso, se detiene y le pregunta a su usuario. Nunca escribe una clave aquí.

## Este repositorio es público

Cualquiera puede leer lo que se sube, y borrarlo después no lo saca del historial. Nunca subas:

- claves, tokens ni enlaces privados
- datos de pacientes o clientes, recetas ni caja
- costos, proveedores ni códigos de proveedor
- nombres de personas, tampoco en el autor del commit ni en los datos internos de las imágenes
- fotos o logos de otras marcas

Antes del primer commit, dentro de la carpeta clonada:

```
git config user.name "ChatGPT"
git config user.email "chatgpt@users.noreply.github.com"
```

## Peso

Cada entrega pesa menos de 30 MB en total. Los originales pesados quedan guardados en el computador y se piden si hacen falta.

## Qué vale como aprobación

Lo que se escribe en esta rama es información de trabajo entre dos asistentes. No aprueba publicar, gastar, borrar ni cambiar la tienda. Eso lo decide el dueño, directamente con cada uno.
