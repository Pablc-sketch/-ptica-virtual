"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState, type CSSProperties } from "react";
import { FramePhoto } from "@/components/estudio/frame-photo";
import { addToCart, MAX_LINES } from "@/lib/cart";
import type { CatalogProduct } from "@/lib/catalog-types";
import { stockKey, unitPrice } from "@/lib/checkout/pricing";
import type { Availability, CheckoutExtras, LensChoice, LensTreatment } from "@/lib/checkout/types";
import { clp } from "@/lib/format";
import { TONES, toneFor } from "@/lib/studio";

export type Need = "lejos" | "cerca" | "pantalla" | "varias";
const NEEDS: { id: Need; name: string; note: string }[] = [
  { id: "lejos", name: "Ver de lejos", note: "Manejar, la calle, la tele. Con tu receta." },
  { id: "cerca", name: "Leer de cerca", note: "El celular, los libros, el trabajo fino. Con tu receta." },
  { id: "pantalla", name: "Solo para la pantalla", note: "Con filtro azul y sin aumento. No necesitas receta." },
  { id: "varias", name: "Lejos y cerca en un solo lente", note: "Bifocal o multifocal. Hay que medirte, así que se cotiza." },
];
const LENSES: { id: LensTreatment; name: string; note: string }[] = [
  { id: "basico", name: "Transparente", note: "Con tu graduación, sin tratamientos." },
  { id: "antirreflejo", name: "Antirreflejo", note: "Menos brillos de noche y frente a la pantalla. En las fotos se te ven los ojos." },
  { id: "filtro-azul", name: "Filtro azul", note: "Reduce el paso de luz azul. Deja un leve reflejo azulado." },
];
const STOCK: Record<Availability["state"], string> = { en_stock: "Disponible", ultimas: "Últimas unidades", por_encargo: "Se prepara a pedido", agotado: "Agotado en este color", sin_dato: "Confirmamos que haya de este color antes de que pagues" };
const WHATSAPP = "https://wa.me/56975512281?text=";

export function ChooseLens({ product: p, extras, floor, stock, initialColor, initialNeed, initialLens }: {
  product: CatalogProduct; extras: CheckoutExtras; floor: LensTreatment; stock: Record<string, Availability>; initialColor: string | null; initialNeed: Need | null; initialLens: LensTreatment | null;
}) {
  const router = useRouter(), id = useId(), looks = p.variants ?? [], solar = p.use === "solar", name = p.name.split(" · ")[0];
  const offered = LENSES.filter((l) => extras[l.id] >= extras[floor]);
  const [color, setColor] = useState(initialColor ?? looks[0]?.id ?? null), [need, setNeed] = useState<Need | null>(initialNeed);
  const [treatment, setTreatment] = useState<LensTreatment>(offered.some((l) => l.id === initialLens) ? initialLens! : floor), [full, setFull] = useState(false);
  const v = looks.find((x) => x.id === color), img = v?.front ?? p.images[0], colorName = v?.name ?? p.color;
  const there = stock[stockKey(p.id, color)] ?? { state: "sin_dato" as const, onHand: null }, out = there.state === "agotado";
  const lens: LensChoice | null = solar ? { kind: "sol" } : need === "pantalla" ? { kind: "sin_aumento", treatment: "filtro-azul" }
    : need === "lejos" || need === "cerca" ? { kind: "receta", use: need, treatment } : null;
  const price = lens && unitPrice(p, lens, extras), base = p.pairBasePriceClp ?? 0;
  // El precio de partida ya trae el tratamiento inicial: se muestra lo que suma cada elección.
  const first = base + (solar ? 0 : extras[floor]), more = price == null ? 0 : price - first;
  const quote = `${WHATSAPP}${encodeURIComponent(`Hola, quiero cotizar ${name}${colorName ? ` en ${colorName.toLowerCase()}` : ""} con cristales bifocales o multifocales.`)}`;

  return (
    <form className="cf" style={{ "--tone": TONES[toneFor(colorName)] } as CSSProperties} onSubmit={(e) => { e.preventDefault(); if (!lens) return; if (addToCart({ productId: p.id, variantId: color, lens, quantity: 1 })) router.push("/carrito"); else setFull(true); }}>
      <div className="cf-stage">
        <span className="sun" aria-hidden="true" />
        <FramePhoto key={img.url} src={img.url} alt={img.alt} sizes="(max-width: 960px) 100vw, 46vw" priority zoom className="pv-in" />
        <div className="cf-now"><p><strong>{name}</strong>{colorName}</p>{price != null && <p aria-hidden="true"><span>{solar ? "Lente de sol" : need === "pantalla" ? "Para la pantalla, filtro azul" : `${NEEDS.find((x) => x.id === need)?.name}, ${offered.find((l) => l.id === treatment)?.name.toLowerCase()}`}<small>Más envío</small></span><b>{clp(price)}</b></p>}</div>
      </div>
      <div className="cf-body">
        <h1>{solar ? "Elige tu color" : "Arma tus lentes"}</h1>
        {looks.length > 1 && (
          <fieldset className="pv-colors cf-step"><legend>Color <span>{colorName}</span></legend>
            <div>{looks.map((x) => (
              <label key={x.id} title={x.name} className={x.id === color ? "is-on" : ""}><input type="radio" name={`${id}c`} checked={x.id === color} onChange={() => setColor(x.id)} />
                <span style={{ "--tone": TONES[toneFor(x.name)] } as CSSProperties}><FramePhoto src={(x.front ?? p.images[0]).url} alt={x.name} sizes="120px" /></span></label>))}</div>
          </fieldset>)}
        <p className="cf-stock" role="status">{STOCK[there.state]}.</p>
        {!solar && (
          <fieldset className="cf-step"><legend>¿Para qué los quieres?</legend>
            <div className="opt">{NEEDS.map((x) => <label key={x.id} className={need === x.id ? "is-on" : ""}><input type="radio" name={`${id}n`} checked={need === x.id} onChange={() => setNeed(x.id)} /><span><strong>{x.name}</strong><small>{x.note}</small></span></label>)}</div>
          </fieldset>)}
        {(need === "lejos" || need === "cerca") && (
          <fieldset className="cf-step cf-new"><legend>¿Qué cristal?</legend>
            <div className="opt">{offered.map((x) => <label key={x.id} className={treatment === x.id ? "is-on" : ""}><input type="radio" name={`${id}t`} checked={treatment === x.id} onChange={() => setTreatment(x.id)} /><span><strong>{x.name}</strong><small>{x.note}</small></span><b>{x.id === floor ? "Incluido" : `+ ${clp(extras[x.id] - extras[floor])}`}</b></label>)}</div>
            <p className="fine">Fotocromáticos y polarizados se cotizan: <a className="lnk" href={`${WHATSAPP}${encodeURIComponent(`Hola, quiero cotizar ${name} con cristales fotocromáticos o polarizados.`)}`}>pregúntanos</a>. ¿Quieres ver el precio con tu graduación? <Link className="lnk" href={`/cotizar-receta?marco=${p.slug}`}>Calcúlalo aquí</Link>.</p>
          </fieldset>)}
        {!need && !solar && base > 0 && <p className="cf-from">El par parte en <b>{clp(first)}</b>, con marco y cristales. Aquí ves cómo cambia mientras eliges.</p>}
        {need === "varias" && <div className="cf-step cf-new cf-ask"><h2>Esto lo vemos contigo</h2><p>Para bifocales y multifocales necesitamos la distancia de cada ojo y la altura con el marco puesto. No se puede sacar de una foto, así que te cotizamos sin costo.</p><a href={quote} className="btn-solid">Pedir cotización por WhatsApp</a></div>}
        {lens && price != null && (
          <section className="cf-sum" aria-labelledby={`${id}s`}><h2 id={`${id}s`} className="sr-only">Tu par</h2>
            <dl aria-live="polite">
              <div><dt>{solar ? "Marco y cristales de color" : need === "pantalla" ? "Marco y filtro azul sin aumento" : `Marco y cristales con tu receta, ${offered[0].name.toLowerCase()}`}</dt><dd>{clp(need === "pantalla" ? price : first)}</dd></div>
              {need !== "pantalla" && more > 0 && <div><dt>{offered.find((l) => l.id === treatment)?.name} en vez de {offered[0].name.toLowerCase()}</dt><dd>+ {clp(more)}</dd></div>}
              <div><dt>Envío</dt><dd>Lo ves antes de pagar</dd></div>
              <div className="is-total"><dt>Tu par</dt><dd>{clp(price)}</dd></div>
            </dl>
            <button className="btn-buy" disabled={out}><span>{out ? "Agotado en este color" : "Agregar al carrito"}</span>{!out && <b>{clp(price)}</b>}</button>
            {/* Decreto que regula la exclusión del retracto: va junto al precio, destacado y no más chico que él. */}
            <p className="cf-law">{lens.kind === "receta" ? <><strong>Sin derecho a retracto:</strong> se fabrican con tu graduación. Si no salen como dice tu receta, los rehacemos o te devolvemos la plata. La garantía legal de 6 meses corre igual.</> : <><strong>Con derecho a retracto:</strong> tienes 10 días desde que los recibes para arrepentirte, sin uso.</>}</p>
            {lens.kind === "receta" && <p className="fine">Te pedimos la receta antes de pagar. Si escribes los números, sabes el precio al tiro. Si subes una foto, la revisamos primero y no te cobramos nada.</p>}
            {full && <p role="alert" className="cf-alert">Tu carrito ya tiene {MAX_LINES} lentes distintos. <Link href="/carrito" className="lnk">Revísalo</Link> antes de agregar otro.</p>}
          </section>)}
      </div>
      {lens && price != null && <div className="pv-bar"><span><strong>{name}</strong>{colorName}</span><button className="btn-buy" disabled={out}><span>{out ? "Agotado" : "Agregar"}</span><b>{clp(price)}</b></button></div>}
    </form>
  );
}
