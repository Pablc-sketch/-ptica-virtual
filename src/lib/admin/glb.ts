export const GLB_MAX_BYTES = 30 * 1024 * 1024;
/** Sobre esto, el modelo tarda demasiado en abrir con datos móviles. */
export const GLB_HEAVY_BYTES = 8 * 1024 * 1024;
export type GlbInfo = { bytes: number; triangles: number; materials: number; textures: number };

/** Valida la estructura de un GLB 2.0 y resume su contenido. Lanza un error si no es un archivo usable. */
export function inspectGlb(data: Uint8Array): GlbInfo {
  const v = new DataView(data.buffer, data.byteOffset, data.byteLength);
  if (data.byteLength < 20 || v.getUint32(0, true) !== 0x46546c67) throw new Error("El archivo no es un modelo GLB.");
  if (v.getUint32(4, true) !== 2) throw new Error("El modelo debe ser GLB versión 2.");
  if (v.getUint32(8, true) !== data.byteLength) throw new Error("El modelo está incompleto. Descárgalo otra vez.");
  const len = v.getUint32(12, true);
  if (v.getUint32(16, true) !== 0x4e4f534a || 20 + len > data.byteLength) throw new Error("El modelo está dañado.");
  let g: { meshes?: { primitives?: { indices?: number; mode?: number; attributes?: { POSITION?: number } }[] }[]; accessors?: { count?: number }[]; materials?: unknown[]; textures?: unknown[]; images?: { uri?: string }[]; buffers?: { uri?: string }[] };
  try { g = JSON.parse(new TextDecoder().decode(data.subarray(20, 20 + len))); } catch { throw new Error("El modelo está dañado."); }
  if ([...(g.images ?? []), ...(g.buffers ?? [])].some((x) => x.uri && !x.uri.startsWith("data:"))) throw new Error("Al modelo le faltan archivos externos. Expórtalo como un solo GLB.");
  let triangles = 0;
  for (const m of g.meshes ?? []) for (const p of m.primitives ?? []) {
    if ((p.mode ?? 4) !== 4) continue;
    const a = p.indices ?? p.attributes?.POSITION;
    triangles += Math.floor((a === undefined ? 0 : g.accessors?.[a]?.count ?? 0) / 3);
  }
  if (!triangles) throw new Error("El modelo no tiene figura que mostrar.");
  return { bytes: data.byteLength, triangles, materials: g.materials?.length ?? 0, textures: g.textures?.length ?? 0 };
}
export const megabytes = (b: number) => `${(b / 1024 / 1024).toLocaleString("es-CL", { maximumFractionDigits: 1 })} MB`;
