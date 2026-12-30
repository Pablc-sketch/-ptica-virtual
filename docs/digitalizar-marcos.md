# Pasar un marco real a 3D

Blender es gratis. No convierte fotos en 3D por sí solo: aquí un programa lee la foto de frente, saca el contorno y arma el marco con las medidas que le das.

## Qué hace falta de cada marco
| Qué | Cómo |
| --- | --- |
| Calibre, puente y varilla | Vienen grabados por dentro de la varilla, por ejemplo 53-16-144 |
| Ancho total del frente | Regla o pie de metro, de extremo a extremo |
| Alto de la mica | Pie de metro, en la parte más alta |
| Espesor del frente | Pie de metro, al lado de la mica |
| Foto 1, de frente | Varillas abiertas, celular a 60 cm o más con zoom 2x, a la altura del puente |
| Foto 2, de lado | Una varilla completa, celular perpendicular |
| Foto 3, desde arriba | Muestra la curva del frente y cuánto se cierran las varillas |
| Foto 4, por atrás | Plaquetas y bisagras |

Fondo blanco parejo, luz de ventana sin sol directo y sin flash. Un color por marco: el resto de los colores usa la misma forma con otra foto de frente.

## Qué tan automático es
- **Acetato:** probado con Riviera y Brera; Oslo y Perla deberían servir, con una foto recortada. la forma y el color salen de la foto de frente recortada. Queda ajustar bisagra y varillas y revisar.
- **Metal y mixtos (Bauhaus, Kensington, Manhattan, Soho):** el programa todavía no los arma. El aro, el puente y las plaquetas se modelan aparte.
- **Adornos en relieve:** se modelan a mano, uno por uno.

## Cómo se corre
Necesita Python 3.13 y las bibliotecas de `scripts/blender/requirements.txt`. No abre ventanas ni usa tarjeta de video.
```bash
cd scripts/blender
python exportar.py cat-eye-ambar          # archivo 3D liviano y su ficha .json
python render.py cat-eye-ambar tresc,frente,lado a   # imágenes en alta
python render.py cat-eye-ambar bajo a          # a ras de mesa, para fondos
python render.py cat-eye-ambar sombra a        # su sombra, en capa aparte
python render.py cat-eye-ambar giro m 36  # giro completo
```
Cada marco tiene su receta en `scripts/blender/marcos/<marco>.json`: foto, medidas, espesor, color, varillas y la lista de lo supuesto.

Hay dos formas de hacerlo:
- **Pasta con foto recortada** (Riviera, Brera): el contorno sale solo de la foto. Lo arman `contorno.py`, `forma.py` y `estudio.py`.
- **Metal, mixtos o fotos sin recortar** (Manhattan, Riva, Perla): el contorno de una mitad se calca con puntos sobre la foto (`trazo` en la receta) y `piezas.py` arma aro, ceja, puente, plaquetas y varillas. Un marco nuevo de este tipo pide calcar los puntos y revisar varias vueltas contra la foto.

`publicar.py` junta las imágenes y el archivo 3D, y los deja en `public/models`. Las tomas son diagonal, frente, lado, a ras de mesa (cámara 15 grados sobre la mesa, para montar el marco en un fondo) y un giro de 36. Para montarlo, pon `mesa-sombra.webp` al 75 % bajo `mesa-marco.webp`: tienen el mismo encuadre.

Si el marco lleva un adorno que recuerda a otra marca, no se modela: Sicilia tiene una cabeza de serpiente en la bisagra, que se ve en su foto por atrás.

## Dónde corre y qué cuesta
Vercel no puede correr Blender: es muy pesado para ese servicio. Se corre en un computador o en una tarea de GitHub, y el resultado se sube al panel en Motor 3D. En un equipo de 4 núcleos sin tarjeta de video, el archivo 3D toma menos de un minuto, cada imagen en alta unos 6 minutos y el giro de 36 imágenes cerca de una hora. No hay pago por modelo.

## Antes de aprobar
1. Compara el render con el marco en la mano: forma, puente, varillas y color.
2. Mide y corrige la receta. Con todo comprobado, pon `"comprobadas": true`: solo así puede usarse en el probador.
3. Sin esa revisión se publica como "Modelo 3D referencial".
