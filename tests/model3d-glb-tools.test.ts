import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { inspectGlb } from "@/lib/admin/glb";
import { sampleFrameGlb } from "@/lib/admin/frame-glb";
import { checkAnchors, type FrameMm } from "@/lib/model3d/frame-model";
import { glbBounds, guessAnchors, lighten, parseSheet, readGlb, toRealSize, widthGap, writeGlb } from "@/lib/model3d/glb-tools";
import riviera from "../public/models/cat-eye-ambar.json";

const mm: FrameMm = riviera.mm, file = new Uint8Array(readFileSync("public/models/cat-eye-ambar.glb"));
describe("tamaño real", () => {
  it("el Riviera calza con sus 139 mm y sus puntos de apoyo", () => { expect(Math.abs(widthGap(readGlb(file).json, mm))).toBeLessThan(0.03); expect(checkAnchors(riviera.anchors as never, mm)).toEqual([]); });
  it("abrir y volver a escribir no cambia el modelo", () => { const { json, bin } = readGlb(file), out = writeGlb(json, bin); expect(inspectGlb(out)).toMatchObject({ triangles: inspectGlb(file).triangles }); expect(glbBounds(readGlb(out).json)).toEqual(glbBounds(json)); });
  it("lleva un archivo de otra escala al ancho medido, centrado y con el frente en cero", () => {
    const { json, bin } = readGlb(sampleFrameGlb("negro")), big = structuredClone(json); big.nodes![0].scale = [12, 12, 12]; big.nodes![0].translation = [3, 0, -4]; big.nodes![0].rotation = [0, 1, 0, 0];
    expect(Math.abs(widthGap(big, mm))).toBeGreaterThan(1);
    const fixed = toRealSize(big, mm), b = glbBounds(fixed);
    expect(widthGap(fixed, mm)).toBeCloseTo(0, 6); expect(b.max[0] + b.min[0]).toBeCloseTo(0, 6); expect(b.max[2]).toBeCloseTo(0, 6);
    expect(inspectGlb(writeGlb(fixed, bin)).triangles).toBe(inspectGlb(sampleFrameGlb("negro")).triangles);
    expect(big.nodes).toHaveLength(json.nodes!.length); // el original no se toca
  });
});
describe("aligerar texturas", () => {
  const withImage = () => { const { json, bin } = readGlb(sampleFrameGlb("negro")), img = new Uint8Array(4001).fill(7), pad = new Uint8Array(bin.length + 4004); pad.set(bin); pad.set(img, bin.length); json.bufferViews!.push({ buffer: 0, byteOffset: bin.length, byteLength: 4001 }); json.images = [{ bufferView: json.bufferViews!.length - 1, mimeType: "image/png" }]; json.buffers![0].byteLength = pad.length; return writeGlb(json, pad); };
  it("cambia la imagen y deja la geometría byte a byte igual", async () => {
    const src = withImage(), r = await lighten(src, async () => ({ bytes: new Uint8Array(500).fill(9), mime: "image/jpeg" })), a = readGlb(src), b = readGlb(r.data);
    expect(r.changed).toBe(1); expect(r.data.length).toBeLessThan(src.length - 3000); expect(b.json.images![0].mimeType).toBe("image/jpeg");
    a.json.bufferViews!.slice(0, -1).forEach((v, i) => { const w = b.json.bufferViews![i]; expect(b.bin.subarray(w.byteOffset, w.byteOffset! + w.byteLength)).toEqual(a.bin.subarray(v.byteOffset, v.byteOffset! + v.byteLength)); });
    inspectGlb(r.data);
  });
  it("no toca lo que no mejora ni lo ya comprimido", async () => {
    const src = withImage(); expect((await lighten(src, async (x) => ({ bytes: x, mime: "image/png" }))).changed).toBe(0);
    const { json, bin } = readGlb(src); json.bufferViews![0].extensions = { EXT_meshopt_compression: {} }; expect((await lighten(writeGlb(json, bin), async () => ({ bytes: new Uint8Array(1), mime: "image/jpeg" }))).changed).toBe(0);
  });
});
describe("ficha del modelo", () => {
  it("lee la del Riviera y nunca la da por comprobada", () => { const s = parseSheet({ ...riviera, accuracy: "comprobado", status: "aprobado" }); expect(s).toMatchObject({ mm, accuracy: "referencial", status: "borrador", origin: "blender" }); expect(s.assumed).toHaveLength(riviera.assumed.length); });
  it("dice qué está mal", () => { expect(() => parseSheet({})).toThrow("La ficha no trae medidas"); expect(() => parseSheet({ mm: { ...mm, bridge: 90 }, anchors: riviera.anchors })).toThrow("Puente debe estar entre 10 y 28 mm."); });
  it("los apoyos calculados calzan con marcos chicos y grandes", () => { for (const w of [118, 139, 152]) { const m = { ...mm, frameWidth: w, lensWidth: Math.min(53, Math.floor((w - 18) / 2)) }; expect(checkAnchors(guessAnchors(m), m), String(w)).toEqual([]); } expect(guessAnchors(mm).hingeL[0]).toBeCloseTo(riviera.anchors.hingeL[0], 3); });
});
