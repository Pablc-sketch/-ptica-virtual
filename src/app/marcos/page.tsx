import type { Metadata } from "next";
import { Suspense } from "react";
import { ComparisonBar } from "@/components/comparison-bar";
import { Catalog } from "@/components/estudio/catalog";
import { getPublishedProducts } from "@/lib/catalog";
import { stockStates } from "@/lib/catalog-stock";
import { getSiteContent } from "@/lib/site-content";

export const metadata: Metadata = { title: "Marcos", description: "Marcos ópticos y lentes de sol. Filtra por forma, color, material y precio." };

async function Loader() {
  let products;
  try { products = await getPublishedProducts(); } catch {
    // Recarga completa a propósito: reintenta la consulta al servidor.
    // eslint-disable-next-line @next/next/no-html-link-for-pages
    return <div className="wrap ct-none" role="alert"><h2>No pudimos cargar los marcos</h2><p>Falló la consulta, no tu conexión.</p><a href="/marcos" className="btn-solid">Reintentar</a></div>;
  }
  const [stock, content] = await Promise.all([stockStates(products.map((p) => p.id)), getSiteContent()]);
  return <Catalog products={products} stock={stock} brk={content.catalogBreak} />;
}
export default function MarcosPage() {
  return (
    <main className="st">
      <header className="wrap pg-head is-short"><h1>Marcos</h1><p>Toca un color y míralo cambiar. Si te gusta, pruébatelo.</p></header>
      <Suspense fallback={<p className="wrap pv-wait" role="status">Cargando marcos…</p>}><Loader /></Suspense>
      <ComparisonBar />
    </main>
  );
}
