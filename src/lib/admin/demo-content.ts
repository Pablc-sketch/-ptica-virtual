import { gunzipSync, gzipSync } from "node:zlib";
import { parseContent, type ContentState, type ContentVersion, type SiteContent } from "./content";
import type { Role } from "./roles";
import type { AuditEntry } from "./audit";
import type { EventCount, EventKind } from "./funnel";
import type { ProductSeo } from "./types";
import { addDays, dayKey } from "./dates";

// Lo que se edita en Portada, Equipo y Google dentro de la versión de prueba. Va comprimido en su propia cookie, por un día.
export const CONTENT_COOKIE = "panel-portada";
const MAX = 3600;
const scene = (file: string, alt: string, focal: [number, number] = [50, 50]) => ({ src: `/products/${file}.webp`, alt, focal, staged: true });

export const DEMO_CONTENT: SiteContent = {
  announcement: null,
  hero: {
    title: "Elige bien. Los vas a usar todos los días.", text: "Marco y cristales con tu receta, desde {precio}.", cta: { label: "Ver los marcos", href: "/marcos" }, secondary: { label: "Probármelos", href: "/probador" }, autoplayMs: 6500,
    slides: [
      { id: "riviera", productSlug: "cat-eye-ambar", color: null, word: "Riviera", tone: "salvia", visible: true },
      { id: "sicilia", productSlug: "sol-sicilia", color: "Dorado con verde", word: "Sicilia", tone: "rosado", visible: true },
      { id: "manhattan", productSlug: "optico-manhattan", color: "Negro con plateado", word: "Manhattan", tone: "miel", visible: true },
    ],
  },
  sections: (["hero", "novedades", "materiales", "colecciones", "probador", "cristales", "pasos"] as const).map((id) => ({ id, visible: true })),
  showcase: { title: "Míralos de cerca", tiles: [
    { productSlug: "cat-eye-ambar", color: null, size: "escena", media: scene("riviera-ambiente", "Marco Riviera sobre piedra clara, con sol de lado", [50, 60]) },
    { productSlug: "optico-bauhaus", color: "Dorado rosa", size: "marco", media: null }, { productSlug: "optico-oslo", color: "Lila translúcido", size: "marco", media: null },
    { productSlug: "cat-eye-mosaico", color: null, size: "escena", media: scene("brera-angulo", "Marco Brera de lado, sobre fondo azul") },
  ] },
  closeup: { title: "Un marco, tres ánimos", text: "Perla cambia completo con el color. Tócalos y míralo de cerca.", productSlug: "optico-perla" },
  collections: [
    { slug: "ojo-de-gato", title: "Ojo de gato", text: "Punta hacia arriba. Levantan la mirada.", href: "/colecciones/ojo-de-gato", cover: scene("riviera-cerrado", "Marco Riviera cerrado sobre madera clara"), productSlugs: ["cat-eye-ambar", "cat-eye-mosaico", "optico-perla"], visible: true },
    { slug: "metal-fino", title: "Metal fino", text: "Finos y sobrios. Van a la pega y a todo lo demás.", href: "/colecciones/metal-fino", cover: scene("ctx-optico-bauhaus-1", "Marco Bauhaus sobre un cuaderno, con luz de ventana", [68, 48]), productSlugs: ["optico-bauhaus", "optico-kensington", "optico-manhattan"], visible: true },
  ],
};

type Saved = { p: SiteContent | null; d: SiteContent | null; h: SiteContent[]; n: number; t: number; roles: Record<string, Role>; seo: Record<string, Omit<ProductSeo, "productId">>; log: [number, string, string][] };
const EMPTY: Saved = { p: null, d: null, h: [], n: 1, t: 0, roles: {}, seo: {}, log: [] };
export function readSaved(raw: string | undefined): Saved {
  if (!raw) return structuredClone(EMPTY);
  try {
    const v = JSON.parse(gunzipSync(Buffer.from(raw, "base64url"), { maxOutputLength: 400_000 }).toString("utf8")) as Saved;
    return { ...structuredClone(EMPTY), ...v, p: parseContent(v.p), d: parseContent(v.d), h: (v.h ?? []).flatMap((x) => parseContent(x) ?? []) };
  } catch { return structuredClone(EMPTY); }
}
/** Suelta primero las versiones más antiguas. null si ni así cabe. */
export function writeSaved(s: Saved): string | null {
  const x = { ...s, h: [...s.h], log: s.log.slice(-12) };
  for (;;) { const out = gzipSync(JSON.stringify(x), { level: 9 }).toString("base64url"); if (out.length <= MAX) return out; if (x.h.length) x.h.pop(); else if (x.log.length > 1) x.log.shift(); else return null; }
}
export function contentState(s: Saved, now: Date): ContentState {
  const at = (days: number) => new Date(now.getTime() - days * 86_400_000).toISOString(), t = s.t ? new Date(s.t).toISOString() : at(0);
  const v = (id: number, status: ContentVersion["status"], body: SiteContent, when: string): ContentVersion => ({ id, status, body, createdAt: when, publishedAt: status === "borrador" ? null : when, by: "Administrador de ejemplo" });
  return { published: v(s.n, "publicado", s.p ?? DEMO_CONTENT, s.p ? t : at(6)), draft: s.d ? v(s.n + 1, "borrador", s.d, t) : null, history: s.h.map((b, i) => v(s.n - 1 - i, "anterior", b, i === s.h.length - 1 ? at(6) : t)) };
}
export type { Saved };
export const demoAudit = (s: Saved, now: Date): AuditEntry[] => [
  ...s.log.map(([t, table, subject], i): AuditEntry => ({ id: 100 + i, at: new Date(t).toISOString(), who: "Administrador de ejemplo", table, action: "cambia", subject, changes: [] })),
  { id: 3, at: new Date(now.getTime() - 26 * 3_600_000).toISOString(), who: "Administrador de ejemplo", table: "products", action: "cambia" as const, subject: "Oslo", changes: [{ field: "pair_base_price_clp", from: "27000", to: "28000" }] },
  { id: 2, at: new Date(now.getTime() - 50 * 3_600_000).toISOString(), who: "Administrador de ejemplo", table: "store_settings", action: "cambia" as const, subject: "Costos y topes", changes: [{ field: "cost_shipping", from: "4500", to: "4600" }] },
].sort((a, b) => b.at.localeCompare(a.at));

/** Visitas inventadas, coherentes entre sí: cada paso es una parte del anterior. */
export function demoEvents(now: Date): EventCount[] {
  const out: EventCount[] = [], today = dayKey(now);
  for (let d = 0; d < 400; d++) {
    const day = addDays(today, -d), wave = 1 + 0.35 * Math.sin(d / 3.2) + 0.2 * Math.cos(d / 11), visits = Math.max(6, Math.round((46 - d / 14) * wave));
    const add = (kind: EventKind, share: number) => out.push({ day, kind, productId: null, people: Math.round(visits * share) });
    add("visita", 1); add("ficha", 0.58); add("probador", 0.17); add("carrito", 0.11); add("pago", 0.062);
  }
  return out;
}
