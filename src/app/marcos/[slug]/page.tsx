import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { ComparisonBar } from "@/components/comparison-bar";
import { Measures } from "@/components/estudio/measures";
import { ProductView, type ViewColor, type ViewLens } from "@/components/estudio/product-view";
import { Tile } from "@/components/estudio/tile";
import { getProductSeo, getPublishedProduct, getPublishedProducts, getPublishedVariantProductSlug } from "@/lib/catalog";
import type { CatalogProduct } from "@/lib/catalog-types";
import { frameCopy, shapeText } from "@/lib/frame-copy";
import { frameModel } from "@/lib/frame-models";
import { productPrice } from "@/lib/product-price";
import { getStorePricing, type Treatment } from "@/lib/store-price";
import { TONES, toneFor } from "@/lib/studio";

type Props = PageProps<"/marcos/[slug]">;
const shortName = (name: string) => name.split(" · ")[0];
/** Foto del frente recortada, para dibujar las medidas encima. */
const FRONTS: Record<string, string> = { "cat-eye-ambar": "/portada/riviera.webp" };
const LENS_TEXT: Record<Treatment, [string, string]> = {
  basico: ["Transparente", "Corrige tu vista, sin tratamientos."],
  antirreflejo: ["Antirreflejo", "Menos brillos de noche y frente a la pantalla."],
  "filtro-azul": ["Filtro azul", "Reduce el paso de luz azul. Tiene un leve reflejo azulado."],
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  try {
    const p = await getPublishedProduct(slug);
    if (!p) return {};
    const n = shortName(p.name), seo = (await getProductSeo())[p.id];
    return { title: seo?.title ? { absolute: seo.title } : n, description: seo?.description ?? `${n}: marco ${[p.material?.toLowerCase(), shapeText(p.frameShape)?.toLowerCase()].filter(Boolean).join(", ")}. ${productPrice(p).text}.`.replace("marco .", "") };
  } catch { return {}; }
}

function colorsOf(p: CatalogProduct): ViewColor[] {
  const list = (p.variants ?? []).filter((v) => v.front).map((v) => ({ id: v.id, name: v.name, tone: TONES[toneFor(v.name)], front: v.front!, back: v.back ?? null }));
  return list.length ? list : [{ id: null, name: p.color ?? "Color único", tone: TONES[toneFor(p.color)], front: p.images[0], back: null }];
}

async function Related({ p }: { p: CatalogProduct }) {
  const all = await getPublishedProducts().catch(() => []);
  const rest = all.filter((x) => x.id !== p.id && x.use === p.use);
  const list = [...rest.filter((x) => x.frameShape === p.frameShape), ...rest.filter((x) => x.frameShape !== p.frameShape)].slice(0, 3);
  if (list.length < 3) return null;
  return (
    <section className="wrap rel" aria-labelledby="rel-title">
      <h2 id="rel-title">Si te gusta {shortName(p.name)}, mira estos</h2>
      <div>
        {list.map((x) => { const c = colorsOf(x)[0]; return <Tile key={x.id} href={`/marcos/${x.slug}`} name={shortName(x.name)} detail={c.name} price={productPrice(x).text} tone={c.tone} front={c.front.url} back={c.back?.url} alt={c.front.alt} sizes="(max-width: 760px) 80vw, 33vw" />; })}
      </div>
    </section>
  );
}

async function Detail({ params, searchParams }: Pick<Props, "params" | "searchParams">) {
  const { slug } = await params;
  const { color } = await searchParams;
  let p: CatalogProduct | null;
  try { p = await getPublishedProduct(slug); } catch {
    return <div role="alert" className="wrap pv-error"><h1>No pudimos cargar este marco</h1><p>Falló la consulta, no tu conexión.</p><a href={`/marcos/${slug}`} className="btn-line">Reintentar</a></div>;
  }
  if (!p) notFound();
  if (typeof color === "string" && !p.variants?.some((v) => v.id === color)) {
    const target = await getPublishedVariantProductSlug(color);
    if (target && target !== slug) redirect(`/marcos/${encodeURIComponent(target)}?color=${encodeURIComponent(color)}`);
  }
  const [pricing, m] = await Promise.all([getStorePricing(), frameModel(slug)]);
  const solar = p.use === "solar", name = shortName(p.name), colors = colorsOf(p), base = p.pairBasePriceClp ?? null;
  const shown = new Set(colors.flatMap((c) => [c.front.url, c.back?.url]));
  const scenes = p.images.filter((m) => !shown.has(m.url));
  const floor = pricing.extras[pricing.startingTreatment];
  const lenses: ViewLens[] = solar || !base ? [] : (Object.keys(LENS_TEXT) as Treatment[]).filter((t) => pricing.extras[t] >= floor)
    .map((t) => ({ id: t, name: LENS_TEXT[t][0], note: LENS_TEXT[t][1], totalClp: base + pricing.extras[t] }));
  const measured = p.lensWidthMm != null && p.bridgeMm != null && p.templeMm != null;
  const specs = ([["Forma", shapeText(p.frameShape)], ["Material", p.material], ["Colores", colors.length > 1 ? colors.map((c) => c.name).join(", ") : p.color]] as const).filter(([, v]) => v);
  return (
    <>
      <ProductView id={p.id} slug={p.slug} name={name} solar={solar} colors={colors} scenes={scenes} lenses={lenses} priceClp={productPrice(p).amount} 
        model={m ? { url: m.model.glbUrl, variantId: m.model.variantId, spin: m.model.spin ?? null, note: m.review ? "Giro referencial, hecho a partir de las fotos. Todavía en revisión." : "Giro referencial, hecho a partir de las fotos." } : p.modelUrl ? { url: p.modelUrl, variantId: null, spin: null, note: "Modelo 3D referencial" } : null}
        initial={Math.max(0, colors.findIndex((c) => c.id === color))} kind={solar ? { label: "De sol", href: "/marcos?categoria=sol" } : { label: "Ópticos", href: "/marcos" }}>
        <div className="pv-more">
          <details open><summary>El marco</summary>
            {frameCopy(p.slug, p.description) && <p>{frameCopy(p.slug, p.description)}</p>}
            <dl>{specs.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
            {p.isSample && <p className="fine">Fotos retocadas a partir del marco real.</p>}
          </details>
          {!solar && <details><summary>Tu receta</summary><p>Puedes comprar y subirla después. Si le falta la distancia pupilar, te ayudamos a medirla. Si tu graduación necesita un cristal especial, te avisamos el precio antes de fabricar.</p><p><Link href="/guia" className="lnk">Cómo leer tu receta</Link></p></details>}
          <details><summary>Envío y pago</summary><p>Pagas con Mercado Pago, sin crear cuenta. Antes de pagar ves el total completo, con el envío sumado.</p><p><Link href="/cambios-y-garantia" className="lnk">Cambios, retracto y garantía</Link></p></details>
        </div>
      </ProductView>
      <section className="wrap mz" aria-labelledby="mz-title">
        <h2 id="mz-title">¿Es de tu porte?</h2>
        {measured && FRONTS[p.slug]
          ? <><p>Compara estos números con los que vienen impresos por dentro de la varilla de tus lentes actuales.</p><Measures src={FRONTS[p.slug]} name={name} lens={p.lensWidthMm!} bridge={p.bridgeMm!} temple={p.templeMm!} /></>
          : <p>Todavía no tenemos medido este marco y no te vamos a dar un número al ojo. <a className="lnk" href={`https://wa.me/56975512281?text=${encodeURIComponent(`Hola, ¿me pasan las medidas del marco ${name}?`)}`}>Pídenos las medidas</a></p>}
      </section>
      <Suspense fallback={null}><Related p={p} /></Suspense>
      <ComparisonBar />
    </>
  );
}

export default function ProductPage({ params, searchParams }: Props) {
  return <main className="st"><Suspense fallback={<p className="wrap pv-wait" role="status">Cargando el marco…</p>}><Detail params={params} searchParams={searchParams} /></Suspense></main>;
}
