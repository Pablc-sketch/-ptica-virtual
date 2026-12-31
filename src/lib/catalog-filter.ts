import type { CatalogProduct } from "@/lib/catalog-types";
import { productPrice } from "./product-price";

export type Sort = "recomendado" | "nombre" | "precio" | "precio-desc";
export type Filters = { q: string; shape: string; material: string; onlyFavs: boolean; sort: Sort; color?: string; size?: string; brand?: string; price?: string };

const norm = (s: string) => s.toLocaleLowerCase("es").normalize("NFD").replace(/\p{Diacritic}/gu, "");

// Familias de color: agrupan los nombres propios de cada marco. El tono solo pinta la muestra del filtro.
export const COLOR_FAMILIES = [
  ["negro", "Negro", "#17181a", /negro/], ["dorado", "Dorado", "#c49a4a", /dorado|ambar/], ["plateado", "Plateado", "#b9bec2", /plateado|gris/],
  ["cafe", "Café y carey", "#7a4a2a", /cafe|carey|bronce/], ["azul", "Azul", "#2f5f9e", /azul|celeste/], ["rosa", "Rosa y lila", "#c98bab", /rosa|lila|fucsia/],
  ["claro", "Transparente", "#dfe6e6", /transl|cristal|nacarado|transparente/], ["verde", "Verde", "#4d6b48", /verde/], ["amarillo", "Amarillo", "#e2c33a", /amarillo/],
] as const;
export const colorFamilies = (name: string | null | undefined): string[] => { const n = norm(name ?? ""); return COLOR_FAMILIES.filter(([, , , r]) => r.test(n)).map(([id]) => id); };
const colorNames = (p: CatalogProduct) => (p.variants?.length ? p.variants.map((v) => v.name) : [p.color]);

/** Talla según el ancho de cristal impreso en la varilla. Sin medida no se clasifica. */
export const SIZES = [["chico", "Chico", "hasta 49 mm"], ["mediano", "Mediano", "50 a 54 mm"], ["grande", "Grande", "desde 55 mm"]] as const;
export const sizeOf = (p: CatalogProduct) => (p.lensWidthMm == null ? null : p.lensWidthMm < 50 ? "chico" : p.lensWidthMm < 55 ? "mediano" : "grande");

const amount = (p: CatalogProduct) => productPrice(p).amount;

export function filterProducts(products: CatalogProduct[], f: Filters, favs: string[]): CatalogProduct[] {
  const nq = norm(f.q.trim());
  const list = products.filter(
    (p) =>
      (!nq || [p.name, p.brand, p.color, p.material, p.frameShape, ...(p.variants ?? []).map((v) => v.name)].some((v) => v && norm(v).includes(nq))) &&
      (!f.shape || p.frameShape === f.shape) &&
      (!f.material || p.material === f.material) &&
      (!f.brand || p.brand === f.brand) &&
      (!f.size || sizeOf(p) === f.size) &&
      (!f.price || String(amount(p)) === f.price) &&
      (!f.color || colorNames(p).some((n) => colorFamilies(n).includes(f.color!))) &&
      (!f.onlyFavs || favs.includes(p.id)),
  );
  if (f.sort === "nombre") list.sort((a, b) => a.name.localeCompare(b.name, "es"));
  if (f.sort === "precio") list.sort((a, b) => (amount(a) ?? Infinity) - (amount(b) ?? Infinity));
  if (f.sort === "precio-desc") list.sort((a, b) => (amount(b) ?? -1) - (amount(a) ?? -1));
  return list;
}

export function distinct(products: CatalogProduct[], key: "frameShape" | "material" | "brand"): string[] {
  return [...new Set(products.map((p) => p[key]).filter((v): v is string => Boolean(v)))].sort();
}
/** Precios distintos que hoy existen, de menor a mayor. */
export const priceSteps = (products: CatalogProduct[]) => [...new Set(products.map(amount).filter((n): n is number => n != null))].sort((a, b) => a - b);
