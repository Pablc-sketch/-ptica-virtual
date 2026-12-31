import { cartKey, pairKey } from "./pricing";
import type { CartItem, LensTreatment, RxLimits, RxValue } from "./types";

// La receta de cada par. Viaja una vez, del formulario a la base: no va al carrito, a la dirección, a una cookie ni a un registro.
export const RX_CONSENT_VERSION = "2026-12-30";
export const RX_FILE_MAX = 3 * 1024 * 1024, RX_FILES_MAX = 4 * 1024 * 1024; // por archivo y por compra
/** Los mismos valores con que parte la base (store_settings): 4,00 y 2,00 es hasta donde el precio de Lentia coincide con el de la tienda. */
export const DEFAULT_RX_LIMITS: RxLimits = { basico: null, antirreflejo: { sph: 4, cyl: 2 }, "filtro-azul": { sph: 4, cyl: 2 } };

export type RxReason = "foto" | "cuenta" | "prisma" | "sin_adicion" | "sin_limite" | "fuera";
/** Por qué no se puede cobrar al precio publicado. null: cabe. Misma regla que private.rx_reason(): la base decide y esto adelanta el aviso. */
export function rxReason(lens: LensTreatment, use: "lejos" | "cerca", v: RxValue, limits: RxLimits): RxReason | null {
  if (v.source !== "escrita") return v.source;
  if (v.prism) return "prisma";
  if (use === "cerca" && (v.od_add === null || v.oi_add === null)) return "sin_adicion";
  const max = limits[lens];
  if (!max) return "sin_limite";
  for (const [s, c, add] of [[v.od_sph, v.od_cyl, v.od_add], [v.oi_sph, v.oi_cyl, v.oi_add]] as const) {
    const sph = s + (use === "cerca" ? add ?? 0 : 0), cyl = c ?? 0;
    // +4,00 +2,00 y +6,00 −2,00 son el mismo cristal: se prueban las dos formas de escribirlo.
    if (Math.abs(sph) > max.sph || Math.abs(cyl) > max.cyl || (cyl > 0 && Math.abs(sph + cyl) > max.sph)) return "fuera";
  }
  return null;
}
export const RX_REASON_TEXT: Record<RxReason, string> = {
  foto: "Leemos la foto y te confirmamos el precio.", cuenta: "Leemos tu receta y te confirmamos el precio.", prisma: "Los cristales con prisma se cotizan aparte.",
  sin_adicion: "Para ver de cerca nos falta la adición (ADD). La revisamos contigo.", sin_limite: "Este cristal lo cotizamos con tu graduación.", fuera: "Tu graduación necesita otro cristal, y puede costar más.",
};

const num = (v: unknown, lo: number, hi: number, step = 0.25): number | null | undefined =>
  v === null || v === undefined || v === "" ? null : typeof v === "number" && v >= lo && v <= hi && Number.isInteger(v / step) ? v : undefined;
/** Lee una graduación que llega del navegador. null si falta algo o hay un valor imposible. */
export function parsePowers(raw: unknown): Extract<RxValue, { source: "escrita" }> | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const v = { od_sph: num(r.od_sph, -30, 30), od_cyl: num(r.od_cyl, -12, 12), od_axis: num(r.od_axis, 0, 180, 1), od_add: num(r.od_add, 0.25, 4), oi_sph: num(r.oi_sph, -30, 30), oi_cyl: num(r.oi_cyl, -12, 12), oi_axis: num(r.oi_axis, 0, 180, 1), oi_add: num(r.oi_add, 0.25, 4), pd: num(r.pd, 40, 80, 0.5) };
  if (Object.values(v).includes(undefined) || v.od_sph == null || v.oi_sph == null || (v.od_cyl && v.od_axis === null) || (v.oi_cyl && v.oi_axis === null)) return null;
  return { source: "escrita", ...(v as { od_sph: number; oi_sph: number; od_cyl: number | null; oi_cyl: number | null; od_axis: number | null; oi_axis: number | null; od_add: number | null; oi_add: number | null; pd: number | null }), prism: r.prism === true };
}

export type RxLine = { key: string; position: number };
/** Recibe las líneas ya separadas por par con onePerRx(). */
export function rxLines(items: CartItem[]): RxLine[] {
  const seen = new Map<string, number>();
  return items.flatMap((i, n) => { if (i.lens.kind !== "receta") return []; const k = cartKey(i), copy = (seen.get(k) ?? 0) + 1; seen.set(k, copy); return [{ key: pairKey(k, copy), position: n + 1 }]; });
}
