"use server";

import { getCheckout } from "@/lib/checkout";
import { parseCart, priceCart } from "@/lib/checkout/pricing";
import { productsById } from "@/lib/checkout/products";
import type { PricedCart, RxLimits } from "@/lib/checkout/types";

/** Precio y disponibilidad de hoy para lo que hay en el carrito. El navegador manda elecciones, nunca montos. */
export async function quoteCart(raw: unknown): Promise<{ ok: true; cart: PricedCart; open: boolean; demo: boolean; rxLimits: RxLimits } | { ok: false }> {
  const items = parseCart(raw), checkout = getCheckout();
  try {
    const ids = items.map((i) => i.productId);
    const [products, info, stock] = await Promise.all([productsById(ids), checkout.info(), checkout.availability(ids)]);
    return { ok: true, cart: priceCart(items, products, info.extras, stock), open: info.open, demo: checkout.demo, rxLimits: info.rxLimits };
  } catch { return { ok: false }; }
}
