import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sampleFrameGlb } from "@/lib/admin/frame-glb";
import { inspectGlb } from "@/lib/admin/glb";
import { createTask, downloadGlb, getBalance, getTask, meshyConnected, taskBody, trustedAsset } from "@/lib/admin/meshy";
import { estimateCredits, parseOptions } from "@/lib/admin/model-options";
import { checkPhoto } from "@/lib/admin/photo-check";

const O = { texture: "4k", ultra: true } as const, PHOTOS = ["https://x/1.jpg", "https://x/2.jpg", "https://x/3.jpg"], ID = "018a210d-8ba4-705c-b111-1f1776f7f578";
const reply = (body: unknown, status = 200) => vi.fn(async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch & ReturnType<typeof vi.fn>;
beforeEach(() => vi.stubEnv("MESHY_API_KEY", "clave-de-prueba"));
afterEach(() => vi.unstubAllEnvs());

describe("créditos", () => {
  it("tarifa por opción", () => {
    expect(estimateCredits({ texture: "2k", ultra: false })).toBe(30); expect(estimateCredits(O)).toBe(35); expect(estimateCredits({ texture: "8k", ultra: true })).toBe(40);
  });
  it("opciones raras vuelven a las normales", () => expect(parseOptions({ texture: "99k" })).toEqual(O));
});

describe("Meshy simulado", () => {
  it("sin clave no está conectado", () => { expect(meshyConnected({})).toBe(false); expect(meshyConnected({ MESHY_API_KEY: "  " })).toBe(false); });
  it("envía las fotos en orden y la clave solo en la cabecera", async () => {
    const f = reply({ result: ID });
    expect(await createTask(PHOTOS, O, f)).toEqual({ kind: "created", taskId: ID });
    const [url, init] = f.mock.calls[0];
    expect(url).toBe("https://api.meshy.ai/openapi/v1/multi-image-to-3d");
    expect(init.headers.Authorization).toBe("Bearer clave-de-prueba"); expect(init.body).not.toContain("clave-de-prueba");
    expect(JSON.parse(init.body)).toMatchObject({ image_urls: PHOTOS, geometry_resolution: "2k", texture_resolution: "4k", image_enhancement: false, target_formats: ["glb"] });
  });
  it("exige 3 o 4 fotos", () => { expect(() => taskBody(PHOTOS.slice(0, 2), O)).toThrow(); expect(() => taskBody([...PHOTOS, ...PHOTOS], O)).toThrow(); });
  it.each([400, 401, 402, 429])("error %i: seguro que no cobró", async (s) => expect((await createTask(PHOTOS, O, reply({}, s))).kind).toBe("refused"));
  it("corte de red o error interno: no se sabe, y no se reintenta", async () => {
    const f = vi.fn(async () => { throw new TypeError("fetch failed"); }) as unknown as typeof fetch & ReturnType<typeof vi.fn>;
    expect(await createTask(PHOTOS, O, f)).toEqual({ kind: "unknown" }); expect(f).toHaveBeenCalledTimes(1);
    expect((await createTask(PHOTOS, O, reply({}, 500))).kind).toBe("unknown");
    expect((await createTask(PHOTOS, O, reply({ result: 7 }))).kind).toBe("unknown");
  });
  it("lee el avance, el final y el fallo", async () => {
    expect(await getTask(ID, reply({ status: "IN_PROGRESS", progress: 41.6 }))).toEqual({ kind: "working", progress: 42 });
    expect(await getTask(ID, reply({ status: "SUCCEEDED", model_urls: { glb: "https://assets.meshy.ai/a.glb" }, consumed_credits: 35 }))).toEqual({ kind: "done", glbUrl: "https://assets.meshy.ai/a.glb", credits: 35 });
    expect((await getTask(ID, reply({ status: "FAILED" }))).kind).toBe("failed"); expect((await getTask(ID, reply({}, 404))).kind).toBe("failed");
    expect((await getTask(ID, reply({}, 503))).kind).toBe("retry"); expect((await getTask(ID, reply({ status: "OTRO" }))).kind).toBe("retry");
    expect((await getTask("../balance", reply({}))).kind).toBe("failed");
  });
  it("solo descarga desde Meshy", async () => {
    expect(trustedAsset("https://assets.meshy.ai/a.glb?x=1")).toBe(true);
    for (const u of ["http://assets.meshy.ai/a", "https://meshy.ai.malo.cl/a", "https://malo.cl/meshy.ai", "https://a@assets.meshy.ai/", "https://169.254.169.254/", "nada"]) expect(trustedAsset(u), u).toBe(false);
    await expect(downloadGlb("https://malo.cl/a.glb", reply({}))).rejects.toThrow("no es de Meshy");
  });
  it("valida lo descargado y corta lo enorme", async () => {
    const glb = sampleFrameGlb(), ok = vi.fn(async () => new Response(glb.slice().buffer as ArrayBuffer)) as unknown as typeof fetch;
    expect((await downloadGlb("https://assets.meshy.ai/a.glb", ok)).byteLength).toBe(glb.byteLength);
    await expect(downloadGlb("https://assets.meshy.ai/a.glb", reply("no es un modelo de verdad"))).rejects.toThrow("no es un modelo GLB");
    const big = vi.fn(async () => new Response("x", { headers: { "content-length": "99999999" } })) as unknown as typeof fetch;
    await expect(downloadGlb("https://assets.meshy.ai/a.glb", big)).rejects.toThrow("30 MB");
  });
  it("saldo", async () => { expect(await getBalance(reply({ balance: 100 }))).toBe(100); expect(await getBalance(reply({}, 401))).toBeNull(); });
});

describe("archivo GLB", () => {
  it.each(["dorado", "carey", "negro"] as const)("el marco de prueba %s es válido", (t) => { const i = inspectGlb(sampleFrameGlb(t)); expect(i.triangles).toBeGreaterThan(5000); expect(i.materials).toBe(4); });
  it("rechaza archivos cortados, vacíos o con piezas afuera", () => {
    const g = sampleFrameGlb();
    expect(() => inspectGlb(g.slice(0, g.length - 10))).toThrow("incompleto"); expect(() => inspectGlb(new Uint8Array(40))).toThrow("no es un modelo");
    const json = new TextEncoder().encode(JSON.stringify({ images: [{ uri: "textura.png" }], pad: "" }).padEnd(48)), out = new Uint8Array(20 + json.length), v = new DataView(out.buffer);
    v.setUint32(0, 0x46546c67, true); v.setUint32(4, 2, true); v.setUint32(8, out.length, true); v.setUint32(12, json.length, true); v.setUint32(16, 0x4e4f534a, true); out.set(json, 20);
    expect(() => inspectGlb(out)).toThrow("archivos externos");
  });
});

describe("revisión de fotos", () => {
  const W = 200, H = 150;
  const make = (f: (x: number, y: number) => number) => { const d = new Uint8ClampedArray(W * H * 4); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4; d[i] = d[i + 1] = d[i + 2] = f(x, y); d[i + 3] = 255; } return { width: W, height: H, data: d }; };
  const ring = (soft: number) => (x: number, y: number) => { const d = Math.abs(Math.hypot(x - 100, y - 75) - 45); return 245 - 210 * Math.max(0, Math.min(1, (6 - d) / soft + 0.5)); };
  const size = { width: 3000, height: 2250 };
  it("acepta un marco nítido sobre blanco", () => expect(checkPhoto(size, make(ring(1)))).toMatchObject({ ok: true, problems: [] }));
  it("detecta borrosa, chica, oscura y con fondo", () => {
    expect(checkPhoto(size, make(ring(24))).problems.join()).toContain("borrosa");
    expect(checkPhoto({ width: 640, height: 480 }, make(ring(1))).problems.join()).toContain("chica");
    expect(checkPhoto(size, make((x, y) => ring(1)(x, y) * 0.25)).problems.join()).toContain("oscura");
    expect(checkPhoto(size, make((x, y) => (((x >> 3) + (y >> 3)) % 2 ? 230 : 60))).problems.join()).toContain("fondo");
  });
});
