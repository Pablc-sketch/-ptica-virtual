import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { Catalog } from "@/components/estudio/catalog";
import { getPublishedProducts } from "@/lib/catalog";
import { stockStates } from "@/lib/catalog-stock";
import { clp } from "@/lib/format";
import { getStorePricing } from "@/lib/store-price";

export const metadata: Metadata = { title: "Lentes para la pantalla", description: "Marco y cristales con filtro azul, sin aumento y sin receta." };

async function Price() { return <>{clp((await getStorePricing()).screensClp)}</>; }
async function Frames() {
  let products;
  try { products = await getPublishedProducts(); } catch { return <p role="alert" className="wrap">No pudimos cargar los marcos. <Link href="/sin-aumento" className="lnk">Reintentar</Link></p>; }
  return <Catalog products={products} stock={await stockStates(products.map((p) => p.id))} screen />;
}
export default function Page() {
  return (
    <main className="st">
      <header className="cl-head">
        <Image src="/products/ctx-optico-oslo-1.webp" alt="Marco Oslo negro sobre un escritorio, junto a un computador" fill priority sizes="(max-width: 620px) 280vw, 100vw" style={{ objectPosition: "50% 55%" }} />
        <div className="wrap"><h1>Todo el día frente a la pantalla</h1><p>Filtro azul, sin aumento y sin receta. El par completo desde <Price />.</p></div>
        <small>Imagen ambientada</small>
      </header>
      <Suspense fallback={<p className="wrap pv-wait" role="status">Cargando marcos…</p>}><Frames /></Suspense>
      <div className="wrap note"><h2>¿Ya usas lentes con aumento?</h2><p>El filtro azul también se hace con tu graduación. <Link href="/configurar" className="lnk">Arma los tuyos</Link>.</p><p className="fine">El filtro reduce el paso de luz azul. No corrige la vista ni reemplaza un control.</p></div>
    </main>
  );
}
