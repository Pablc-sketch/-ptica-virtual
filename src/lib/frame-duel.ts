import type { CatalogProduct } from "./catalog-types";

export const DUEL_ROUNDS = 5;
export type Side = 0 | 1;
export type Duel = { pair: [CatalogProduct, CatalogProduct]; queue: CatalogProduct[]; round: number; liked: CatalogProduct[]; winner: CatalogProduct | null };

/** Intercala las formas para que cada pregunta enfrente marcos distintos entre sí. */
export function mixShapes(products: CatalogProduct[]): CatalogProduct[] {
  const groups = new Map<string, CatalogProduct[]>();
  for (const p of products) { const k = p.frameShape ?? ""; groups.set(k, [...(groups.get(k) ?? []), p]); }
  const lists = [...groups.values()], out: CatalogProduct[] = [];
  for (let i = 0; out.length < products.length; i++) for (const l of lists) if (l[i]) out.push(l[i]);
  return out;
}
export function startDuel(products: CatalogProduct[]): Duel | null {
  const [a, b, ...queue] = mixShapes(products);
  return a && b ? { pair: [a, b], queue, round: 1, liked: [], winner: null } : null;
}
/** Quien gana se queda en su lado; al otro entra el siguiente. */
export function pickSide(d: Duel, side: Side): Duel {
  const chosen = d.pair[side], liked = [chosen, ...d.liked.filter((p) => p.id !== chosen.id)];
  if (d.round >= DUEL_ROUNDS || !d.queue.length) return { ...d, liked, winner: chosen };
  const [next, ...queue] = d.queue;
  return { pair: side === 0 ? [chosen, next] : [next, chosen], queue, round: d.round + 1, liked, winner: null };
}
