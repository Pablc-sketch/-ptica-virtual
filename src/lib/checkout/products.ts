import { getComparisonProducts } from "@/lib/catalog";
import type { CatalogProduct } from "@/lib/catalog-types";

/** Marcos publicados por id. El catálogo los entrega de a tres. */
export async function productsById(ids: string[]): Promise<CatalogProduct[]> {
  const unique = [...new Set(ids)], groups: string[][] = [];
  for (let i = 0; i < unique.length; i += 3) groups.push(unique.slice(i, i + 3));
  return (await Promise.all(groups.map(getComparisonProducts))).flat();
}
