// Marco genérico hecho con código, SOLO para probar el visor en la versión de ejemplo. No representa ningún producto.
type V = [number, number, number];
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: V): V => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
type Mesh = { pos: number[]; nor: number[]; idx: number[]; material: number };

function tube(path: V[], radius: number | ((t: number) => number), closed: boolean, material: number, sides = 14, flat = 1): Mesh {
  const m: Mesh = { pos: [], nor: [], idx: [], material }, n = path.length;
  let ref: V = [0, 0, 1];
  path.forEach((p, i) => {
    const a = path[closed ? (i - 1 + n) % n : Math.max(0, i - 1)], b = path[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
    const t = norm(sub(b, a));
    if (Math.abs(t[0] * ref[0] + t[1] * ref[1] + t[2] * ref[2]) > 0.95) ref = [0, 1, 0];
    const u = norm(cross(ref, t)), v = norm(cross(t, u)), r = typeof radius === "number" ? radius : radius(i / (n - 1));
    for (let s = 0; s < sides; s++) {
      const c = Math.cos((s / sides) * 2 * Math.PI), d = Math.sin((s / sides) * 2 * Math.PI) * flat;
      const o: V = [u[0] * c + v[0] * d, u[1] * c + v[1] * d, u[2] * c + v[2] * d];
      m.pos.push(p[0] + o[0] * r, p[1] + o[1] * r, p[2] + o[2] * r); m.nor.push(...norm(o));
    }
  });
  const rings = closed ? n : n - 1;
  for (let i = 0; i < rings; i++) for (let s = 0; s < sides; s++) {
    const a = i * sides + s, b = i * sides + ((s + 1) % sides), c = ((i + 1) % n) * sides + s, d = ((i + 1) % n) * sides + ((s + 1) % sides);
    m.idx.push(a, b, c, b, d, c);
  }
  return m;
}
const rim = (cx: number, side: number): V[] => Array.from({ length: 96 }, (_, i) => {
  const a = (i / 96) * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a), e = 2 / 2.6;
  const x = Math.sign(c) * Math.abs(c) ** e * 25, y = Math.sign(s) * Math.abs(s) ** e * 21 + side * x * 0.05;
  return [cx + x, y, -(((cx + x) / 66) ** 2) * 6];
});
function lens(path: V[]): Mesh {
  const m: Mesh = { pos: [], nor: [], idx: [], material: 1 }, n = path.length, R = 8;
  const c = path.reduce<V>((a, p) => [a[0] + p[0] / n, a[1] + p[1] / n, a[2] + p[2] / n], [0, 0, 0]);
  for (let r = 0; r <= R; r++) for (let i = 0; i < n; i++) {
    const t = r / R, p = path[i], dome = (1 - t * t) * 2.2;
    m.pos.push(c[0] + (p[0] - c[0]) * t, c[1] + (p[1] - c[1]) * t, c[2] + (p[2] - c[2]) * t + dome);
    m.nor.push(...norm([(p[0] - c[0]) * t * 0.008, (p[1] - c[1]) * t * 0.008, 1]));
  }
  for (let r = 0; r < R; r++) for (let i = 0; i < n; i++) { const a = r * n + i, b = r * n + ((i + 1) % n); m.idx.push(a, a + n, b, b, a + n, b + n); }
  return m;
}
const TONES = {
  dorado: { frame: [0.83, 0.6, 0.27, 1], metal: 1, rough: 0.24, lens: [0.42, 0.3, 0.16, 0.62], tip: [0.16, 0.09, 0.05, 1] },
  carey: { frame: [0.24, 0.1, 0.035, 1], metal: 0, rough: 0.22, lens: [0.2, 0.17, 0.14, 0.62], tip: [0.24, 0.1, 0.035, 1] },
  negro: { frame: [0.02, 0.02, 0.022, 1], metal: 0, rough: 0.2, lens: [0.75, 0.85, 0.88, 0.16], tip: [0.02, 0.02, 0.022, 1] },
} as const;
export type Tone = keyof typeof TONES;
export const isTone = (v: string | null): v is Tone => v !== null && Object.hasOwn(TONES, v);

export function sampleFrameGlb(tone: Tone = "dorado"): Uint8Array {
  const t = TONES[tone], thick = t.metal ? 1.3 : 2.3, meshes: Mesh[] = [];
  for (const side of [-1, 1]) {
    const path = rim(side * 34, side);
    meshes.push(tube(path, thick, true, 0), lens(path));
    const x = side * 60, z0 = -5;
    const arm: V[] = Array.from({ length: 60 }, (_, i) => { const u = i / 59, z = z0 - u * 138, bend = Math.max(0, (u - 0.68) / 0.32); return [x + side * (Math.sin(u * Math.PI) * 4 + 3.5), 9 - bend ** 1.5 * 34, z + bend ** 2 * 10]; });
    arm.unshift([side * 57.5, 9, -4.6], [side * 61, 9, -4.2]);
    meshes.push(tube(arm.slice(0, 44), t.metal ? 1.1 : 2, false, 0, 12, 1.5), tube(arm.slice(43), (u) => (u === 1 ? 0.01 : 1) * ((t.metal ? 1.1 : 2) + Math.sin(Math.min(1, u * 1.4) * Math.PI * 0.6) * 1.1), false, 2, 12, 1.3));
    meshes.push(tube([[side * 9.5, -3, -1], [side * 8, -6, -5], [side * 7.4, -8, -7]], 0.55, false, 0, 8), tube(Array.from({ length: 17 }, (_, i): V => { const u = i / 16; return [side * (7.4 - Math.sin(u * Math.PI) * 0.5 + u * 0.3), -4.5 - u * 9, -7.4 - u * 1.2]; }), (u) => 0.02 + Math.sin(u * Math.PI) ** 0.55 * 2.1, false, 3, 16, 0.55));
  }
  meshes.push(tube(Array.from({ length: 20 }, (_, i) => { const u = i / 19 - 0.5; return [u * 19.5, 4 + (1 - (2 * u) ** 2) * 4, 0.4] as V; }), thick * 0.95, false, 0));

  // Todo en metros, centrado; +Z es el frente, como entrega Meshy.
  const views: object[] = [], acc: object[] = [], chunks: Uint8Array[] = [];
  let off = 0;
  const push = (a: Float32Array | Uint32Array, target: number) => { const b = new Uint8Array(a.buffer); views.push({ buffer: 0, byteOffset: off, byteLength: b.byteLength, target }); chunks.push(b); off += b.byteLength; return views.length - 1; };
  const byMaterial = [0, 1, 2, 3].map((material) => meshes.filter((m) => m.material === material));
  const primitives = byMaterial.map((list, material) => {
    const pos: number[] = [], nor: number[] = [], idx: number[] = [];
    for (const m of list) { const base = pos.length / 3; for (const v of m.pos) pos.push(v / 1000); for (const v of m.nor) nor.push(v); for (const v of m.idx) idx.push(v + base); }
    const lo = [0, 1, 2].map((k) => { let x = Infinity; for (let i = k; i < pos.length; i += 3) x = Math.min(x, Math.fround(pos[i])); return x; });
    const hi = [0, 1, 2].map((k) => { let x = -Infinity; for (let i = k; i < pos.length; i += 3) x = Math.max(x, Math.fround(pos[i])); return x; });
    acc.push({ bufferView: push(new Float32Array(pos), 34962), componentType: 5126, count: pos.length / 3, type: "VEC3", min: lo, max: hi });
    acc.push({ bufferView: push(new Float32Array(nor), 34962), componentType: 5126, count: nor.length / 3, type: "VEC3" });
    acc.push({ bufferView: push(new Uint32Array(idx), 34963), componentType: 5125, count: idx.length, type: "SCALAR" });
    const at = material * 3;
    return { attributes: { POSITION: at, NORMAL: at + 1 }, indices: at + 2, material };
  });
  const json = new TextEncoder().encode(JSON.stringify({
    asset: { version: "2.0", generator: "Optica Global, marco generico de prueba" }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0, name: "marco-de-prueba" }], meshes: [{ primitives }],
    materials: [
      { name: "marco", pbrMetallicRoughness: { baseColorFactor: t.frame, metallicFactor: t.metal, roughnessFactor: t.rough } },
      { name: "cristal", alphaMode: "BLEND", doubleSided: true, pbrMetallicRoughness: { baseColorFactor: t.lens, metallicFactor: 0, roughnessFactor: 0.06 } },
      { name: "terminal", pbrMetallicRoughness: { baseColorFactor: t.tip, metallicFactor: 0, roughnessFactor: 0.3 } },
      { name: "plaqueta", alphaMode: "BLEND", pbrMetallicRoughness: { baseColorFactor: [0.95, 0.95, 0.93, 0.55], metallicFactor: 0, roughnessFactor: 0.3 } },
    ],
    accessors: acc, bufferViews: views, buffers: [{ byteLength: off }],
  }));
  const pad = (4 - (json.length % 4)) % 4, total = 28 + json.length + pad + off, out = new Uint8Array(total), dv = new DataView(out.buffer);
  dv.setUint32(0, 0x46546c67, true); dv.setUint32(4, 2, true); dv.setUint32(8, total, true);
  dv.setUint32(12, json.length + pad, true); dv.setUint32(16, 0x4e4f534a, true); out.set(json, 20); out.fill(0x20, 20 + json.length, 20 + json.length + pad);
  let at = 20 + json.length + pad;
  dv.setUint32(at, off, true); dv.setUint32(at + 4, 0x004e4942, true); at += 8;
  for (const c of chunks) { out.set(c, at); at += c.byteLength; }
  return out;
}
