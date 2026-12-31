import type { CatalogProduct } from "@/lib/catalog-types";
import type { Availability, CartItem, CheckoutExtras, LensChoice, LensTreatment, PricedCart, PricedLine } from "./types";

// Mismas reglas que create_checkout_order() en supabase/pendientes/04: la base decide y esto solo muestra. Todo en pesos enteros.
export const DEFAULT_EXTRAS: CheckoutExtras = { basico: 0, antirreflejo: 10000, "filtro-azul": 20000, "sin-aumento": 10000 };
export const MAX_LINES = 10, MAX_PER_LINE = 5, MAX_UNITS = 10;
export const stockKey = (productId: string, variantId: string | null) => `${productId}:${variantId ?? ""}`;

const TREATMENT: Record<LensTreatment, string> = { basico: "básico", antirreflejo: "antirreflejo", "filtro-azul": "filtro de luz azul" };
export function lensLabel(kind: LensChoice["kind"], treatment: LensTreatment | null, use: "lejos" | "cerca" | null): string {
  if (kind === "sol") return "Con sus cristales de sol";
  if (kind === "sin_aumento") return "Sin aumento, con filtro de luz azul";
  return `Con tu receta, para ${use === "cerca" ? "cerca" : "lejos"}, ${TREATMENT[treatment ?? "antirreflejo"]}`;
}
export const choiceLabel = (l: LensChoice) => lensLabel(l.kind, l.kind === "sol" ? null : l.treatment, l.kind === "receta" ? l.use : null);

export function unitPrice(p: Pick<CatalogProduct, "pairBasePriceClp" | "use">, lens: LensChoice, extras: CheckoutExtras): number | null {
  const base = p.pairBasePriceClp;
  if (base == null || !Number.isSafeInteger(base) || base <= 0) return null;
  if (p.use === "solar") return lens.kind === "sol" ? base : null;
  if (lens.kind === "sol") return null;
  return base + extras[lens.kind === "sin_aumento" ? "sin-aumento" : lens.treatment];
}

export function priceCart(items: CartItem[], products: CatalogProduct[], extras: CheckoutExtras, stock: Map<string, Availability>): PricedCart {
  const byId = new Map(products.map((p) => [p.id, p]));
  const lines = items.map((item): PricedLine => {
    const p = byId.get(item.productId), v = p?.variants?.find((x) => x.id === item.variantId);
    const unit = p ? unitPrice(p, item.lens, extras) : null, availability = stock.get(stockKey(item.productId, item.variantId)) ?? { state: "sin_dato", onHand: null };
    const wanted = items.filter((x) => x.productId === item.productId && x.variantId === item.variantId).reduce((n, x) => n + x.quantity, 0);
    const problem = !p || unit === null ? "Este marco ya no se vende en línea." : p.variants?.length && !v ? "Ese color ya no está disponible." : availability.state === "agotado" ? "Se agotó."
      : availability.onHand !== null && availability.onHand < wanted ? `Quedan ${availability.onHand}.` : null;
    return { key: cartKey(item), item, name: p?.name ?? "Marco", slug: p?.slug ?? "", color: v?.name ?? null, image: v?.front ?? p?.images[0] ?? null, lensLabel: choiceLabel(item.lens),
      unitClp: unit, lineClp: unit === null ? null : unit * item.quantity, availability, problem };
  });
  const units = items.reduce((n, x) => n + x.quantity, 0);
  return { lines, units, subtotalClp: lines.reduce((n, l) => n + (l.lineClp ?? 0), 0), ready: lines.length > 0 && units <= MAX_UNITS && lines.every((l) => !l.problem) };
}

/** Dos elecciones iguales del mismo marco son la misma línea. */
export function cartKey(i: CartItem): string {
  const l = i.lens;
  return [i.productId, i.variantId ?? "", l.kind, l.kind === "sol" ? "" : l.treatment, l.kind === "receta" ? l.use : ""].join("|");
}

/** Una receta por par: dos lentes iguales con aumento son dos líneas, cada una con la suya. Así llegan a la base. */
export const onePerRx = (items: CartItem[]): CartItem[] => items.flatMap((i) => (i.lens.kind === "receta" && i.quantity > 1 ? Array.from({ length: i.quantity }, () => ({ ...i, quantity: 1 })) : [i]));
/** Nombre de cada par dentro del formulario: el primero lleva la clave de la línea y los demás su número. */
export const pairKey = (lineKey: string, copy: number) => (copy === 1 ? lineKey : `${lineKey}#${copy}`);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v: unknown): v is string => typeof v === "string" && UUID.test(v);
function parseLens(v: unknown): LensChoice | null {
  if (!v || typeof v !== "object") return null;
  const l = v as Record<string, unknown>;
  if (l.kind === "sol") return { kind: "sol" };
  if (l.kind === "sin_aumento" && l.treatment === "filtro-azul") return { kind: "sin_aumento", treatment: "filtro-azul" };
  if (l.kind === "receta" && (l.use === "lejos" || l.use === "cerca") && (l.treatment === "basico" || l.treatment === "antirreflejo" || l.treatment === "filtro-azul"))
    return { kind: "receta", use: l.use, treatment: l.treatment };
  return null;
}
/** Lee lo guardado en el navegador o lo que llega al servidor. Lo que no calza se descarta; nunca se leen precios. */
export function parseCart(v: unknown): CartItem[] {
  if (!Array.isArray(v)) return [];
  const out = new Map<string, CartItem>();
  for (const raw of v.slice(0, 50)) {
    if (!raw || typeof raw !== "object") continue;
    const r = raw as Record<string, unknown>, lens = parseLens(r.lens);
    if (!lens || !isUuid(r.productId) || !(r.variantId === null || isUuid(r.variantId)) || !Number.isInteger(r.quantity) || (r.quantity as number) < 1) continue;
    const item: CartItem = { productId: r.productId, variantId: r.variantId, lens, quantity: Math.min(MAX_PER_LINE, r.quantity as number) };
    const key = cartKey(item), same = out.get(key);
    if (same) same.quantity = Math.min(MAX_PER_LINE, same.quantity + item.quantity);
    else if (out.size < MAX_LINES) out.set(key, item);
  }
  return [...out.values()];
}
export const toDbItems = (items: CartItem[]) => items.map(({ productId, variantId, lens, quantity }) => ({
  product_id: productId, variant_id: variantId, kind: lens.kind, lens_option: lens.kind === "sol" ? null : lens.treatment, rx_use: lens.kind === "receta" ? lens.use : null, quantity,
}));
