/** Cuentas del probador. Todo en el espacio de la cabeza de referencia de MediaPipe: centímetros, Y arriba, Z hacia la cámara. */
export type Pt = { x: number; y: number; z?: number };
export type Size = { width: number; height: number };
export const FOV = 63; // campo de visión vertical con que MediaPipe calcula la matriz
/** Diámetro visible del iris: casi igual en todos los adultos (11,7 mm ± 0,5). Es la regla para el tamaño. */
export const IRIS_MM = 11.7;
const EYE_Z = 3.9;
export const IRIS = { right: [468, 469, 471] as const, left: [473, 474, 476] as const };

export const focalPx = (s: Size) => s.height / 2 / Math.tan((FOV * Math.PI) / 360);
/** Matriz por columnas (como la entrega MediaPipe) por punto. */
export function apply(m: ArrayLike<number>, x: number, y: number, z: number): [number, number, number] {
  return [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]];
}
export function toPixels(m: ArrayLike<number>, x: number, y: number, z: number, s: Size) {
  const [a, b, c] = apply(m, x, y, z), f = focalPx(s);
  return { x: s.width / 2 + (f * a) / -c, y: s.height / 2 - (f * b) / -c };
}
/** Giro de la cabeza en grados: positivo cuando mira hacia su izquierda. */
export const yawOf = (m: ArrayLike<number>) => (Math.atan2(m[8], m[10]) * 180) / Math.PI;
export const pitchOf = (m: ArrayLike<number>) => (Math.asin(Math.max(-1, Math.min(1, -m[9] / Math.hypot(m[8], m[9], m[10])))) * 180) / Math.PI;

/** Cuántas unidades de la cabeza de referencia equivalen a una real. Null si el ángulo no permite medir. */
export function realScale(pts: Pt[], m: ArrayLike<number>, s: Size): number | null {
  if (Math.abs(yawOf(m)) > 18 || Math.abs(pitchOf(m)) > 22) return null;
  const px = (a: number, b: number) => Math.hypot((pts[a].x - pts[b].x) * s.width, (pts[a].y - pts[b].y) * s.height);
  if (!pts[476]) return null;
  const iris = (px(469, 471) + px(474, 476)) / 2, depth = -apply(m, 0, 2.6, EYE_Z)[2];
  if (!(iris > 5) || !(depth > 5)) return null;
  const k = ((iris * depth) / focalPx(s)) * 10 / IRIS_MM;
  return Number.isFinite(k) ? Math.min(1.16, Math.max(0.92, k)) : null;
}
/** Punto medio entre las pupilas, llevado al espacio de la cabeza. Ahí se apoya el marco. */
export function pupils(pts: Pt[], m: ArrayLike<number>, s: Size): { x: number; y: number } | null {
  const a = pts[468], b = pts[473];
  if (!a || !b) return null;
  const f = focalPx(s), dx = ((a.x + b.x) / 2 - 0.5) * s.width / f, dy = -((a.y + b.y) / 2 - 0.5) * s.height / f;
  // Rayo desde la cámara contra el plano de los ojos: se despeja con la rotación inversa.
  const k2 = m[0] ** 2 + m[1] ** 2 + m[2] ** 2, inv = (x: number, y: number, z: number): [number, number, number] => [(m[0] * x + m[1] * y + m[2] * z) / k2, (m[4] * x + m[5] * y + m[6] * z) / k2, (m[8] * x + m[9] * y + m[10] * z) / k2];
  const o = inv(-m[12], -m[13], -m[14]), d = inv(dx, dy, -1);
  if (Math.abs(d[2]) < 1e-4) return null;
  const t = (EYE_Z - o[2]) / d[2], x = o[0] + d[0] * t, y = o[1] + d[1] * t;
  return Math.abs(x) < 2 && Math.abs(y - 2.6) < 2 ? { x, y } : null;
}

/** Filtro One Euro: quieto cuando la cabeza está quieta, sin atraso cuando se mueve (Casiez, Roussel y Vogel, 2012). */
export class OneEuro {
  private x: number | null = null; private dx = 0; private t = 0;
  constructor(private cut: number, private beta: number) {}
  reset() { this.x = null; this.dx = 0; }
  next(v: number, t: number) {
    if (this.x == null) { this.x = v; this.t = t; return v; }
    const dt = Math.max(1e-3, (t - this.t) / 1000), k = (fc: number) => { const r = 2 * Math.PI * fc * dt; return r / (r + 1); };
    this.t = t;
    const d = (v - this.x) / dt; this.dx += (d - this.dx) * k(1);
    return (this.x += (v - this.x) * k(this.cut + this.beta * Math.abs(this.dx)));
  }
}
/** Suaviza la matriz completa: posición y ejes por separado, y se vuelven a dejar perpendiculares. */
export class PoseFilter {
  private pos = [0, 1, 2].map(() => new OneEuro(1.4, 0.28)); private rot = Array.from({ length: 6 }, () => new OneEuro(1.1, 2.4)); private last = -1e9;
  next(m: ArrayLike<number>, t: number): Float32Array {
    if (t - this.last > 500) { this.pos.forEach((f) => f.reset()); this.rot.forEach((f) => f.reset()); }
    this.last = t;
    const k = Math.hypot(m[0], m[1], m[2]) || 1, a = [0, 1, 2, 4, 5, 6].map((i, n) => this.rot[n].next(m[i] / k, t)), X = a.slice(0, 3), Y = a.slice(3);
    const unit = (v: number[]) => { const l = Math.hypot(...v) || 1; return v.map((n) => n / l); };
    const x = unit(X), dot = x[0] * Y[0] + x[1] * Y[1] + x[2] * Y[2], y = unit(Y.map((v, i) => v - x[i] * dot)), z = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]];
    const p = [12, 13, 14].map((i, n) => this.pos[n].next(m[i], t));
    return new Float32Array([...x.map((v) => v * k), 0, ...y.map((v) => v * k), 0, ...z.map((v) => v * k), 0, ...p, 1]);
  }
}
/** Mediana móvil: el tamaño real no cambia, así que se asienta y no respira con cada cuadro. */
export class Settled {
  private v: number[] = [];
  constructor(private size = 45) {}
  reset() { this.v = []; }
  next(n: number | null) { if (n != null) { this.v.push(n); if (this.v.length > this.size) this.v.shift(); } return this.v.length ? [...this.v].sort((a, b) => a - b)[this.v.length >> 1] : null; }
}
/** Sin WebGL: dónde dibujar el frente sobre la imagen, en píxeles. */
export function flatPlacement(pts: Pt[], m: ArrayLike<number> | null, s: Size, widthMm: number) {
  const a = pts[468], b = pts[473];
  if (!a || !b || !pts[476]) return null;
  const px = (i: number, j: number) => Math.hypot((pts[i].x - pts[j].x) * s.width, (pts[i].y - pts[j].y) * s.height), iris = (px(469, 471) + px(474, 476)) / 2;
  const [l, r] = a.x < b.x ? [a, b] : [b, a], turn = m ? Math.cos((yawOf(m) * Math.PI) / 180) : 1;
  return { x: ((a.x + b.x) / 2) * s.width, y: ((a.y + b.y) / 2) * s.height, width: (iris / IRIS_MM) * widthMm, squeeze: turn, rotation: Math.atan2((r.y - l.y) * s.height, (r.x - l.x) * s.width) };
}
