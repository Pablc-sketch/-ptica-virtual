import { describe, expect, it } from "vitest";
import { PerspectiveCamera, Vector3 } from "three";
import { fitDistance, fitTurn, type V3 } from "@/lib/model3d/view-fit";

const HALF: V3 = [0.86, 0.32, 0.95]; // un marco con las varillas abiertas
const FROM: V3[] = [[0, 0.1, 3], [2, 0.7, 2.2], [3, 0.1, 0.01], [0, 0.2, -3], [0, 3, 0.4]];
/** Qué tan lejos del centro cae la esquina más extrema: 1 es el borde de la pantalla. */
function reach(from: V3, d: number, aspect: number) {
  const cam = new PerspectiveCamera(36, aspect, 0.01, 50);
  cam.position.set(...from).setLength(d); cam.lookAt(0, 0, 0); cam.updateMatrixWorld(true);
  let r = 0;
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) { const p = new Vector3(x * HALF[0], y * HALF[1], z * HALF[2]).project(cam); r = Math.max(r, Math.abs(p.x), Math.abs(p.y)); }
  return r;
}
describe("encuadre del visor 3D", () => {
  it.each([0.6, 0.85, 1, 1.6, 2.4])("el marco entra completo y aprovecha el espacio con proporción %f", (aspect) => {
    for (const f of FROM) { const r = reach(f, fitDistance(HALF, f, 36, aspect), aspect); expect(r).toBeLessThanOrEqual(1); expect(r).toBeGreaterThan(0.85); }
  });
  it("al girar solo nunca se corta", () => {
    const d = fitTurn(HALF, FROM[1], 36, 0.85), u = Math.hypot(...FROM[1]), y = FROM[1][1] / u, flat = Math.hypot(FROM[1][0], FROM[1][2]) / u;
    for (let a = 0; a < 360; a += 3) expect(reach([Math.sin((a * Math.PI) / 180) * flat, y, Math.cos((a * Math.PI) / 180) * flat], d, 0.85)).toBeLessThanOrEqual(1);
  });
});
