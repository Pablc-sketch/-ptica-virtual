import type { Metadata } from "next";
import { Suspense } from "react";
import { TryOn } from "@/components/estudio/try-on";
import { getPublishedProducts } from "@/lib/catalog";
import { frameModel } from "@/lib/frame-models";
import { productPrice } from "@/lib/product-price";
import { canTryOn } from "@/lib/model3d/frame-model";
import { initialTryOnFrame, tryOnFrames } from "@/lib/tryon-catalog";

export const metadata: Metadata = { title: "Probador", description: "Pruébate los marcos con tu cámara o con una foto. Tu imagen no sale de tu equipo." };
async function Loader({ searchParams }: Pick<PageProps<"/probador">, "searchParams">) {
  const q = await searchParams, products = await getPublishedProducts().catch(() => null);
  if (!products) return <div className="wrap ct-none" role="alert"><h1 className="nf">No pudimos cargar los marcos</h1><p>Falló la consulta, no tu conexión.</p><a href="/probador" className="btn-solid">Reintentar</a></div>;
  // Al probador solo entra un modelo aprobado y con medidas comprobadas: ahí el tamaño importa. Mientras, se usa el frente recortado de la foto.
  const frames = await Promise.all(tryOnFrames(products).map(async (f) => { const m = await frameModel(f.slug); return m && canTryOn(m.model) && m.model.variantId === f.variantId ? { ...f, model: { url: m.model.glbUrl, widthMm: m.model.mm.frameWidth }, widthMm: m.model.mm.frameWidth } : f; }));
  const first = initialTryOnFrame(frames, typeof q.marco === "string" ? q.marco : undefined, typeof q.color === "string" ? q.color : undefined);
  if (!first) return <div className="wrap ct-none"><h1 className="nf">Todavía no hay marcos para probar</h1></div>;
  return <TryOn key={first.id} frames={frames} initial={first.id} prices={Object.fromEntries(products.map((p) => [p.id, productPrice(p).text]))} />;
}
export default function ProbadorPage({ searchParams }: PageProps<"/probador">) {
  return <main className="st"><Suspense fallback={<p role="status" className="wrap pv-wait">Preparando el probador…</p>}><Loader searchParams={searchParams} /></Suspense></main>;
}
