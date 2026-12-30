import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { getPublishedProduct, getPublishedVariantProductSlug } from "@/lib/catalog";
import { getCheckout } from "@/lib/checkout";
import { ChooseLens } from "./choose-lens";

export const metadata: Metadata = { title: "Elige tus cristales", robots: { index: false } };

async function Choose({ params, searchParams }: PageProps<"/comprar/[slug]">) {
  const { slug } = await params, q = await searchParams, p = await getPublishedProduct(slug).catch(() => null);
  if (!p || !p.pairBasePriceClp) notFound();
  const color = typeof q.color === "string" ? q.color : null, known = p.variants?.some((v) => v.id === color);
  if (color && !known) {
    const target = await getPublishedVariantProductSlug(color);
    if (target && target !== slug) redirect(`/comprar/${encodeURIComponent(target)}?color=${encodeURIComponent(color)}`);
  }
  const checkout = getCheckout(), [info, stock] = await Promise.all([checkout.info(), checkout.availability([p.id])]);
  return <>
    <div className="page-heading"><div><h1>{p.name}</h1></div><p className="heading-note">Elige el color y los cristales. Después ves el total con la entrega incluida.</p></div>
    <ChooseLens product={p} extras={info.extras} stock={Object.fromEntries(stock)} initialColor={known ? color : null} />
  </>;
}

export default function ElegirPage(props: PageProps<"/comprar/[slug]">) {
  return <main className="container-page"><Suspense fallback={<p role="status" className="py-14 text-muted">Cargando…</p>}><Choose {...props} /></Suspense></main>;
}
