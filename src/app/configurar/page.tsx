import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { NeedPicker } from "@/components/estudio/need-picker";
import { getPublishedProducts } from "@/lib/catalog";
import { getStorePricing } from "@/lib/store-price";

export const metadata: Metadata = { title: "Arma tus lentes", description: "Di para qué los quieres, elige el marco y mira el precio al tiro." };

async function Loader() {
  const [products, pricing] = await Promise.all([getPublishedProducts().catch(() => null), getStorePricing()]);
  if (!products) return <div className="wrap ct-none" role="alert"><h2>No pudimos cargar los marcos</h2><p>Falló la consulta, no tu conexión.</p><a href="/configurar" className="btn-solid">Reintentar</a></div>;
  return <NeedPicker products={products} rx={pricing.pairBaseClp + pricing.extras[pricing.startingTreatment]} screens={pricing.screensClp} sun={pricing.sunClp} rxExtra={pricing.extras[pricing.startingTreatment]} screensExtra={pricing.screensClp - pricing.pairBaseClp} />;
}
export default function ConfigurarPage() {
  return (
    <main className="st">
      <header className="wrap pg-head"><h1>Arma tus lentes</h1><p>Dinos para qué los quieres. Después eliges el marco y el cristal.</p></header>
      <Suspense fallback={<p className="wrap pv-wait" role="status">Cargando…</p>}><Loader /></Suspense>
      <p className="wrap fine cf-foot">¿Tienes tu receta a mano? <Link href="/cotizar-receta" className="lnk">Calcula el precio con tu graduación</Link>.</p>
    </main>
  );
}
