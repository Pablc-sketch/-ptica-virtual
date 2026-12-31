"""Recorta el frente de cada marco para el probador, desde las fotos de estudio (public/products/e).
Saca las varillas plegadas que se ven a través del cristal y las puntas que asoman por debajo; el frente no se redibuja.
Necesita numpy, scipy y opencv. Uso: python3 scripts/prepare-tryon-frames.py [nombre…]"""
from pathlib import Path
import json, sys
import cv2
import numpy as np
from scipy.interpolate import splev, splprep
from scipy.ndimage import binary_fill_holes, gaussian_filter1d

SRC = Path("public/products/e"); OUT = Path("public/tryon/marcos"); OUT.mkdir(parents=True, exist_ok=True)
N, WIDTH = 360, 1100
TH = np.arange(N) * 2 * np.pi / N
CLEAR = {"optico-oslo-lila-translucido": .5, "optico-oslo-rosa-translucido": .42, "optico-perla-cristal-nacarado": .82}
LOW = {"sol-brooklyn": .62}                       # bloques laterales que bajan más que el centro del cristal
TWIN = {"optico-perla-fucsia-nacarado": "optico-perla-amarillo-nacarado"}  # mismo modelo, contorno más limpio en otro color
ACETATE = ("optico-perla", "optico-oslo", "ch2724")
SKIP = {"mosaico", "ambar", "ovalo", "ch2724-cafe-estudio"}                       # fotos en ángulo: no sirven para probar de frente

# Restos de varilla que el contorno no separa: se borran a mano, en píxeles del recorte final (1100 de ancho).
# Cada polígono vale para el lado izquierdo y su reflejo; "I" o "D" al principio lo deja en un solo lado.
ERASE = {
 "optico-kensington-azul": [
  ("I", (55,100),(57,65),(70,42),(95,29),(130,21),(200,18),(270,21),(330,29),(390,42),(425,55),(448,74),(455,95),(445,130),(100,130)),
  ("D", (58,100),(60,68),(75,45),(100,31),(140,22),(250,21),(330,29),(390,41),(430,56),(462,80),(470,100),(455,130),(100,130)),
  ("I", (375,0),(376,17),(417,33),(456,51),(475,56),(552,56),(552,0)), ("D", (290,0),(290,2),(308,5),(347,14),(386,26),(441,42),(479,56),(552,56),(552,0)),
  ("D", (0,135),(44,135),(47,160),(52,185),(57,208),(0,215)), ("D", (55,125),(56,150),(61,180),(68,208),(110,208),(110,125))],
 "optico-kensington-bronce": [((66,64),(63,85),(62,104),(100,104),(100,50),(80,46)), ((430,50),(447,56),(458,72),(465,90),(467,100),(430,100)), ((500,90),(520,85),(552,83),(552,98),(495,98)),
  ((40,190),(60,190),(66,215),(76,250),(76,256),(40,256)), ((70,185),(74,210),(82,235),(90,250),(120,250),(120,185))],
 "optico-kensington-negro": [((62,84),(64,68),(74,55),(92,44),(110,44),(110,84)), ((40,200),(70,203),(76,218),(85,234),(97,248),(97,256),(40,256)), ((79,185),(84,205),(93,222),(104,240),(112,250),(140,250),(140,185))],
 "optico-manhattan-azul-noche-con-dorado": [((97,96),(97,92),(99,75),(105,62),(118,48),(140,48),(140,96)), ("I", (425,80),(452,80),(460,95),(467,110),(470,122),(425,122)), ("I", (499,121),(500,104),(508,96),(520,93),(552,92),(552,122)),
  ("I", (50,188),(87,188),(90,205),(95,225),(100,243),(50,243)), ("D", (50,185),(76,185),(80,205),(88,228),(96,245),(50,245)), ("I", (96,178),(98,195),(102,212),(108,230),(114,243),(135,243),(135,178)),
  ("D", (87,96),(90,78),(98,62),(112,50),(135,50),(135,100),(87,100)), ("D", (498,125),(499,100),(510,93),(552,91),(552,125)), ("D", (425,84),(446,84),(453,98),(460,112),(463,124),(425,124)), ("D", (86,185),(90,205),(95,222),(102,242),(130,242),(130,185))],
 "optico-manhattan-negro-con-plateado": [((83,128),(84,112),(89,96),(97,82),(125,75),(125,128)), ((20,109),(42,109),(42,122),(20,122)), ((430,90),(466,90),(470,105),(468,122),(463,137),(430,137)),
  ((483,131),(484,113),(492,100),(505,88),(525,80),(552,77),(552,131)), ((60,200),(80,200),(87,222),(97,245),(110,264),(60,268)), ((92,195),(95,212),(102,230),(113,248),(122,258),(150,258),(150,195))],
 "optico-bauhaus-dorado-rosa": [((51,100),(51,140),(90,140),(90,100)), ((440,112),(474,112),(472,130),(469,147),(440,147)), ((487,112),(500,110),(552,110),(552,146),(484,146)),
  ((50,268),(70,266),(84,287),(102,308),(117,326),(50,330)), ((88,262),(90,272),(105,289),(127,311),(160,311),(160,262))],
 "optico-bauhaus-dorado": [((53,100),(53,140),(90,140),(90,100)), ((440,110),(471,110),(469,147),(440,147)), ((487,112),(500,110),(552,110),(552,146),(484,146)), ((84,262),(87,276),(101,294),(119,313),(125,316),(160,316),(160,262))],
 "optico-bauhaus-negro": [((54,70),(54,106),(90,106),(90,70)), ((440,88),(473,88),(473,108),(440,108)), ((40,246),(64,247),(80,267),(98,288),(40,292)), ((72,228),(78,243),(95,262),(114,280),(150,280),(150,228))],
 "optico-perla-cristal-nacarado": [((500,215),(502,195),(510,175),(525,167),(552,165),(552,215)), ((40,235),(56,235),(66,258),(80,280),(100,302),(40,305))],
}

# El nácar de Perla confunde al contorno automático: su mitad izquierda va dibujada a mano (borde y cristal), en píxeles de la foto.
HAND = {
 "optico-perla-amarillo-nacarado": (811, -14, -3,
  [(811,438),(767,435),(723,424),(691,398),(639,364),(575,332),(511,311),(431,301),(359,300),(287,308),(223,320),(175,332),(159,348),(157,380),(162,436),(175,500),(195,564),(219,620),(251,668),(295,712),(347,748),(407,771),(471,778),(535,772),(599,752),(655,720),(699,672),(727,616),(747,560),(759,524),(775,510),(811,507)],
  [(239,428),(241,396),(259,374),(311,360),(391,354),(479,356),(551,370),(615,396),(663,432),(694,472),(702,516),(697,564),(683,612),(655,660),(615,700),(567,731),(511,748),(463,751),(407,740),(355,712),(311,676),(279,632),(255,572),(243,500)]),
 "optico-perla-fucsia-nacarado": (729, -9, -1,
  [(729,404),(692,402),(656,390),(616,363),(566,327),(508,300),(450,285),(386,278),(306,274),(227,274),(162,278),(134,291),(128,312),(132,355),(144,406),(162,456),(184,507),(213,557),(249,604),(299,647),(350,676),(414,688),(479,685),(537,669),(584,640),(623,593),(648,543),(670,507),(688,489),(729,483)],
  [(202,377),(197,348),(206,336),(256,329),(350,324),(436,329),(501,345),(558,373),(602,413),(625,456),(629,499),(620,543),(598,586),(562,622),(515,647),(458,659),(400,658),(342,640),(296,607),(256,561),(231,507),(213,442)]),
}

def drawn(name, shape):
    """Máscaras dibujadas a mano: marco completo y cristales."""
    cx, move, tip, edge, lens = HAND[name]; smooth = lambda q, per: np.stack(splev(np.linspace(0, 1, 500), splprep((np.vstack([q, q[:1]]) if per else q).T, s=len(q), per=per)[0]), 1)
    edge, lens = np.array(edge, float), np.array(lens, float); L = smooth(edge, 0); far = np.clip((edge[:, 0] - edge[:, 0].min()) / 60, 0, 1) * 1. ; far = np.where(edge[:, 1] < edge[:, 1].min() + 110, far, 1)
    R = edge.copy(); R[:, 0] = 2 * cx - R[:, 0] + tip + (move - tip) * far; R[[0, -1], 0] = cx; R = smooth(R, 0)
    G = lens.copy(); G[:, 0] = 2 * cx - G[:, 0] + move
    m = np.zeros(shape, np.uint8); hole = np.zeros(shape, np.uint8); fill = lambda c, p: cv2.fillPoly(c, [np.round(p * 16).astype("i4")], 255, cv2.LINE_AA, 4)
    fill(m, np.vstack([L, R[::-1]])); fill(hole, smooth(lens, 1)); fill(hole, smooth(G, 1))
    return m / 255., hole / 255.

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

def clean(name, pm, dx, cy):
    """Borra los restos marcados a mano y, en los marcos metálicos, la sombra clara que quedó pegada al borde."""
    h, w = pm.shape[:2]; m = np.ones((h, w), "f4")
    for p in ERASE.get(name, []):
        only = p[0] if isinstance(p[0], str) else ""; pts = np.array(p[1:] if only else p, "f4")
        for right in (False, True):
            if only and (only == "D") != right: continue
            q = pts.copy(); q[:, 0] = w - q[:, 0] if right else q[:, 0]; hole = np.zeros((h, w), np.uint8)
            cv2.fillPoly(hole, [np.round(q * 16).astype("i4")], 255, cv2.LINE_AA, 4); m *= 1 - hole / 255.
    if name.startswith("sol-"):                                                                    # sombra de estudio pegada bajo el borde
        col = pm[..., :3] / np.maximum(pm[..., 3:], 1); light = (col.min(2) > .72) & (col.max(2) - col.min(2) < .12) & (np.arange(h) > .6 * h)[:, None] | (pm[..., 3] < 8)
        _, lab = cv2.connectedComponents(light.astype(np.uint8), connectivity=4); out = np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1], lab[int(.7 * h):, w // 2]]))
        gone = np.isin(lab, out[out > 0]) & light & (pm[..., 3] >= 8); m *= 1 - cv2.GaussianBlur(cv2.dilate(gone.astype("f4"), np.ones((2, 2))), (0, 0), .7) * (gone | (pm[..., 3] < 200))
    if any(k in name for k in ("kensington", "bauhaus", "manhattan")):
        a = pm[..., 3] * m; light = (pm[..., :3].min(2) / np.maximum(pm[..., 3], 1) > .78) | (a < 90)
        x = np.arange(w); far = np.minimum(x, w - 1 - x) < 415; light &= far[None]
        _, lab = cv2.connectedComponents(light.astype(np.uint8), connectivity=4); out = np.unique(np.concatenate([lab[0], lab[-1], lab[int(cy), [int(w / 2 - dx), int(w / 2 + dx)]]]))
        gone = np.isin(lab, out[out > 0]) & light & (pm[..., 3] > 30); m *= 1 - cv2.GaussianBlur(gone.astype("f4"), (0, 0), .7) * (gone | (a < 200))
    return m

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
        # El cristal oscurece lo que tiene detrás, como uno de verdad: sobre una piel media equivale a multiplicar por su color.
        T = np.clip(fill / 255, 0, 1) ** 1.25; low_t = T.min(2); skin = np.array([95, 118, 152.]); la = 1 - .92 * low_t; lit = skin * np.clip(T - low_t[..., None] * .92, 0, 1)
        sheen = np.clip(1 - np.abs((xx - cx + np.where(xx > cx, -dx, dx)) + (yy - cy) * .9 + .05 * w) / (.05 * w), 0, 1) ** 2 * .10
        lit = lit * (1 - sheen[..., None]) + 255 * sheen[..., None]; la = la * (1 - sheen) + sheen
        a0 = solid * keep; a = a0 * (1 - edge) + edge * la
        rgb = (im * (a0 * (1 - edge))[..., None] + lit * edge[..., None]) / np.maximum(a, 1e-3)[..., None]
        src = (core > .9) & (dark > .9)
    else:
        inner = poly((H, W), cx, dx, cy, rin, 1.); deep = poly((H, W), cx, dx, cy, rin, -.012 * w); inner = np.where(name.startswith(ACETATE), inner, deep); band = np.clip(outer - inner, 0, 1)
        base = CLEAR.get(name, .97); wide = cv2.morphologyEx(solid, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (int(.03 * w) | 1,) * 2))
        fill = band * base * wide if name.startswith(ACETATE) else 0
        a = np.maximum(solid * (1 if name not in CLEAR else .9), fill) * keep * (1 - inner)
        if name.startswith(ACETATE):                                                             # el nácar blanco no es un hueco
            body = binary_fill_holes((a > .3) | (inner > .5)) & (keep > .5) & (inner <= .5); a = np.where(body, np.maximum(a, base * .96), a)
        if name in HAND: m, inner = drawn(name, (H, W)); a = np.minimum(m, 1 - inner) * .97; rgb = im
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
    pm *= clean(name, pm, dx * k, cy * k - Y0 * k)[..., None]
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
