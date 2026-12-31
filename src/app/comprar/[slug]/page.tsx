import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { getPublishedProduct, getPublishedVariantProductSlug } from "@/lib/catalog";
import { getCheckout } from "@/lib/checkout";
import type { LensTreatment } from "@/lib/checkout/types";
import { getStorePricing } from "@/lib/store-price";
import { ChooseLens, type Need } from "./choose-lens";

export const metadata: Metadata = { title: "Arma tus lentes", robots: { index: false } };
const one = <T extends string>(v: unknown, ok: readonly T[]): T | null => (typeof v === "string" && (ok as readonly string[]).includes(v) ? (v as T) : null);

async function Choose({ params, searchParams }: PageProps<"/comprar/[slug]">) {
  const { slug } = await params, q = await searchParams, p = await getPublishedProduct(slug).catch(() => null);
  if (!p || !p.pairBasePriceClp) notFound();
  const color = typeof q.color === "string" ? q.color : null, known = p.variants?.some((v) => v.id === color);
  if (color && !known) {
    const target = await getPublishedVariantProductSlug(color);
    if (target && target !== slug) redirect(`/comprar/${encodeURIComponent(target)}?color=${encodeURIComponent(color)}`);
  }
  const checkout = getCheckout(), [info, stock, pricing] = await Promise.all([checkout.info(), checkout.availability([p.id]), getStorePricing()]);
  const lens = one<LensTreatment>(q.cristal, ["basico", "antirreflejo", "filtro-azul"]), need = one<Need>(q.para, ["lejos", "cerca", "pantalla", "varias"]);
  return <ChooseLens product={p} extras={info.extras} floor={pricing.startingTreatment} stock={Object.fromEntries(stock)} initialColor={known ? color : null} initialNeed={need ?? (lens ? "lejos" : null)} initialLens={lens} />;
}
export default function ElegirPage(props: PageProps<"/comprar/[slug]">) {
  return <main className="st"><Suspense fallback={<p role="status" className="wrap pv-wait">Cargando…</p>}><Choose {...props} /></Suspense></main>;
}
