import { describe, expect, it } from "vitest";
import faces from "./tryon-faces.json";
import { flatPlacement, OneEuro, PoseFilter, pupils, realScale, Settled, toPixels, yawOf, type Pt } from "../src/lib/tryon/pose";

// Matrices y puntos reales que entregó el detector con los tres rostros de ejemplo.
const all = Object.values(faces).map((f) => { const pts: Pt[] = []; for (const [k, v] of Object.entries(f.pts)) pts[Number(k)] = v; return { pts, m: f.m, size: f.size }; });
describe("rostros de ejemplo", () => {
  it("la cabeza de referencia cae sobre los ojos de la foto", () => {
    for (const { pts, m, size } of all) {
      const c = pupils(pts, m, size)!, p = toPixels(m, c.x, c.y, 3.9, size), mx = ((pts[468].x + pts[473].x) / 2) * size.width, my = ((pts[468].y + pts[473].y) / 2) * size.height;
      expect(Math.hypot(p.x - mx, p.y - my)).toBeLessThan(0.5); expect(Math.abs(yawOf(m))).toBeLessThan(10);
    }
  });
  it("el tamaño sale del iris y queda en un rango humano", () => { for (const { pts, m, size } of all) { const k = realScale(pts, m, size)!; expect(k).toBeGreaterThan(1.03); expect(k).toBeLessThan(1.1); } });
  it("un marco de 138 mm queda apenas más angosto o más ancho que la cara, no el doble", () => {
    for (const { pts, m, size } of all) { const w = flatPlacement(pts, m, size, 138)!.width, face = Math.abs(pts[454].x - pts[234].x) * size.width; expect(w / face).toBeGreaterThan(0.85); expect(w / face).toBeLessThan(1.2); }
  });
  it("no mide con la cabeza de lado ni sin iris", () => {
    const { pts, m, size } = all[0], a = 0.6, r = [Math.cos(a), 0, -Math.sin(a), 0, 0, 1, 0, 0, Math.sin(a), 0, Math.cos(a), 0, m[12], m[13], m[14], 1];
    expect(realScale(pts, r, size)).toBeNull(); expect(realScale([], m, size)).toBeNull(); expect(pupils([], m, size)).toBeNull();
  });
});
describe("suavizado", () => {
  it("quita el temblor y sigue el movimiento", () => {
    const f = new OneEuro(1.4, 0.28); let max = 0, v = 0;
    for (let i = 0; i < 60; i++) { v = f.next(10 + (i % 2 ? 0.05 : -0.05), i * 33); if (i > 20) max = Math.max(max, Math.abs(v - 10)); }
    expect(max).toBeLessThan(0.02);
    for (let i = 60; i < 75; i++) v = f.next(18, i * 33);
    expect(v).toBeGreaterThan(17.5);
  });
  it("la matriz suavizada sigue siendo un giro y conserva el tamaño", () => {
    const f = new PoseFilter(); let o = new Float32Array(16);
    for (let i = 0; i < 20; i++) o = f.next(all[i % 3].m, i * 33) as Float32Array<ArrayBuffer>;
    const x = o.slice(0, 3), y = o.slice(4, 7), len = (v: Float32Array) => Math.hypot(...v);
    expect(x[0] * y[0] + x[1] * y[1] + x[2] * y[2]).toBeCloseTo(0, 5); expect(len(x)).toBeCloseTo(len(y), 5);
  });
  it("el tamaño no salta por una lectura mala", () => { const s = new Settled(9); for (let i = 0; i < 9; i++) s.next(1.06); expect(s.next(1.16)).toBe(1.06); s.reset(); expect(s.next(null)).toBeNull(); });
});
