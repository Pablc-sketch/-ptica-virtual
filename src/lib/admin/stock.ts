import type { Product, StockItem, Variant } from "./types";

export type StockLevel = "sin_control" | "quiebre" | "bajo" | "ok";
export const LEVEL_LABEL: Record<StockLevel, string> = { quiebre: "Sin unidades", bajo: "Quedan pocas", ok: "Con stock", sin_control: "Bajo pedido" };
export const levelOf = (i: Pick<StockItem, "onHand" | "minStock"> | null): StockLevel =>
  !i ? "sin_control" : i.onHand <= 0 ? "quiebre" : i.onHand <= i.minStock ? "bajo" : "ok";

export type StockRow = { key: string; product: Product; variant: Variant | null; item: StockItem | null; level: StockLevel; valueClp: number | null };
const ORDER: StockLevel[] = ["quiebre", "bajo", "ok", "sin_control"];

/** Una fila por color; los marcos sin colores cargados llevan una sola. Primero lo que necesita atención. */
export function stockRows(products: Product[], items: StockItem[]): StockRow[] {
  const by = new Map(items.map((i) => [`${i.productId}:${i.variantId ?? ""}`, i]));
  return products
    .filter((p) => p.status !== "archived")
    .flatMap((product) => (product.variants.length ? product.variants : [null]).map((variant): StockRow => {
      const key = `${product.id}:${variant?.id ?? ""}`;
      const item = by.get(key) ?? null;
      return { key, product, variant, item, level: levelOf(item), valueClp: item && product.frameCostClp !== null ? item.onHand * product.frameCostClp : null };
    }))
    .sort((a, b) => ORDER.indexOf(a.level) - ORDER.indexOf(b.level) || a.product.name.localeCompare(b.product.name, "es") || (a.variant?.name ?? "").localeCompare(b.variant?.name ?? "", "es"));
}
export const parseVariantKey = (key: string): { productId: string; variantId: string | null } | null => {
  const m = /^([0-9a-f-]{36}):([0-9a-f-]{36})?$/i.exec(key);
  return m ? { productId: m[1], variantId: m[2] ?? null } : null;
};
