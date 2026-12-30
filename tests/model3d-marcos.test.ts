import { existsSync, readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import manhattan from "../public/models/optico-manhattan.json";
import perla from "../public/models/optico-perla.json";
import riva from "../public/models/sol-riva.json";
import { inspectGlb } from "@/lib/admin/glb";
import { canShow, canTryOn, parseFrameModel, spinUrls } from "@/lib/model3d/frame-model";
import { readGlb, widthGap } from "@/lib/model3d/glb-tools";

const file = (url: string) => new Uint8Array(readFileSync(`public${url}`));
describe.each([["Manhattan", manhattan], ["Perla", perla], ["Riva", riva]])("modelo del %s", (_, raw) => {
  const m = parseFrameModel(raw)!;
  it("cumple el contrato y dice de qué color es", () => {
    expect(m).not.toBeNull();
    expect(m.variantId).toMatch(/^[0-9a-f-]{36}$/); // con varios colores, un modelo sin color serviría para todos
    const glb = file(m.glbUrl), { json } = readGlb(glb);
    expect(glb.byteLength).toBe(m.sizeBytes);
    expect(glb.byteLength).toBeLessThan(1.5 * 1024 * 1024);
    expect(inspectGlb(glb).triangles).toBeLessThan(60_000);
    expect(Math.abs(widthGap(json, m.mm))).toBeLessThan(0.03);
  });
  it("sus medidas son supuestas: queda en borrador, referencial y fuera del probador", () => {
    expect([m.status, m.accuracy]).toEqual(["borrador", "referencial"]);
    expect(m.assumed[0]).toContain("supuestos");
    expect(canShow(m)).toBe(false); expect(canTryOn({ ...m, status: "aprobado" })).toBe(false);
  });
  it("todas sus imágenes existen", () => { for (const u of [...m.stills!, ...(m.spin ? spinUrls(m.spin) : []), m.posterUrl!]) expect(existsSync(`public${u}`), u).toBe(true); expect(m.stills!.length).toBeGreaterThan(0); });
});

describe("archivos de los modelos", () => {
  it("ninguna imagen quedó vacía ni a medio copiar", () => {
    const files = readdirSync("public/models", { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".webp"));
    expect(files.length).toBeGreaterThan(100);
    for (const f of files) { const b = readFileSync(`public/models/${f}`); expect(b.subarray(8, 12).toString(), f).toBe("WEBP"); expect(b.readUInt32LE(4) + 8, f).toBe(b.length); }
  });
});
