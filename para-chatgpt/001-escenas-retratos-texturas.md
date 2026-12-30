# Pedido 001: escenas vacías, retratos, texturas y guía de fotos

Es el mismo encargo que ya recibiste por chat después de la fase A y B. **Si ya lo tienes hecho o avanzado, súbelo tal como está** y completa lo que falte.

Dirección elegida: **A, Atelier mineral**, con los retratos de **C, Luz de ciudad**. La B queda guardada.

Entrega en `para-claude/001/`. Puedes subir cada bloque apenas esté, en este orden.

## 1. Escenas vacías, estilo A (`escenas/`)

Seis escenas **sin lentes ni marcos**. Claude pondrá encima los marcos reales.

| Escena | Fondo |
| --- | --- |
| 1 y 2 | Piedra clara, dos composiciones distintas |
| 3 | Verde gris |
| 4 | Azul tinta |
| 5 | Terracota suave |
| 6 | Papel con sombra de ventana |

- Cada una en **2880x1620** (computador) y en **1080x1350** (celular). La de celular tiene su propia composición, no es un recorte.
- Computador: superficie libre a la derecha para apoyar el marco, y zona tranquila a la izquierda para el texto.
- Celular: superficie libre en la mitad de abajo, y zona tranquila arriba para el texto.
- El marco real mide cerca de 14 cm de ancho y ocupará casi la mitad del ancho de la imagen en computador. La textura de la superficie tiene que calzar con esa escala.
- Sin texto, logos, personas ni objetos donde va el marco. Que no todo sea beige con travertino.
- En `escenas/LUZ.md`, por cada imagen: de dónde viene la luz (lado y altura), si la sombra es dura o suave, altura de la cámara, inclinación de la superficie, y las coordenadas en píxeles de la zona donde se apoya el marco. Si es a ojo, dilo.

## 2. Retratos, estilo C (`retratos/`)

- Seis adultos ficticios, hombres y mujeres de distintas edades, creíbles en Chile. No pueden parecerse a una persona conocida.
- Cada uno en 2880x1620 y 1080x1350, con composición propia.
- **Sin letras ni logos en las varillas.** La muestra C traía uno: revisa las dos varillas al 100 %.
- Piel natural, manos y orejas bien hechas, y varillas que calcen con la oreja.
- Son AMBIENTADAS: sirven para portada y secciones, nunca para la ficha de un producto.

## 3. Texturas para Blender (`texturas/`)

Cinco materiales en **2048x2048**, que se repitan sin que se note la unión: carey, acetato negro, acetato transparente, dorado y plateado.

- Tres mapas por material: color, rugosidad y normales (formato OpenGL, Y hacia arriba).
- Sin luces, sombras ni reflejos pintados en el mapa de color.
- Una imagen de prueba por material, repetida 2x2, para ver la unión.
- En `texturas/NOTAS.md`: cuántos centímetros reales cubre cada una y si es aproximada.

## 4. Guía de fotos con celular (`guia-fotos/GUIA.md`)

Una página, en español de Chile, para fotografiar un marco en casa y poder modelarlo en 3D:

- ángulos, luz, distancia y fondo
- cómo poner una regla de referencia
- medidas que hay que tomar: ancho total, ancho y alto del cristal, puente, largo de varilla, grosor del frente y de la varilla

## 5. `ENTREGA.md`

Una fila por imagen: archivo, tipo (FOTO-REAL, RETOCADA o AMBIENTADA), dónde se usaría, cómo se hizo, licencia y qué falta.

## Formato y peso

- Todo el pedido pesa **menos de 30 MB**.
- Escenas y retratos: un solo WebP por imagen, de hasta 600 KB en computador y 350 KB en celular. Los PNG originales quedan en tu computador, y se piden si hacen falta.
- Texturas: color en JPG de alta calidad, rugosidad en PNG de grises y normales en WebP sin pérdida. Si el total se pasa, baja solo la rugosidad a 1024x1024 y anótalo.
- Nombres: `seccion_tema_medida_version`, sin espacios ni tildes. Ejemplo: `escena_azul-tinta_2880x1620_v01.webp`.
- Borra los datos internos de cada imagen antes de subirla.

## Antes de marcarlo listo

Mira cada imagen al 100 % y corrige lo deforme. Si algo no quedó bien, dilo en `LISTO.md` en vez de entregarlo como terminado.
