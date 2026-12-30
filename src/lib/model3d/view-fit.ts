export type V3 = [number, number, number];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** Distancia mínima de la cámara para que la caja del modelo (medias medidas, centrada en 0) entre completa mirando desde `from`. */
export function fitDistance(half: V3, from: V3, fovDeg: number, aspect: number, margin = 1.08): number {
  const back = unit(from), right = unit(cross(Math.abs(back[1]) > 0.999 ? [0, 0, -1] : [0, 1, 0], back)), up = cross(back, right);
  const tv = Math.tan((fovDeg * Math.PI) / 360), th = tv * aspect;
  let d = 0;
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) {
    const c: V3 = [x * half[0], y * half[1], z * half[2]];
    d = Math.max(d, dot(c, back) + (Math.abs(dot(c, right)) * margin) / th, dot(c, back) + (Math.abs(dot(c, up)) * margin) / tv);
  }
  return d;
}
/** Igual, pero sirve para una vuelta completa a la misma altura. */
export function fitTurn(half: V3, from: V3, fovDeg: number, aspect: number): number {
  const u = unit(from), flat = Math.hypot(u[0], u[2]);
  let d = 0;
  for (let i = 0; i < 48; i++) { const a = (i / 48) * 2 * Math.PI; d = Math.max(d, fitDistance(half, [Math.sin(a) * flat, u[1], Math.cos(a) * flat], fovDeg, aspect)); }
  return d;
}
