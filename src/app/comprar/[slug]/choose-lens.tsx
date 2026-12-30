"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { addToCart, MAX_LINES } from "@/lib/cart";
import type { CatalogProduct } from "@/lib/catalog-types";
import { lensLabel, stockKey, unitPrice } from "@/lib/checkout/pricing";
import type { Availability, CheckoutExtras, LensChoice, LensTreatment } from "@/lib/checkout/types";
import { clp } from "@/lib/format";

const RX: { id: LensTreatment; name: string; note: string }[] = [
  { id: "antirreflejo", name: "Antirreflejo", note: "Menos reflejos en la cara y en pantallas." },
  { id: "filtro-azul", name: "Filtro de luz azul", note: "Filtra parte de la luz azul de las pantallas." },
  { id: "basico", name: "Básico", note: "Transparente, con tu graduación." },
];
const STOCK: Record<Availability["state"], string> = { en_stock: "Disponible", ultimas: "Últimas unidades", por_encargo: "Se prepara a pedido", agotado: "Agotado en este color", sin_dato: "Confirmamos disponibilidad antes de que pagues" };

export function ChooseLens({ product: p, extras, stock, initialColor }: { product: CatalogProduct; extras: CheckoutExtras; stock: Record<string, Availability>; initialColor: string | null }) {
  const router = useRouter(), variants = p.variants ?? [], solar = p.use === "solar";
  const [color, setColor] = useState(initialColor ?? variants[0]?.id ?? null), [mode, setMode] = useState<"receta" | "sin_aumento">("receta");
  const [treatment, setTreatment] = useState<LensTreatment>("antirreflejo"), [use, setUse] = useState<"lejos" | "cerca">("lejos"), [full, setFull] = useState(false);
  const v = variants.find((x) => x.id === color), img = v?.front ?? p.images[0], availability = stock[stockKey(p.id, color)] ?? { state: "sin_dato" as const, onHand: null };
  const lens: LensChoice = solar ? { kind: "sol" } : mode === "sin_aumento" ? { kind: "sin_aumento", treatment: "filtro-azul" } : { kind: "receta", use, treatment, prescription: "subir_despues" };
  const price = unitPrice(p, lens, extras), soldOut = availability.state === "agotado";
  const radio = "mt-1 h-5 w-5";
  return (
    <div className="grid gap-10 pb-16 lg:grid-cols-[1fr_1.1fr]">
      <div className="min-w-0">
        <div className="checkout-preview relative aspect-[4/3] overflow-hidden border border-line">{img && <Image src={img.url} alt={img.alt} fill priority sizes="(min-width:1024px) 45vw,100vw" className="object-contain" />}</div>
        <p className="mt-3 text-sm text-muted">{[p.frameShape, p.material].filter(Boolean).join(" · ")}</p>
        {p.isSample && <p className="mt-1 text-xs text-muted">Imagen retocada del marco.</p>}
      </div>
      <form className="flex flex-col gap-7" onSubmit={(e) => { e.preventDefault(); if (addToCart({ productId: p.id, variantId: color, lens, quantity: 1 })) router.push("/carrito"); else setFull(true); }}>
        {variants.length > 0 && <fieldset><legend className="mb-2">Color: <strong>{v?.name}</strong></legend>
          <div className="flex flex-wrap gap-2">{variants.map((x) => (
            <label key={x.id} className="color-swatch" title={x.name}><input type="radio" name="color" checked={x.id === color} onChange={() => setColor(x.id)} className="sr-only" />
              <span aria-hidden="true" style={{ background: x.hex2 ? `linear-gradient(135deg, ${x.hex} 50%, ${x.hex2} 50%)` : x.hex }} /><span className="sr-only">{x.name}</span></label>))}
          </div></fieldset>}
        <p className="-mt-3 text-sm text-muted" aria-live="polite">{STOCK[availability.state]}</p>
        {!solar && <>
          <fieldset><legend className="mb-2">¿Cómo los vas a usar?</legend><div className="grid gap-2 sm:grid-cols-2">
            {([["receta", "Con mi receta", "Cristales hechos con tu graduación."], ["sin_aumento", "Sin aumento", "Para pantallas, con filtro de luz azul."]] as const).map(([id, name, note]) => (
              <label key={id} className={`lens-choice ${mode === id ? "is-selected" : ""}`}><input type="radio" name="modo" className={radio} checked={mode === id} onChange={() => setMode(id)} /><span><strong>{name}</strong><small>{note}</small></span></label>))}
          </div></fieldset>
          {mode === "receta" && <>
            <fieldset><legend className="mb-2">Tu graduación es para ver</legend><div className="flex gap-6">
              {(["lejos", "cerca"] as const).map((u) => <label key={u} className="flex min-h-11 items-center gap-2"><input type="radio" name="uso" className="h-5 w-5" checked={use === u} onChange={() => setUse(u)} />De {u}</label>)}
            </div><p className="text-sm text-muted">¿Necesitas bifocales o multifocales? <Link href="/cotizar-receta" className="underline">Pide una cotización</Link>.</p></fieldset>
            <fieldset><legend className="mb-2">Cristales</legend><div className="grid gap-2">
              {RX.map((l) => { const c = unitPrice(p, { kind: "receta", use, treatment: l.id, prescription: "subir_despues" }, extras); return (
                <label key={l.id} className={`lens-choice ${treatment === l.id ? "is-selected" : ""}`}><input type="radio" name="cristal" className={radio} checked={treatment === l.id} onChange={() => setTreatment(l.id)} /><span className="flex-1"><strong>{l.name}</strong><small>{l.note}</small></span><strong>{c === null ? "" : clp(c)}</strong></label>); })}
            </div></fieldset></>}
        </>}
        <div className="border-t border-line pt-5">
          <p className="flex items-baseline justify-between text-xl"><span>Marco y cristales</span><strong aria-live="polite">{price === null ? "" : clp(price)}</strong></p>
          <p className="mt-1 text-sm text-muted">{lensLabel(lens.kind, lens.kind === "sol" ? null : lens.treatment, lens.kind === "receta" ? lens.use : null)}. El despacho se suma al finalizar.{mode === "receta" && !solar && " Nos envías tu receta después de pagar."}</p>
          <button className="btn mt-5 w-full" disabled={price === null || soldOut}>{soldOut ? "Agotado" : "Agregar al carrito"}</button>
          {full && <p role="alert" className="mt-3 text-sm">Tu carrito ya tiene {MAX_LINES} lentes distintos. <Link href="/carrito" className="underline">Revísalo</Link> antes de agregar otro.</p>}
        </div>
      </form>
    </div>
  );
}
