import { createClient } from "@/lib/supabase/server";
import { lentiaConnected, lentiaStock } from "@/lib/lentia-store";
import { isUuid, stockKey } from "./pricing";
import type { Availability, StockState } from "./types";

const UNKNOWN: Availability = { state: "sin_dato", onHand: null };
export const fromCount = (n: number): Availability => ({ state: n <= 0 ? "agotado" : n <= 2 ? "ultimas" : "en_stock", onHand: Math.max(0, n) });

/**
 * Disponibilidad por marco y color; clave con stockKey(productId, variantId).
 * Lo que no esté en el mapa no tiene control de stock: se trata como "sin_dato" ("Confirmamos disponibilidad antes de que pagues").
 * Nunca falla: si la base o Lentia no responden, devuelve lo que se sabe.
 */
export async function getAvailability(productIds: string[]): Promise<Map<string, Availability>> {
  const ids = [...new Set(productIds)].filter(isUuid).slice(0, 200), out = new Map<string, Availability>();
  if (!ids.length) return out;
  const supabase = await createClient();
  try {
    const { data, error } = await supabase.rpc("store_availability", { p_products: ids });
    if (error || !Array.isArray(data)) return out;
    const rows = data as { product_id: string; variant_id: string | null; owner: string; state: StockState }[];
    for (const r of rows) out.set(stockKey(r.product_id, r.variant_id), r.owner === "lentia" ? UNKNOWN : { state: r.state, onHand: null });
    if (!rows.some((r) => r.owner === "lentia") || !lentiaConnected() || !process.env.PAYMENTS_SECRET) return out;
    const { data: links, error: e } = await supabase.rpc("store_lentia_ids", { p_secret: process.env.PAYMENTS_SECRET, p_products: ids });
    if (e || !Array.isArray(links)) return out;
    const l = links as { product_id: string; variant_id: string | null; lentia_product_id: string }[], stock = await lentiaStock(l.map((x) => x.lentia_product_id));
    if (stock) for (const x of l) out.set(stockKey(x.product_id, x.variant_id), fromCount(stock.get(x.lentia_product_id) ?? 0));
  } catch { /* queda lo que ya se sabía */ }
  return out;
}
