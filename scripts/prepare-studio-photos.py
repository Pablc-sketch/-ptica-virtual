"""Prepara las fotos de estudio del catálogo: fondo blanco parejo, mismo ancho de marco y encuadre 3:2.
No cambia el marco: solo recorta, centra y limpia el blanco del fondo. Uso: python3 scripts/prepare-studio-photos.py"""
from pathlib import Path
import json
import numpy as np
from PIL import Image

SRC = Path("public/products"); OUT = SRC / "e"; OUT.mkdir(exist_ok=True)
SKIP = ("ctx-", "ambiente", "cerrado", "angulo", "persona", "tryon", "palazzo", "havana")
manifest = {}
for f in sorted(SRC.glob("*.webp")):
    if any(k in f.name for k in SKIP): continue
    im = Image.open(f)
    if im.mode == "RGBA":
        bg = Image.new("RGBA", im.size, "white"); bg.alpha_composite(im); im = bg
    a = np.asarray(im.convert("RGB")).astype(np.float32)
    a = np.clip(a * (255 / 251), 0, 255)                       # el blanco del fondo queda en 255
    dark = a.min(2) < 215
    ys, xs = np.where(dark); x0, x1, y0, y1 = xs.min(), xs.max(), ys.min(), ys.max()
    w = x1 - x0; W = int(round(w / 0.84)); H = int(round(W * 2 / 3))
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    canvas = np.full((H, W, 3), 255, np.float32)
    ox, oy = int(round(cx - W / 2)), int(round(cy - H / 2))
    sx0, sy0 = max(0, ox), max(0, oy); sx1, sy1 = min(a.shape[1], ox + W), min(a.shape[0], oy + H)
    canvas[sy0 - oy:sy1 - oy, sx0 - ox:sx1 - ox] = a[sy0:sy1, sx0:sx1]
    # Los bordes del recorte se funden a blanco para que no se note el cuadro sobre un fondo de color.
    e = 28; ramp = np.ones((H, W), np.float32)
    for d, s in ((max(0, -oy), 0), (max(0, oy + H - a.shape[0]), 1)):
        k = d + e; r = np.clip((np.arange(H) - d) / e, 0, 1)
        ramp *= (r if s == 0 else r[::-1])[:, None]
    r = np.clip((np.arange(W) - max(0, -ox)) / e, 0, 1); ramp *= r[None, :]
    r = np.clip((np.arange(W) - max(0, ox + W - a.shape[1])) / e, 0, 1)[::-1]; ramp *= r[None, :]
    canvas = 255 - (255 - canvas) * ramp[..., None]
    Image.fromarray(canvas.astype(np.uint8)).save(OUT / f.name, quality=90, method=6)
    manifest[f.name] = [W, H]
Path("src/data/studio-photos.json").write_text(json.dumps(manifest, separators=(",", ":")) + "\n")
print(len(manifest))
