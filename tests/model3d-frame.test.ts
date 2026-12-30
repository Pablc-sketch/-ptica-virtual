import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import riviera from "../public/models/cat-eye-ambar.json";
import { inspectGlb } from "@/lib/admin/glb";
import { canShow, canTryOn, checkAnchors, checkMm, parseFrameModel, pickModel, spinUrls, type FrameModel } from "@/lib/model3d/frame-model";

const ok = parseFrameModel(riviera)!;
const glb = new Uint8Array(readFileSync("public/models/cat-eye-ambar.glb"));
const json = JSON.parse(new TextDecoder().decode(glb.subarray(20, 20 + new DataView(glb.buffer, glb.byteOffset).getUint32(12, true)))) as {
  nodes: { name: string; mesh?: number; translation?: number[] }[]; materials: { name: string }[]; images?: { mimeType: string }[];
  accessors: { min?: number[]; max?: number[] }[]; meshes: { primitives: { attributes: { POSITION: number } }[] }[];
};
/** Caja del nodo en metros, a partir de los límites que trae el propio archivo. */
function box(name: string) {
  const n = json.nodes.find((x) => x.name === name)!, t = n.translation ?? [0, 0, 0], lo = [9, 9, 9], hi = [-9, -9, -9];
  for (const p of json.meshes[n.mesh!].primitives) { const a = json.accessors[p.attributes.POSITION]; for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], a.min![i] + t[i]); hi[i] = Math.max(hi[i], a.max![i] + t[i]); } }
  return { lo, hi };
}

describe("modelo del Riviera", () => {
  it("cumple el contrato con la tienda", () => {
    expect(ok).not.toBeNull();
    expect(json.nodes.map((n) => n.name)).toEqual(expect.arrayContaining(["front", "lens_L", "lens_R", "temple_L", "temple_R"]));
    expect(json.materials.map((m) => m.name)).toEqual(expect.arrayContaining(["frame", "metal", "lens"]));
    expect(glb.byteLength).toBe(ok.sizeBytes);
    expect(glb.byteLength).toBeLessThan(1.5 * 1024 * 1024);
    expect(inspectGlb(glb).triangles).toBeLessThan(60_000);
  });
  it("mide en metros lo que dice la ficha: 53-16-144", () => {
    const f = box("front"), l = box("lens_L"), r = box("lens_R"), t = box("temple_L");
    expect((f.hi[0] - f.lo[0]) * 1000).toBeCloseTo(ok.mm.frameWidth, 0);
    // Entre centros de mica hay calibre + puente; el modelo se escaló con ese dato.
    const center = (b: typeof l) => ((b.lo[0] + b.hi[0]) / 2) * 1000;
    expect(Math.abs(center(l) - center(r) - (ok.mm.lensWidth + ok.mm.bridge))).toBeLessThan(1);
    expect(center(l)).toBeGreaterThan(0); // izquierda de quien lo usa = X positivo
    expect(f.hi[2]).toBeGreaterThan(f.lo[2]); expect(t.lo[2]).toBeLessThan(-0.12); // las varillas van hacia atrás
    expect(Math.abs(f.lo[0] + f.hi[0])).toBeLessThan(0.0005);
  });
  it("se muestra como referencial y no pasa al probador hasta revisarlo con el marco real", () => {
    expect(ok.accuracy).toBe("referencial"); expect(ok.assumed.length).toBeGreaterThan(0);
    // Sigue en borrador: aprobarlo le toca a quien administra la tienda.
    expect(ok.status).toBe("borrador"); expect(canShow(ok)).toBe(false);
    const live = { ...ok, status: "aprobado" as const };
    expect(canShow(live)).toBe(true); expect(canTryOn(live)).toBe(false); expect(canTryOn({ ...live, accuracy: "comprobado" })).toBe(true); expect(canTryOn({ ...ok, accuracy: "comprobado" })).toBe(false);
  });
});

describe("validación de modelos", () => {
  const bad = (x: object) => parseFrameModel({ ...ok, ...x });
  it("rechaza medidas imposibles o mal tipeadas", () => {
    expect(checkMm(ok.mm)).toEqual([]);
    expect(checkMm({ ...ok.mm, bridge: 160 })[0]).toContain("Puente");
    expect(checkMm({ ...ok.mm, frameWidth: 110 })[0]).toContain("dos calibres");
    expect(checkMm({ ...ok.mm, temple: NaN })).toHaveLength(1);
  });
  it("detecta modelos al revés, descentrados o en otra escala", () => {
    const a = ok.anchors;
    expect(checkAnchors(a, ok.mm)).toEqual([]);
    expect(checkAnchors({ ...a, hingeL: a.hingeR, hingeR: a.hingeL }, ok.mm)[0]).toContain("cambiadas");
    expect(checkAnchors({ ...a, earL: [a.earL[0], 0, 0.1] }, ok.mm).join()).toContain("detrás");
    expect(checkAnchors({ ...a, hingeL: [a.hingeL[0] * 10, 0, 0] }, ok.mm).length).toBeGreaterThan(0);
    expect(checkAnchors({ ...a, bridge: [0, 0, 67] }, ok.mm)[0]).toContain("metros");
  });
  it("no acepta direcciones ajenas ni estados inventados", () => {
    expect(bad({ glbUrl: "javascript:alert(1)" })).toBeNull(); expect(bad({ glbUrl: "http://x.cl/a.glb" })).toBeNull();
    expect(bad({ status: "publicado" })).toBeNull(); expect(bad({ accuracy: "exacto" })).toBeNull(); expect(parseFrameModel(null)).toBeNull();
    expect(bad({ spin: { path: "/models/x.webp", count: 36 } })?.spin).toBeNull();
  });
  it("nunca entrega el modelo de otro color", () => {
    const list: FrameModel[] = [{ ...ok, status: "aprobado", variantId: "rojo" }, { ...ok, variantId: "azul", status: "borrador" }];
    expect(pickModel(list, "rojo")?.variantId).toBe("rojo"); expect(pickModel(list, "azul")).toBeNull(); expect(pickModel(list, null)).toBeNull();
  });
  it("arma las direcciones del giro en orden", () => {
    const u = spinUrls({ path: "/models/x/giro-{n}.webp", count: 12 }); expect(u[0]).toBe("/models/x/giro-00.webp"); expect(u[11]).toBe("/models/x/giro-11.webp");
  });
});
