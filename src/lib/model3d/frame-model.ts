export type V3 = [number, number, number];
/** Modelo 3D de un marco y color. Metros, Y arriba, el frente mira a +Z, X positivo = izquierda de quien lo usa. */
export type FrameModel = {
  productId: string; variantId: string | null;
  glbUrl: string; posterUrl: string | null; sizeBytes: number;
  status: "borrador" | "aprobado";
  /** comprobado = medidas y forma revisadas contra el marco físico. */
  accuracy: "referencial" | "comprobado";
  origin: "blender" | "archivo" | "fotos"; credit: string | null;
  mm: FrameMm;
  /** Medidas o partes que no salieron de una medición ni de una foto. */
  assumed: string[];
  anchors: Anchors;
  fit: { offset: V3; rotationDeg: V3; scale: number };
  /** Giro ya renderizado: `count` imágenes en `path` con {n} = 00, 01, 02… */
  /** Imágenes de estudio renderizadas: tres cuartos, frente y lado. */
  stills?: string[];
  spin?: { path: string; count: number } | null;
};
export type FrameMm = { frameWidth: number; lensWidth: number; lensHeight: number; bridge: number; temple: number };
export type Anchors = { bridge: V3; hingeL: V3; hingeR: V3; earL: V3; earR: V3 };
export const NO_FIT: FrameModel["fit"] = { offset: [0, 0, 0], rotationDeg: [0, 0, 0], scale: 1 };

/** Rangos de un marco de adulto o niño, en milímetros. Fuera de esto casi siempre es un error de escala o de tipeo. */
export const MM_RANGE: Record<keyof FrameMm, [number, number]> = { frameWidth: [100, 165], lensWidth: [35, 70], lensHeight: [18, 65], bridge: [10, 28], temple: [105, 165] };
export const MM_LABEL: Record<keyof FrameMm, string> = { frameWidth: "Ancho total", lensWidth: "Calibre", lensHeight: "Alto de la mica", bridge: "Puente", temple: "Varilla" };

export function checkMm(mm: FrameMm): string[] {
  const out: string[] = [];
  for (const k of Object.keys(MM_RANGE) as (keyof FrameMm)[]) {
    const [lo, hi] = MM_RANGE[k], v = mm[k];
    if (!Number.isFinite(v) || v < lo || v > hi) out.push(`${MM_LABEL[k]} debe estar entre ${lo} y ${hi} mm.`);
  }
  if (!out.length && mm.frameWidth < 2 * mm.lensWidth + mm.bridge) out.push("El ancho total no puede ser menor que dos calibres más el puente.");
  return out;
}
const v3 = (v: unknown): v is V3 => Array.isArray(v) && v.length === 3 && v.every((n) => typeof n === "number" && Number.isFinite(n) && Math.abs(n) < 1);
/** El marco se acepta solo si calza con sus medidas: bisagras a los lados, orejas detrás, todo simétrico y en metros. */
export function checkAnchors(a: Anchors, mm: FrameMm): string[] {
  if (![a?.bridge, a?.hingeL, a?.hingeR, a?.earL, a?.earR].every(v3)) return ["Faltan puntos de anclaje o no están en metros."];
  const out: string[] = [], gap = (a.hingeL[0] - a.hingeR[0]) * 1000;
  if (gap <= 0) out.push("Las bisagras están cambiadas: la izquierda de quien lo usa va en X positivo.");
  else if (gap < mm.frameWidth * 0.8 || gap > mm.frameWidth * 1.08) out.push("La distancia entre bisagras no calza con el ancho total.");
  if (a.earL[2] >= a.hingeL[2] || a.earR[2] >= a.hingeR[2]) out.push("El apoyo de las orejas debe quedar detrás de las bisagras.");
  if (Math.abs(a.hingeL[0] + a.hingeR[0]) > 0.004 || Math.abs(a.earL[0] + a.earR[0]) > 0.006) out.push("El modelo no está centrado en el puente.");
  return out;
}
const URL_OK = /^(\/models\/|\/api\/admin\/|https:\/\/)[^\s]+$/;
export function parseFrameModel(raw: unknown): FrameModel | null {
  const m = raw as FrameModel;
  if (!m || typeof m !== "object" || typeof m.productId !== "string" || !URL_OK.test(m.glbUrl ?? "")) return null;
  if (!["borrador", "aprobado"].includes(m.status) || !["referencial", "comprobado"].includes(m.accuracy) || !["blender", "archivo", "fotos"].includes(m.origin)) return null;
  if (!m.mm || checkMm(m.mm).length || checkAnchors(m.anchors, m.mm).length || !Array.isArray(m.assumed)) return null;
  const f = m.fit ?? NO_FIT;
  if (!v3(f.offset) || !Array.isArray(f.rotationDeg) || !(f.scale > 0.5 && f.scale < 2)) return null;
  const spin = m.spin && Number.isInteger(m.spin.count) && m.spin.count >= 12 && m.spin.count <= 72 && m.spin.path.includes("{n}") && URL_OK.test(m.spin.path) ? m.spin : null;
  const stills = Array.isArray(m.stills) ? m.stills.filter((u) => typeof u === "string" && URL_OK.test(u)) : [];
  return { ...m, stills, variantId: m.variantId ?? null, posterUrl: m.posterUrl ?? null, credit: m.credit ?? null, fit: f, spin };
}
export const spinUrls = (s: NonNullable<FrameModel["spin"]>) => Array.from({ length: s.count }, (_, i) => s.path.replace("{n}", String(i).padStart(2, "0")));
/** Con más de un color, cada uno trae su propio modelo. Nunca se muestra el de otro color. */
export const pickModel = (models: FrameModel[], variantId: string | null) => models.find((m) => m.variantId === variantId && m.status === "aprobado") ?? null;
export const canShow = (m: FrameModel | null) => !!m && m.status === "aprobado";
/** El probador pide además forma y medidas revisadas con el marco en la mano. */
export const canTryOn = (m: FrameModel | null) => canShow(m) && m!.accuracy === "comprobado";
