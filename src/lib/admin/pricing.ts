import { feeFor } from "./analytics";
import type { LensOption, Product, Settings } from "./types";

export const SALE_LENSES: readonly LensOption[] = ["basico", "antirreflejo", "filtro-azul"];
/** Recargos fijos de place_store_order() en la base (tests/admin-pricing.test.ts lo comprueba). */
export const LENS_EXTRA: Record<LensOption, number> = { basico: 0, antirreflejo: 10_000, "filtro-azul": 20_000 };

/** Lo que deja una unidad antes de impuestos, o null si falta algún costo. */
export function marginFor(p: Pick<Product, "pairPriceClp" | "frameCostClp">, lens: LensOption | null, s: Settings): number | null {
  if (p.pairPriceClp === null) return null;
  const price = p.pairPriceClp + (lens ? LENS_EXTRA[lens] : 0);
  const lensCost = lens === null ? 0 : lens === "basico" ? s.lensBasico : lens === "antirreflejo" ? s.lensAntirreflejo : s.lensFiltroAzul;
  if (p.frameCostClp === null || lensCost === null || s.packaging === null || s.shipping === null || s.feeBp === null) return null;
  return price - p.frameCostClp - lensCost - s.packaging - s.shipping - feeFor(price, s.feeBp);
}
