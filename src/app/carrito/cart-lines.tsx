"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { MAX_PER_LINE, removeFromCart, setCartQuantity, useCart } from "@/lib/cart";
import type { PricedCart, RxLimits } from "@/lib/checkout/types";
import { clp } from "@/lib/format";
import { replaceSelection } from "@/lib/local-store";
import { TONES, toneFor } from "@/lib/studio";
import { quoteCart } from "./actions";

export type Quote = { items: string; cart: PricedCart; open: boolean; demo: boolean; rxLimits: RxLimits } | { items: string; failed: true };
/** Pide el precio de hoy cada vez que cambia el carrito. Mientras llega, se mantiene lo anterior. */
export function useQuote() {
  const items = useCart(), json = JSON.stringify(items), [quote, setQuote] = useState<Quote | null>(null), [tries, setTries] = useState(0), last = useRef("");
  useEffect(() => {
    last.current = json;
    if (json === "[]") return;
    quoteCart(JSON.parse(json)).then((r) => { if (last.current === json) setQuote(r.ok ? { items: json, cart: r.cart, open: r.open, demo: r.demo, rxLimits: r.rxLimits } : { items: json, failed: true }); })
      .catch(() => { if (last.current === json) setQuote({ items: json, failed: true }); });
  }, [json, tries]);
  return { items, quote, fresh: quote?.items === json, retry: () => setTries((n) => n + 1) };
}

const STOCK_TEXT: Record<string, string> = { sin_dato: "Confirmamos disponibilidad antes de que pagues.", ultimas: "Últimas unidades.", en_stock: "Disponible.", por_encargo: "Se prepara a pedido.", agotado: "" };

export function CartHeading() {
  const empty = !useCart().length;
  return <div className="page-heading"><div><h1>{empty ? "Tu carrito está vacío" : "Tu carrito"}</h1></div>{!empty && <p className="heading-note">Revisa el color y los cristales de cada lente antes de seguir.</p>}</div>;
}

export function CartView() {
  const { items, quote, fresh, retry } = useQuote();
  if (!items.length) return (
    <div className="max-w-xl pb-4">
      <p className="text-muted">Elige un marco, el color y tus cristales. Los guardamos aquí mientras decides.</p>
      <Link href="/marcos" className="btn mt-6">Ver marcos</Link>
    </div>
  );
  if (!quote) return <p role="status" className="text-muted">Calculando tu total…</p>;
  if ("failed" in quote) return (
    <div role="alert" className="max-w-xl"><h2 className="text-2xl">No pudimos calcular el total</h2><p className="mt-2 text-muted">Tu carrito sigue guardado.</p>
      <button type="button" className="btn mt-4" onClick={retry}>Calcular de nuevo</button></div>
  );
  const { cart, open } = quote;
  // Con el cobro cerrado, la cotización parte con lo que ya está en el carrito.
  const toQuote = () => { const n = new Map<string, number>(); for (const i of items) n.set(i.productId, Math.min(10, (n.get(i.productId) ?? 0) + i.quantity)); replaceSelection([...n].map(([id, quantity]) => ({ id, quantity }))); };
  return (
    <div className="grid gap-10 pb-16 lg:grid-cols-[1.6fr_1fr]">
      <ul className="divide-y divide-line border-y border-line" aria-busy={!fresh}>
        {cart.lines.map((l) => (
          <li key={l.key} className="grid grid-cols-[112px_1fr] gap-4 py-6 sm:grid-cols-[200px_1fr] sm:gap-6">
            <div className="checkout-preview relative aspect-[4/3] self-start overflow-hidden" style={{ "--tone": TONES[toneFor(l.color)] } as CSSProperties}>{l.image && <Image src={l.image.url} alt={l.image.alt} fill sizes="200px" className="object-contain" />}</div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                <h2 className="text-xl">{l.slug ? <Link href={`/marcos/${l.slug}`}>{l.name}</Link> : l.name}</h2>
                <strong className="whitespace-nowrap">{l.lineClp === null ? "" : clp(l.lineClp)}</strong>
              </div>
              <p className="text-sm text-muted">{[l.color, l.lensLabel].filter(Boolean).join(". ")}</p>
              {l.problem ? <p role="alert" className="mt-2 border-l-2 border-olive pl-3 text-sm font-medium">{l.problem} Quítalo o cámbialo para seguir.</p>
                : <p className="mt-1 text-xs text-muted">{STOCK_TEXT[l.availability.state]}</p>}
              <div className="mt-3 flex flex-wrap items-center justify-between gap-x-3">
                <label className="flex items-center gap-2 text-sm">Cantidad
                  <select className="field !min-h-11 !w-[68px]" value={l.item.quantity} onChange={(e) => setCartQuantity(l.key, Number(e.target.value))}>
                    {Array.from({ length: MAX_PER_LINE }, (_, i) => <option key={i}>{i + 1}</option>)}
                  </select>
                </label>
                <button type="button" className="min-h-11 px-1 text-sm underline" onClick={() => removeFromCart(l.key)}>Quitar<span className="sr-only"> {l.name}</span></button>
              </div>
            </div>
          </li>
        ))}
      </ul>
      <aside className="self-start box lg:sticky lg:top-28" aria-label="Resumen">
        <p className="flex items-baseline justify-between text-lg"><span>Subtotal</span><strong aria-live="polite">{clp(cart.subtotalClp)}</strong></p>
        <p className="mt-2 text-sm text-muted">El envío se suma en el paso siguiente. Lo ves antes de pagar.</p>
        {cart.units > 10 && <p role="alert" className="mt-3 text-sm">Puedes comprar hasta 10 lentes por pedido.</p>}
        {!open && <p role="status" className="mt-4 border-l-2 border-olive pl-3 text-sm">El pago en línea aún no está activo. Puedes pedirnos una cotización sin costo.</p>}
        {open && cart.ready && fresh ? <Link href="/comprar" className="btn mt-5 w-full">Continuar con la compra</Link>
          : open ? <button type="button" className="btn mt-5 w-full" disabled>Continuar con la compra</button> : <Link href="/cotizar" onClick={toQuote} className="btn mt-5 w-full">Pedir cotización</Link>}
        <Link href="/marcos" className="btn btn-ghost mt-3 w-full">Seguir mirando</Link>
      </aside>
    </div>
  );
}
