import Image from "next/image";
import Link from "next/link";
import { cache, Suspense } from "react";
import { Collections } from "@/components/estudio/collections";
import { ColorCloseup } from "@/components/estudio/color-closeup";
import { HeroStage, type HeroFrame } from "@/components/estudio/hero-stage";
import { Tile } from "@/components/estudio/tile";
import { getPublishedProducts } from "@/lib/catalog";
import type { CatalogProduct } from "@/lib/catalog-types";
import { clp } from "@/lib/format";
import { productPrice } from "@/lib/product-price";
import { getSiteContent, type SiteContent } from "@/lib/site-content";
import { getStorePricing } from "@/lib/store-price";
import { TONES, toneFor } from "@/lib/studio";

const WHATSAPP = "https://wa.me/56975512281";
const load = cache(() => getPublishedProducts().catch(() => [] as CatalogProduct[]));
const shortName = (n: string) => n.split(" · ")[0];

function look(p: CatalogProduct, color: string | null) {
  const v = p.variants?.find((x) => x.name === color) ?? p.variants?.[0];
  const front = v?.front ?? p.images[0];
  return { front, back: v?.back ?? null, color: v?.name ?? p.color, href: `/marcos/${p.slug}${v ? `?color=${v.id}` : ""}` };
}

async function Hero({ c }: { c: SiteContent }) {
  const [products, pricing] = await Promise.all([load(), getStorePricing()]);
  const frames = c.hero.slides.filter((s) => s.visible).flatMap((s): HeroFrame[] => {
    const p = products.find((x) => x.slug === s.productSlug);
    if (!p) return [];
    const l = look(p, s.color);
    return [{ id: s.id, word: s.word, tone: TONES[s.tone], src: l.front.url, alt: `Marco ${shortName(p.name)}${l.color ? `, ${l.color.toLowerCase()}` : ""}`, href: l.href, name: shortName(p.name), price: `${p.use === "solar" ? "De sol, desde" : "Con tu receta, desde"} ${productPrice(p).text.replace(/^Desde /, "")}`, scene: s.scene ?? null }];
  });
  const from = clp(pricing.pairBaseClp + pricing.extras[pricing.startingTreatment]);
  const copy = (
    <>
      <h1>{c.hero.title}</h1>
      <p>{c.hero.text.replace("{precio}", from)}</p>
      <div className="hs-cta"><Link href={c.hero.cta.href} className="btn-solid">{c.hero.cta.label}</Link>{c.hero.secondary && <Link href={c.hero.secondary.href} className="lnk">{c.hero.secondary.label}</Link>}</div>
    </>
  );
  return frames.length ? <HeroStage frames={frames} autoplayMs={c.hero.autoplayMs}>{copy}</HeroStage> : <section className="wrap hs-plain">{copy}</section>;
}

async function Showcase({ c }: { c: SiteContent }) {
  const products = await load();
  const opt = products.filter((p) => p.use !== "solar").length, sun = products.length - opt;
  const tiles = c.showcase.tiles.flatMap((t) => { const p = products.find((x) => x.slug === t.productSlug); return p ? [{ t, p, l: look(p, t.color) }] : []; });
  if (!tiles.length) return null;
  return (
    <section className="wrap sc" aria-labelledby="sc-title">
      <header><h2 id="sc-title">{c.showcase.title}</h2><p>{opt} marcos ópticos y {sun} de sol. <Link href="/marcos" className="lnk">Verlos todos</Link></p></header>
      <div className="sc-grid">
        {tiles.map(({ t, p, l }) => t.size === "escena" && t.media ? (
          <Link key={p.id} href={l.href} className="sc-scene">
            <span><Image src={t.media.src} alt={t.media.alt} fill sizes="(max-width: 760px) 100vw, 58vw" style={{ objectPosition: `${t.media.focal[0]}% ${t.media.focal[1]}%` }} />{t.media.staged && <small>Imagen ambientada</small>}</span>
            <span className="tl-meta"><strong>{shortName(p.name)}</strong><span>{productPrice(p).text}</span>{l.color && <small>{l.color}</small>}</span>
          </Link>
        ) : (
          <Tile key={p.id} href={l.href} name={shortName(p.name)} detail={l.color} price={productPrice(p).text} tone={TONES[toneFor(l.color)]} front={l.front.url} back={l.back?.url} alt={l.front.alt} sizes="(max-width: 760px) 100vw, 40vw" />
        ))}
      </div>
    </section>
  );
}

async function Closeup({ c }: { c: SiteContent }) {
  const p = (await load()).find((x) => x.slug === c.closeup.productSlug);
  const colors = (p?.variants ?? []).filter((v) => v.front).map((v) => ({ id: v.id, name: v.name, tone: TONES[toneFor(v.name)], src: v.front!.url, alt: v.front!.alt }));
  return p && colors.length > 1 ? <ColorCloseup title={c.closeup.title} text={c.closeup.text} href={`/marcos/${p.slug}`} colors={colors} /> : null;
}

async function Prices() {
  const p = await getStorePricing();
  const rows = [
    ["Con tu receta", "Marco y cristales antirreflejo, para lejos o para cerca.", p.pairBaseClp + p.extras.antirreflejo, "/configurar"],
    ["Con receta y filtro azul", "Lo mismo, con filtro de luz azul en vez de antirreflejo.", p.pairBaseClp + p.extras["filtro-azul"], "/configurar"],
    ["Para la pantalla", "Marco y cristales con filtro azul, sin aumento.", p.screensClp, "/sin-aumento"],
    ["De sol", "El par completo, con sus cristales de color.", p.sunClp, "/marcos?categoria=sol"],
  ] as const;
  return (
    <section className="wrap pr" aria-labelledby="pr-title">
      <h2 id="pr-title">Esto cuesta el par completo</h2>
      <ul>{rows.map(([n, d, v, h]) => <li key={n}><Link href={h}><strong>{n}</strong><span>{d}</span><b>{clp(v)}</b></Link></li>)}</ul>
      <p className="fine">Precios desde. El envío va aparte. Si tu graduación necesita un cristal especial, te damos el precio antes de cobrarte.</p>
    </section>
  );
}

const STEPS = [
  ["Elige tu marco", "Si dudas, míratelo puesto en una foto."],
  ["Manda tu receta", "Antes de pagar, para darte el precio con tu graduación."],
  ["Paga con el total a la vista", "Marco, cristales y envío, sin sorpresas al final."],
  ["Recíbelos en tu casa", "Montamos los cristales y te los despachamos."],
];
const FAQ = [
  ["Mi receta no trae la distancia pupilar", <>Parte igual. Es la distancia entre tus pupilas y te ayudamos a medirla. <Link href="/guia#dp" className="lnk">Cómo se mide</Link></>],
  ["¿El precio puede subir?", "Lo sabes antes de pagar. Si tu graduación necesita un cristal especial, primero te damos el precio y tú decides."],
  ["¿Hacen multifocales?", <>Sí, pero hay que medirte con el marco puesto, así que se cotizan aparte. <a href={WHATSAPP} className="lnk">Pregunta por WhatsApp</a></>],
  ["¿Puedo cambiarlos?", <>Los de sol y los sin aumento, dentro de 10 días. Los hechos con tu receta no se devuelven porque te gustó otro, pero sí si salieron mal. <Link href="/cambios-y-garantia" className="lnk">Cambios y garantía</Link></>],
] as const;

export default async function Home() {
  const c = await getSiteContent();
  const on = (id: SiteContent["sections"][number]["id"]) => c.sections.find((s) => s.id === id)?.visible !== false;
  return (
    <main className="st">
      {on("hero") && <Suspense fallback={<div className="hs hs-wait" role="status"><span className="sr-only">Cargando la portada</span></div>}><Hero c={c} /></Suspense>}
      {on("novedades") && <Suspense fallback={null}><Showcase c={c} /></Suspense>}
      {on("materiales") && <Suspense fallback={null}><Closeup c={c} /></Suspense>}
      {on("colecciones") && <section className="wrap cs" aria-labelledby="cs-title"><h2 id="cs-title">¿Qué andas buscando?</h2><Collections items={c.collections.filter((x) => x.visible)} /></section>}
      {on("probador") && (
        <section className="tr" aria-labelledby="tr-title">
          <div className="tr-photo"><Image src={c.portrait.src} alt={c.portrait.alt} fill sizes="(max-width: 860px) 100vw, 60vw" style={{ objectPosition: `${c.portrait.focal[0]}% ${c.portrait.focal[1]}%` }} />{c.portrait.staged && <small>Imagen ambientada</small>}</div>
          <div className="tr-copy"><h2 id="tr-title">Míratelos puestos</h2><p>Con la cámara o con una foto tuya. Todo pasa en tu equipo: no guardamos tu cara ni la mandamos a ninguna parte.</p><Link href="/probador" className="btn-solid is-light">Abrir el probador</Link></div>
        </section>
      )}
      {on("cristales") && <Suspense fallback={null}><Prices /></Suspense>}
      {on("pasos") && (
        <section className="wrap pq" aria-labelledby="pq-title">
          <div><h2 id="pq-title">De tu receta a tu casa</h2><ol>{STEPS.map(([t, d]) => <li key={t}><strong>{t}</strong><span>{d}</span></li>)}</ol></div>
          <div className="pq-faq">{FAQ.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}</div>
        </section>
      )}
    </main>
  );
}
