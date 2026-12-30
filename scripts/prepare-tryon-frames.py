"""Recorta el frente de cada marco para el probador, desde las fotos de estudio (public/products/e).
Saca las varillas plegadas que se ven a través del cristal y las puntas que asoman por debajo; el frente no se redibuja.
Necesita numpy, scipy y opencv. Uso: python3 scripts/prepare-tryon-frames.py [nombre…]"""
from pathlib import Path
import json, sys
import cv2
import numpy as np
from scipy.ndimage import gaussian_filter1d

SRC = Path("public/products/e"); OUT = Path("public/tryon/marcos"); OUT.mkdir(parents=True, exist_ok=True)
N, WIDTH = 360, 1100
TH = np.arange(N) * 2 * np.pi / N
CLEAR = {"optico-oslo-lila-translucido": .5, "optico-oslo-rosa-translucido": .42, "optico-perla-cristal-nacarado": .82}
LOW = {"sol-brooklyn": .62}                       # bloques laterales que bajan más que el centro del cristal
TWIN = {"optico-perla-fucsia-nacarado": "optico-perla-amarillo-nacarado"}  # mismo modelo, contorno más limpio en otro color
ACETATE = ("optico-perla", "optico-oslo", "ch2724")
SKIP = {"mosaico", "ambar", "ovalo", "ch2724-cafe-estudio"}                       # fotos en ángulo: no sirven para probar de frente

def polar(img, c, R):
    r = np.arange(R)
    X = (c[0] + np.outer(np.cos(TH), r)).astype("f4"); Y = (c[1] + np.outer(np.sin(TH), r)).astype("f4")
    return cv2.remap(img, X, Y, cv2.INTER_LINEAR, borderValue=0)

def trace(score, lam=.2, k=4):
    """Contorno cerrado de mayor borde acumulado: programación dinámica con salto máximo k por grado."""
    S = np.vstack([score] * 3); n, R = S.shape; D = S[0].copy(); B = np.zeros((n, R), "i4"); idx = np.arange(R)
    for i in range(1, n):
        best = np.full(R, -1e9); arg = np.zeros(R, "i4")
        for d in range(-k, k + 1):
            q = np.full(R, -1e9)
            if d >= 0: q[d:] = D[:R - d]
            else: q[:d] = D[-d:]
            q -= lam * abs(d); m = q > best; best[m] = q[m]; arg[m] = idx[m] - d
        D = best + S[i]; B[i] = arg
    p = np.zeros(n, "i4"); p[-1] = D.argmax()
    for i in range(n - 1, 0, -1): p[i - 1] = B[i, p[i]]
    return p[N:2 * N]

def outline(ink, w, cx, cy, sun, lam=.2):
    # El marco es simétrico: los dos cristales suman su evidencia, el izquierdo reflejado.
    dx = .25 * w; flip = (N // 2 - np.arange(N)) % N
    for _ in range(3):
        R = int(.31 * w); P = [cv2.GaussianBlur(polar(ink, (cx + s * dx, cy), R), (0, 0), 2) for s in (1, -1)]; P[1] = P[1][flip]
        t = 6; D = np.zeros((2, N, R))
        for j in (0, 1): D[j][:, t:-t] = P[j][:, 2 * t:] - P[j][:, :-2 * t]
        rin = None
        if not sun:
            s = np.clip(D, 0, 1).mean(0) + .5 * np.clip(D, 0, 1).min(0); s[:, :int(.08 * w)] = -1; rin = trace(s, lam)
        s = np.clip(-D, 0, 1).mean(0) + .5 * np.clip(-D, 0, 1).min(0); s[:, :int(.09 * w)] = -1
        if rin is not None:
            for i in range(N): s[i, :rin[i] + 4] = -1; s[i, rin[i] + int(.075 * w):] = -1
        rout = trace(s, lam); q = rin if rin is not None else rout
        px, py = q * np.cos(TH), q * np.sin(TH); used = (dx, cy)
        dx += (px.min() + px.max()) / 2; cy += (py.min() + py.max()) / 2
    f = lambda r: None if r is None else gaussian_filter1d(r.astype(float), 3, mode="wrap")
    return f(rin), f(rout), used

def poly(shape, cx, dx, cy, r, grow=0.):
    m = np.zeros(shape, np.uint8)
    for s in (1, -1):
        pts = np.stack([cx + s * (dx + (r + grow) * np.cos(TH)), cy + (r + grow) * np.sin(TH)], 1)
        cv2.fillPoly(m, [np.round(pts * 16).astype("i4")], 255, cv2.LINE_AA, 4)
    return m.astype("f4") / 255

def measure(f):
    name = f.stem; im = cv2.imread(str(f)).astype("f4")
    sun = name.startswith("sol-") or name == "ovalo"
    ink = np.clip((250 - im.min(2)) / 60, 0, 1); ys, xs = np.where(ink > .5)
    x0, x1 = np.percentile(xs, [.05, 99.95]); y0, y1 = np.percentile(ys, [.2, 99.8]); w = x1 - x0; cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    rin, rout, (dx, cy) = outline(ink, w, cx, cy, sun, .1 if "kensington" in name or "bauhaus" in name else .2)
    return im, ink, sun, w, cx, cy, dx, rin, rout, y0

def build(f):
    name = f.stem; im, ink, sun, w, cx, cy, dx, rin, rout, y0 = measure(f); H, W = im.shape[:2]
    if name in TWIN:
        _, _, _, w2, _, cy2, dx2, rin2, rout2, y2 = measure(SRC / f"{TWIN[name]}.webp"); k = w / w2
        dx, cy, rin, rout = dx2 * k, y0 + (cy2 - y2) * k, rin2 * k, rout2 * k
    outer = poly((H, W), cx, dx, cy, rout, 1.); yy, xx = np.mgrid[0:H, 0:W].astype("f4")
    alpha = np.clip(1 - im.min(2) / 255, 0, 1); solid = np.clip((alpha - .05) / .16, 0, 1)          # tinta sobre blanco
    solid = cv2.morphologyEx(solid, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (int(.012 * w) | 1,) * 2))   # brillos del metal
    low = next((v for k, v in LOW.items() if name.startswith(k)), .06)
    half = (rout * np.sin(TH)).max(); side = np.abs(xx - cx) > dx
    limit = np.where(side, cy + low * half, cy - .02 * half)
    keep = np.maximum(outer, np.clip((limit - yy) / 3 + .5, 0, 1))
    rgb = im.copy(); temple = None
    if sun:
        gap = np.abs(xx - cx) < dx - np.abs(rout * np.cos(TH)).max() * .72                        # puente: se corta donde asoma la varilla de atrás
        if "dorado" in name or "plateado" in name:
            dk = (im.max(2) < 70); cuts = []
            for x in range(int(cx - .045 * w), int(cx + .045 * w)):
                col = dk[int(cy - half):int(cy + half), x].astype("i4"); run = np.convolve(col, np.ones(int(.014 * w)), "valid") >= int(.014 * w)
                if run.any(): cuts.append(run.argmax() + int(cy - half))
            if len(cuts) > .03 * w or ("sicilia" in name and len(cuts) > .008 * w): keep = np.where(gap & (outer < .5), np.minimum(keep, np.clip((np.median(cuts) - 1 - yy) / 2 + .5, 0, 1)), keep)
        t = .018 * w; core = poly((H, W), cx, dx, cy, rout, -t); rim = poly((H, W), cx, dx, cy, rout, -.006 * w)
        rows = np.arange(H); tint = np.zeros((H, 3)); have = []
        for y in rows:
            m = core[y] > .9
            if m.sum() > .12 * w:
                px = im[y][m]; v = px.sum(1); a, b = np.percentile(v, [45, 80]); sel = px[(v >= a) & (v <= b)]
                if len(sel): tint[y] = np.median(sel, 0); have.append(y)
        have = np.array(have); top, bot = have[int(len(have) * .12)], have[int(len(have) * .88)]; n = max(3, int(len(have) * .1))
        if "degradado" in name or "leone" in name:                                             # degradado: de la franja de arriba a la de abajo, sin la varilla
            A, B = np.median(tint[have[n // 2:2 * n]], 0), np.median(tint[have[-2 * n:-n // 2]], 0); q = np.clip((rows - top) / (bot - top), -.1, 1.1)[:, None]; fit = A + (B - A) * q
        else:
            px = im[core > .9]; v = px.sum(1); a, b = np.percentile(v, [55, 85]); fit = np.repeat(np.median(px[(v >= a) & (v <= b)], 0)[None], H, 0) * (1.04 - .08 * np.clip((rows - top) / (bot - top), 0, 1))[:, None]
        fill = np.clip(fit, 0, 255)[:, None, :].repeat(W, 1)
        near = np.clip(1 - (np.abs(im - fill).max(2) - 26) / 30, 0, 1); dark = np.clip((fill.sum(2) - im.sum(2)) / 60, 0, 1)
        stray = np.clip((92 - im.max(2)) / 24, 0, 1) if "dorado" in name or "plateado" in name else 0             # restos oscuros de la varilla junto al borde metálico
        edge = np.clip(core + rim * np.maximum(near, stray), 0, 1); keep = keep * (1 - stray * (outer < .5) * (yy > cy)) if np.ndim(stray) else keep
        rgb = im * (1 - edge[..., None]) + fill * edge[..., None]
        a = solid * keep; a = a * (1 - edge) + edge * .87
        src = (core > .9) & (dark > .9)
    else:
        inner = poly((H, W), cx, dx, cy, rin, 1.); deep = poly((H, W), cx, dx, cy, rin, -.012 * w); inner = np.where(name.startswith(ACETATE), inner, deep); band = np.clip(outer - inner, 0, 1)
        base = CLEAR.get(name, .97); wide = cv2.morphologyEx(solid, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (int(.03 * w) | 1,) * 2))
        fill = band * base * wide if name.startswith(ACETATE) else 0
        a = np.maximum(solid * (1 if name not in CLEAR else .9), fill) * keep * (1 - inner)
        src = (inner > .9) & (solid > .9)
        if name in CLEAR: rgb = np.clip((im - 255 * (1 - np.maximum(a, .35)[..., None] ** .5)) / np.maximum(a, .35)[..., None] ** .5, 0, 255)
        # Reflejo muy suave: el cristal existe, pero no tapa los ojos.
        sheen = inner * np.clip(1 - np.abs((xx - cx + np.where(xx > cx, -dx, dx)) + (yy - cy) * .9 + .05 * w) / (.05 * w), 0, 1) ** 2 * .10
        rgb = np.where(inner[..., None] > a[..., None], 255, rgb); a = np.maximum(a, sheen)
    temple = np.median(im[src], 0) if src.sum() > 200 else np.median(im[(outer > .9) & (solid > .9)], 0)
    # Bisagra: altura media de lo que queda por fuera del borde externo del cristal.
    ext = (np.abs(xx - cx) > w * .485) & (a > .5) & (yy < cy + low * half + 2); hinge = float(yy[ext].mean()) if ext.sum() > 20 else cy - .3 * half
    ys, xs = np.where(a > .06); X0, X1, Y0, Y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
    X0, X1 = int(min(X0, 2 * cx - X1)), int(max(X1, 2 * cx - X0))                                # centrado exacto
    out = np.dstack([rgb, a * 255])[Y0:Y1, max(0, X0):X1]; k = WIDTH / out.shape[1]
    pm = out.copy(); pm[..., :3] *= pm[..., 3:] / 255; pm = cv2.resize(pm, None, fx=k, fy=k, interpolation=cv2.INTER_AREA if k < 1 else cv2.INTER_CUBIC)
    al = np.clip(pm[..., 3:], 0, 255); col = np.where(al > 1, pm[..., :3] / np.maximum(al, 1) * 255, 0)
    from PIL import Image
    Image.fromarray(np.dstack([np.clip(col, 0, 255)[..., ::-1], al]).astype("u1"), "RGBA").save(OUT / f"{name}.webp", quality=88, method=6, exact=False)
    wide = X1 - X0; b, g, r = (int(v) for v in temple)
    return {"h": round((Y1 - Y0) / wide, 4), "ex": round(dx / wide, 4), "ey": round((cy - Y0) / (Y1 - Y0), 4), "hy": round((hinge - Y0) / (Y1 - Y0), 4), "t": f"#{r:02x}{g:02x}{b:02x}"}

if __name__ == "__main__":
    want = set(sys.argv[1:]); dst = Path("src/data/tryon-frames.json"); data = json.loads(dst.read_text()) if dst.exists() and want else {}
    for f in sorted(SRC.glob("*.webp")):
        if f.stem in SKIP or "posterior" in f.stem or not (f.stem.startswith("optico-") or f.stem.endswith("-frente") or f.stem in ("ovalo",) or f.stem.startswith("ch2724")): continue
        if want and f.stem not in want: continue
        data[f.stem] = build(f); print(f.stem, data[f.stem])
    from PIL import Image
    for k, (ey, hy, t) in {"ovalo": (.5, .36, "#1f2123"), "mosaico": (.56, .2, "#1b1d22"), "ambar": (.55, .15, "#17120f")}.items():   # frentes que ya venían recortados
        im = Image.open(f"public/products/tryon-{k}.webp").convert("RGBA"); im = im.crop(im.getchannel("A").point(lambda v: 255 if v > 20 else 0).getbbox()); im = im.resize((WIDTH, round(im.height * WIDTH / im.width)), Image.LANCZOS)
        im.save(OUT / f"{k}.webp", quality=88, method=6); data[k] = {"h": round(im.height / WIDTH, 4), "ex": .25, "ey": ey, "hy": hy, "t": t}
    dst.write_text(json.dumps(data, separators=(",", ":")) + "\n")
