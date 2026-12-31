import { getCheckout } from "@/lib/checkout";
import type { StockState } from "@/lib/checkout/types";

/** Estado de stock por `producto:color`. Sin dato o sin conexión no se afirma nada. */
export async function stockStates(ids: string[]): Promise<Record<string, StockState>> {
  try { return Object.fromEntries([...(await getCheckout().availability(ids))].map(([k, a]) => [k, a.state])); } catch { return {}; }
}
