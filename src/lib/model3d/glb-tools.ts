import { checkAnchors, checkMm, MM_LABEL, NO_FIT, type Anchors, type FrameMm, type FrameModel, type V3 } from "./frame-model";

// Herramientas para archivos GLB sin librerías: medir, llevar al tamaño real y aligerar texturas. Se usan en el navegador y en el servidor.
type Node = { children?: number[]; mesh?: number; matrix?: number[]; translation?: number[]; rotation?: number[]; scale?: number[]; name?: string };
type View = { buffer: number; byteOffset?: number; byteLength: number; extensions?: Record<string, unknown> };
export type Gltf = {
  scene?: number; scenes?: { nodes?: number[] }[]; nodes?: Node[]; meshes?: { primitives: { attributes: Record<string, number> }[] }[];
  accessors?: { min?: number[]; max?: number[] }[]; bufferViews?: View[]; buffers?: { byteLength: number; uri?: string }[]; images?: { uri?: string; bufferView?: number; mimeType?: string }[]; extensionsUsed?: string[];
};
const JSON_CHUNK = 0x4e4f534a, BIN_CHUNK = 0x004e4942;
export function readGlb(data: Uint8Array): { json: Gltf; bin: Uint8Array } {
  const v = new DataView(data.buffer, data.byteOffset, data.byteLength), len = v.getUint32(12, true), json = JSON.parse(new TextDecoder().decode(data.subarray(20, 20 + len))) as Gltf, at = 20 + len;
  const bin = at + 8 <= data.byteLength && v.getUint32(at + 4, true) === BIN_CHUNK ? data.subarray(at + 8, at + 8 + v.getUint32(at, true)) : new Uint8Array(0);
  return { json, bin };
}
export function writeGlb(json: Gltf, bin: Uint8Array): Uint8Array<ArrayBuffer> {
  const text = new TextEncoder().encode(JSON.stringify(json)), a = text.length + ((4 - (text.length % 4)) % 4), b = bin.length + ((4 - (bin.length % 4)) % 4), total = 20 + a + (b ? 8 + b : 0);
  const out = new Uint8Array(total), v = new DataView(out.buffer);
  v.setUint32(0, 0x46546c67, true); v.setUint32(4, 2, true); v.setUint32(8, total, true); v.setUint32(12, a, true); v.setUint32(16, JSON_CHUNK, true);
  out.fill(0x20, 20, 20 + a); out.set(text, 20);
  if (b) { v.setUint32(20 + a, b, true); v.setUint32(24 + a, BIN_CHUNK, true); out.set(bin, 28 + a); }
  return out;
}

const mul = (a: number[], b: number[]) => Array.from({ length: 16 }, (_, i) => { const c = Math.floor(i / 4), r = i % 4; return a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; });
const ID = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
function local(n: Node): number[] {
  if (n.matrix) return n.matrix;
  const [x, y, z, w] = n.rotation ?? [0, 0, 0, 1], [sx, sy, sz] = n.scale ?? [1, 1, 1], [tx, ty, tz] = n.translation ?? [0, 0, 0];
  return [(1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0, 2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0, 2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0, tx, ty, tz, 1];
}
/** Caja que ocupa el modelo ya armado, en metros. */
export function glbBounds(g: Gltf): { min: V3; max: V3 } {
  const min: V3 = [Infinity, Infinity, Infinity], max: V3 = [-Infinity, -Infinity, -Infinity];
  const walk = (i: number, parent: number[], depth: number) => {
    const n = g.nodes?.[i];
    if (!n || depth > 32) return;
    const m = mul(parent, local(n));
    for (const p of n.mesh === undefined ? [] : g.meshes?.[n.mesh]?.primitives ?? []) {
      const a = g.accessors?.[p.attributes.POSITION];
      if (!a?.min || !a.max) continue;
      for (let c = 0; c < 8; c++) {
        const q = [c & 1 ? a.max[0] : a.min[0], c & 2 ? a.max[1] : a.min[1], c & 4 ? a.max[2] : a.min[2]];
        for (let k = 0; k < 3; k++) { const v = m[k] * q[0] + m[4 + k] * q[1] + m[8 + k] * q[2] + m[12 + k]; min[k] = Math.min(min[k], v); max[k] = Math.max(max[k], v); }
      }
    }
    for (const c of n.children ?? []) walk(c, m, depth + 1);
  };
  for (const r of g.scenes?.[g.scene ?? 0]?.nodes ?? []) walk(r, ID, 0);
  if (!Number.isFinite(min[0])) throw new Error("El modelo no trae el tamaño de sus piezas. Expórtalo otra vez.");
  return { min, max };
}
/** Diferencia aceptada entre el ancho del archivo y el medido. */
export const WIDTH_TOLERANCE = 0.03;
export function widthGap(g: Gltf, mm: FrameMm): number { const b = glbBounds(g); return (b.max[0] - b.min[0]) / (mm.frameWidth / 1000) - 1; }
/** Lleva el modelo al ancho medido y lo centra: X al medio, el frente en Z = 0. No toca la forma. */
export function toRealSize(g: Gltf, mm: FrameMm): Gltf {
  const b = glbBounds(g), w = b.max[0] - b.min[0];
  if (!(w > 0)) throw new Error("El modelo no tiene ancho.");
  const k = mm.frameWidth / 1000 / w, out = structuredClone(g), scene = out.scenes![out.scene ?? 0], nodes = (out.nodes ??= []);
  // El alto no se centra con la caja: las varillas bajan y la correrían. Se conserva el cero que trae el archivo.
  nodes.push({ name: "tamano-real", children: scene.nodes ?? [], scale: [k, k, k], translation: [-((b.max[0] + b.min[0]) / 2) * k, 0, -b.max[2] * k] });
  scene.nodes = [nodes.length - 1];
  return out;
}

export type Encode = (bytes: Uint8Array, mime: string) => Promise<{ bytes: Uint8Array; mime: string } | null>;
/** Vuelve a codificar las texturas y rearma el archivo. Deja igual lo que no baja de peso. */
export async function lighten(data: Uint8Array, encode: Encode): Promise<{ data: Uint8Array<ArrayBuffer>; changed: number }> {
  const { json, bin } = readGlb(data), views = json.bufferViews ?? [];
  // Con piezas ya comprimidas (meshopt) o más de un búfer no se rearma: podría dañarlo.
  if (!json.images?.length || (json.buffers?.length ?? 0) !== 1 || json.buffers![0].uri || views.some((v) => v.buffer !== 0 || v.extensions)) return { data: new Uint8Array(data), changed: 0 };
  const swap = new Map<number, Uint8Array>();
  const used = new Map<number, number>(); for (const i of json.images) if (i.bufferView !== undefined) used.set(i.bufferView, (used.get(i.bufferView) ?? 0) + 1);
  for (const img of json.images) {
    if (img.bufferView === undefined || used.get(img.bufferView)! > 1 || !["image/png", "image/jpeg"].includes(img.mimeType ?? "")) continue;
    const v = views[img.bufferView], raw = bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength), r = await encode(raw, img.mimeType!);
    if (r && r.bytes.length < raw.length * 0.95) { swap.set(img.bufferView, r.bytes); img.mimeType = r.mime; }
  }
  if (!swap.size) return { data: new Uint8Array(data), changed: 0 };
  const parts: [number, Uint8Array][] = []; let at = 0;
  views.forEach((v, i) => { const b = swap.get(i) ?? bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength); parts.push([at, b]); v.byteOffset = at; v.byteLength = b.length; at += b.length + ((4 - (b.length % 4)) % 4); });
  const packed = new Uint8Array(at); for (const [o, b] of parts) packed.set(b, o);
  json.buffers![0].byteLength = at;
  return { data: writeGlb(json, packed), changed: swap.size };
}

export type FrameSheet = Pick<FrameModel, "variantId" | "status" | "accuracy" | "origin" | "credit" | "mm" | "assumed" | "anchors" | "fit">;
export const ANCHORS_GUESSED = "Puntos de apoyo calculados desde las medidas, no desde el modelo";
export const MM_UNCHECKED = "Medidas sin comprobar con el marco en la mano";
/** Bisagras y orejas según las medidas, con las proporciones del Riviera. Sirve para empezar; siempre queda marcado como supuesto. */
export function guessAnchors(mm: FrameMm): Anchors {
  const h = (mm.frameWidth / 2000) * 0.9646, e = (mm.frameWidth / 2000) * 0.953, r = (n: number) => Math.round(n * 1e5) / 1e5, ear = -0.0106 - 0.0918 * (mm.temple / 144);
  return { bridge: [0, 0, 0], hingeL: [r(h), 0.0112, -0.0106], hingeR: [r(-h), 0.0112, -0.0106], earL: [r(e), 0.0043, r(ear)], earR: [r(-e), 0.0043, r(ear)] };
}
/** Lee la ficha que acompaña al modelo. Lanza un error con lo que hay que corregir. */
export function parseSheet(raw: unknown): FrameSheet {
  const s = raw as Partial<FrameSheet> | null;
  if (!s || typeof s !== "object" || !s.mm || !s.anchors) throw new Error("La ficha no trae medidas y puntos de apoyo.");
  const mm = Object.fromEntries((Object.keys(MM_LABEL) as (keyof FrameMm)[]).map((k) => [k, Number(s.mm![k])])) as FrameMm, a = s.anchors;
  const problems = [...checkMm(mm), ...checkAnchors(a, mm)];
  if (problems.length) throw new Error(problems[0]);
  const text = (v: unknown, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : "");
  return {
    variantId: typeof s.variantId === "string" && /^[0-9a-f-]{36}$/i.test(s.variantId) ? s.variantId : null, status: "borrador", accuracy: "referencial",
    origin: s.origin === "blender" || s.origin === "fotos" ? s.origin : "archivo", credit: text(s.credit, 80) || null, mm,
    assumed: (Array.isArray(s.assumed) ? s.assumed : []).map((x) => text(x, 160)).filter(Boolean).slice(0, 20),
    anchors: { bridge: a.bridge, hingeL: a.hingeL, hingeR: a.hingeR, earL: a.earL, earR: a.earR }, fit: NO_FIT,
  };
}
