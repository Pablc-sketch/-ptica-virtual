"use client";

import { track } from "@/lib/visits";
import { useSyncExternalStore } from "react";
import { cartKey, MAX_LINES, MAX_PER_LINE, parseCart } from "@/lib/checkout/pricing";
import type { CartItem, LensChoice } from "@/lib/checkout/types";

// El carrito vive en el navegador y guarda elecciones: nunca precios ni datos de la receta. El total lo calcula el servidor.
export type { CartItem, LensChoice };
const KEY = "optica:carrito", ORDERS = "optica:pedidos";
const EMPTY: CartItem[] = [];
export type SavedOrder = { id: string; token: string; at: string };
const NO_ORDERS: SavedOrder[] = [];
const listeners = new Set<() => void>();
const cache = new Map<string, { raw: string | null; value: unknown }>();

function read<T>(key: string, empty: T, parse: (v: unknown) => T): T {
  let raw: string | null = null;
  try { raw = localStorage.getItem(key); } catch { /* sin almacenamiento */ }
  const hit = cache.get(key);
  if (hit && hit.raw === raw) return hit.value as T;
  let value = empty;
  if (raw) try { value = parse(JSON.parse(raw)); } catch { /* datos dañados: se ignoran */ }
  cache.set(key, { raw, value });
  return value;
}
function write(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* la página sigue funcionando sin guardar */ }
  listeners.forEach((l) => l());
}
function subscribe(cb: () => void) {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => { if (e.key === null || e.key === KEY || e.key === ORDERS) cb(); };
  window.addEventListener("storage", onStorage);
  return () => { listeners.delete(cb); window.removeEventListener("storage", onStorage); };
}
const cart = () => read(KEY, EMPTY, parseCart);
const isSaved = (x: unknown): x is SavedOrder => !!x && typeof x === "object" && ["id", "token", "at"].every((k) => typeof (x as Record<string, unknown>)[k] === "string");
const saved = () => read(ORDERS, NO_ORDERS, (v) => (Array.isArray(v) ? v.filter(isSaved).slice(0, 10) : NO_ORDERS));

export const useCart = (): CartItem[] => useSyncExternalStore(subscribe, cart, () => EMPTY);
export const cartCount = (items: CartItem[]) => items.reduce((n, x) => n + x.quantity, 0);
export const useSavedOrders = (): SavedOrder[] => useSyncExternalStore(subscribe, saved, () => NO_ORDERS);

/** Suma al carrito. Devuelve false si ya no caben más líneas distintas. */
export function addToCart(item: CartItem): boolean {
  const next = parseCart([...cart(), item]);
  if (!next.some((x) => cartKey(x) === cartKey(item))) return false;
  write(KEY, next);
  track("carrito", item.productId);
  return true;
}
export function setCartQuantity(key: string, quantity: number) {
  const q = Math.min(MAX_PER_LINE, Math.max(1, Math.trunc(quantity) || 1));
  write(KEY, cart().map((x) => (cartKey(x) === key ? { ...x, quantity: q } : x)));
}
export const removeFromCart = (key: string) => write(KEY, cart().filter((x) => cartKey(x) !== key));
export const clearCart = () => write(KEY, []);
export function rememberOrder(o: SavedOrder) {
  if (!saved().some((x) => x.id === o.id)) write(ORDERS, [o, ...saved()].slice(0, 10));
}
export const forgetOrder = (id: string) => write(ORDERS, saved().filter((x) => x.id !== id));
export { MAX_LINES, MAX_PER_LINE };
