import type { Product, ProductSeo } from "./types";
import { clp } from "@/lib/format";
/** Con lugar primero, de menor a mayor. Empates y marcos sin lugar, por nombre. */
export function catalogOrder<T extends { id: string; name: string }>(products: T[], seo: Pick<ProductSeo, "productId" | "sortOrder">[]): T[] {
  const at = new Map(seo.map((s) => [s.productId, s.sortOrder ?? Infinity]));
  return [...products].sort((a, b) => { const x = at.get(a.id) ?? Infinity, y = at.get(b.id) ?? Infinity; return (x === y ? 0 : x - y) || a.name.localeCompare(b.name, "es"); });
}
const list = (v: string[]) => (v.length < 2 ? v.join("") : `${v.slice(0, -1).join(", ")} y ${v.at(-1)}`);
/** Texto automático: solo datos que están en la ficha. */
export function autoSeo(p: Pick<Product, "name" | "use" | "variants" | "pairPriceClp">): { title: string; description: string } {
  const kind = p.use === "solar" ? "lentes de sol" : "lentes ópticos", colors = p.variants.map((v) => v.name.toLocaleLowerCase("es"));
  const shown = colors.length > 3 ? `${colors.length} colores` : list(colors), price = p.pairPriceClp ? `Marco y cristales desde ${clp(p.pairPriceClp)}.` : "";
  return { title: `${p.name}, ${kind} | Óptica Global`.slice(0, 60), description: [`${p.name}${shown ? ` en ${shown}` : ""}.`, price, "Cómpralos online con despacho a todo Chile."].filter(Boolean).join(" ").slice(0, 160) };
}
