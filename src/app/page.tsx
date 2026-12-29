import "./portada.css";
import Image from "next/image";
import Link from "next/link";
import { cache, Suspense } from "react";
import { FrameDuel } from "@/components/frame-duel";
import { FrameShelf } from "@/components/frame-shelf";
import { FrameTurn } from "@/components/frame-turn";
import { LensJourney } from "@/components/lens-journey";
import { Price } from "@/components/price";
import { TryBanner } from "@/components/try-banner";
import { getPublishedProducts } from "@/lib/catalog";
import { PRICES } from "@/lib/store-price";

const WHATSAPP = "https://wa.me/56975512281";
const PRICE_ROWS = [
  { name: "Con tu receta", clp: PRICES.optical, text: "Marco y cristales con antirreflejo, para lejos o para cerca.", href: "/configurar" },
  { name: "Con receta y filtro azul", clp: PRICES.blueLight, text: "Lo mismo, con filtro de luz azul en vez de antirreflejo.", href: "/configurar" },
  { name: "Para pantallas, sin aumento", clp: PRICES.screens, text: "Marco y cristales con filtro azul. No necesitas receta.", href: "/sin-aumento" },
  { name: "De sol", clp: PRICES.sun, text: "El par completo, con sus cristales de color y sin aumento.", href: "/marcos?categoria=sol" },
];
const STEPS = [
  ["Elige tu marco", "Filtra por forma o color y pruébatelo en una foto."],
  ["Manda tu receta", "Una foto o PDF desde tu cuenta. Solo la ves tú y quien la revisa."],
  ["Confirma el total", "Revisamos la receta y te decimos precio final, envío y plazo antes de que pagues."],
  ["Recíbelos en tu casa", "Preparamos los cristales y despachamos a tu dirección."],
];
const FAQ = [
  ["¿Y si mi receta no trae la distancia pupilar?", <>Igual puedes partir. Es la distancia entre tus pupilas y te ayudamos a obtenerla. <Link href="/guia#dp">Qué es la distancia pupilar</Link></>],
  ["¿El precio puede subir?", "Sí, si tu graduación necesita un cristal especial. Te avisamos antes de fabricar y decides tú."],
  ["¿Cuánto cuesta el envío?", "Se cobra aparte y depende de tu comuna. Te confirmamos el costo y el plazo junto con el total."],
  ["¿Hacen bifocales y multifocales?", <>Sí, pero se cotizan aparte: hay que medir con el marco puesto, y eso no se puede hacer con una selfie. <a href={WHATSAPP}>Pregunta por WhatsApp</a></>],
  ["¿Cómo pago?", <>Por ahora el pedido se cierra por WhatsApp. <a href={WHATSAPP}>Escríbenos</a></>],
] as const;

const loadProducts = cache(getPublishedProducts);

async function Duel() {
  const products = await loadProducts().catch(() => []);
  return products.length ? <FrameDuel products={products} /> : null;
}

async function Shelf() {
  let products;
  try { products = await loadProducts(); } catch { return <p className="container-page" role="status">No pudimos cargar los marcos. <Link href="/marcos">Abrir el catálogo</Link></p>; }
  return products.length ? <FrameShelf products={products} /> : null;
}

// Destaca el primer marco que tenga modelo 3D; mientras no haya ninguno, uno con fotos de sus dos lados.
async function Turn() {
  const products = await loadProducts().catch(() => []);
  const p = products.find((x) => x.modelUrl) ?? products.find((x) => x.slug === "sol-azzurra" && x.variants?.[0]?.back) ?? products.find((x) => x.variants?.[0]?.back);
  return p ? <FrameTurn p={p} /> : null;
}

export default function Home() {
  return (
    <main className="portada">
      <LensJourney />

      <Suspense fallback={<div id="elige" className="duel-wait container-page" role="status">Cargando marcos…</div>}><Duel /></Suspense>

      <section className="shelf-section" aria-labelledby="shelf-title">
        <h2 id="shelf-title" className="display container-page">O míralos de a uno</h2>
        <Suspense fallback={<div className="shelf-wait container-page" role="status">Cargando marcos…</div>}><Shelf /></Suspense>
      </section>

      <Suspense fallback={null}><Turn /></Suspense>

      <TryBanner />

      <section className="prices container-page" aria-labelledby="prices-title">
        <h2 id="prices-title" className="display">Cuánto cuestan</h2>
        <ul>
          {PRICE_ROWS.map((r) => <li key={r.name}><Link href={r.href}><span className="prices-name">{r.name}</span><span className="prices-text">{r.text}</span><Price clp={r.clp} /></Link></li>)}
        </ul>
        <p className="prices-note">Son precios iniciales del par completo. El envío se cobra aparte.</p>
      </section>

      <section className="steps container-page" aria-labelledby="steps-title">
        <h2 id="steps-title" className="display">Cómo se compra</h2>
        <ol>{STEPS.map(([t, d]) => <li key={t}><h3>{t}</h3><p>{d}</p></li>)}</ol>
      </section>

      <section className="screens" aria-labelledby="screens-title">
        <Image src="/products/ctx-optico-oslo-1.webp" alt="Marco Oslo negro sobre un escritorio, junto a un computador. Imagen ambientada" fill sizes="100vw" className="screens-photo" />
        <div className="container-page screens-in">
          <h2 id="screens-title" className="display">Todo el día frente a la pantalla</h2>
          <p>Lentes con filtro azul y sin aumento desde $38.000. Eliges el marco y listo, sin receta.</p>
          <Link href="/sin-aumento" className="btn">Elegir para pantallas</Link>
        </div>
        <span className="screens-tag">Imagen ambientada</span>
      </section>

      <section className="faq container-page" aria-labelledby="faq-title">
        <h2 id="faq-title" className="display">Antes de comprar</h2>
        <div>{FAQ.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}</div>
      </section>
    </main>
  );
}
