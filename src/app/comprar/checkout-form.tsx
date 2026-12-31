"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { clearCart, rememberOrder } from "@/lib/cart";
import { ContactInput, PhoneInput } from "@/components/contact-input";
import { REGIONES, type Address } from "@/lib/addresses";
import type { CheckoutError, ShippingRate } from "@/lib/checkout/types";
import { focusRx, RxFields, useRx, type RxProblem, type SavedRx } from "@/components/rx-fields";
import { pairKey } from "@/lib/checkout/pricing";
import { DEFAULT_RX_LIMITS } from "@/lib/checkout/rx";
import { clp } from "@/lib/format";
import { useQuote } from "../carrito/cart-lines";
import { startCheckout, type FieldName } from "./actions";

const FIELD_TEXT: Record<FieldName, string> = {
  name: "Escribe tu nombre y apellido.", email: "Revisa tu correo. Ejemplo: nombre@correo.cl", phone: "Revisa tu celular: +569 y 8 dígitos.", region: "Elige tu región.", comuna: "Escribe tu comuna.",
  street: "Escribe tu calle.", street_number: "Escribe el número, o S/N si no tiene.", unit: "Usa hasta 40 caracteres.", notes: "Usa hasta 300 caracteres.", shipping: "Elige cómo quieres recibir tus lentes.", acepto: "Marca la casilla para continuar.",
};
export function errorText(e: CheckoutError): string {
  switch (e.code) {
    case "total_changed": return `El total cambió a ${clp(e.totalClp)}. Revisa el resumen y, si estás de acuerdo, envía de nuevo.`;
    case "out_of_stock": return "Uno de los marcos se acaba de agotar. No se cobró nada. Vuelve al carrito para cambiarlo.";
    case "stock_unknown": return "No pudimos confirmar que el marco esté disponible, así que no abrimos el cobro. Inténtalo en unos minutos.";
    case "payment": return "No pudimos abrir Mercado Pago. Tu pedido está guardado y no se cobró nada.";
    case "closed": return "El pago en línea no está activo en este momento. No se cobró nada.";
    case "too_many": return "Tienes varias compras sin pagar. Espera una hora o escríbenos.";
    case "shipping": return "Esa forma de entrega no está disponible para tu región. Elige otra.";
    case "contact": return "Revisa tus datos y la dirección.";
    case "items": return "Algo de tu carrito cambió. Vuelve al carrito y revísalo.";
    case "rx": return "Revisa tu receta: falta un dato o hay un número que no calza.";
    case "rx_file": return "No pudimos leer el archivo de tu receta. Sube otra foto o escríbela.";
    case "rx_storage": return "Ahora no podemos recibir fotos. Escribe tu graduación o mándanos la receta por WhatsApp.";
    case "rx_pending": return "Tu receta todavía está por revisar, así que no abrimos el cobro.";
    case "stock_pending": return "Todavía no confirmamos que el marco esté, así que no abrimos el cobro.";
    default: return "No pudimos iniciar la compra. No se cobró nada. Inténtalo de nuevo.";
  }
}

export type Account = { email: string; addresses: Address[]; prescriptions: SavedRx[] };

export function CheckoutForm({ rates, account }: { rates: ShippingRate[]; account: Account | null }) {
  const router = useRouter(), { items, quote, fresh, retry } = useQuote(), [pending, start] = useTransition(), form = useRef<HTMLFormElement>(null);
  const [saved, setSaved] = useState<Address | null>(account?.addresses.find((a) => a.is_default) ?? account?.addresses[0] ?? null);
  const [region, setRegion] = useState(saved?.region ?? "Metropolitana"), [method, setMethod] = useState(rates[0]?.id ?? "");
  const [invalid, setInvalid] = useState<FieldName | null>(null), [error, setError] = useState<CheckoutError | null>(null), [opening, setOpening] = useState(false);
  const [rxProblem, setRxProblem] = useState<RxProblem | null>(null);
  const priced = quote && !("failed" in quote) ? quote : null;
  const rx = useRx((priced?.cart.lines ?? []).flatMap(({ item: { lens, quantity }, ...l }) => (lens.kind !== "receta" ? [] : Array.from({ length: quantity }, (_, n) => (
    { key: pairKey(l.key, n + 1), title: quantity > 1 ? `${l.name}, par ${n + 1} de ${quantity}` : l.name, detail: [l.color, l.lensLabel].filter(Boolean).join(". "), treatment: lens.treatment, use: lens.use })))), priced?.rxLimits ?? DEFAULT_RX_LIMITS, account?.prescriptions ?? []);
  // Una llave por compra: el doble clic o reenviar el formulario devuelve el mismo pedido.
  const key = useRef<{ for: string; id: string } | null>(null);

  if (!items.length && !opening) return <div className="max-w-xl"><h2 className="text-3xl">Tu carrito está vacío</h2><Link href="/marcos" className="btn mt-5">Ver marcos</Link></div>;
  if (!quote) return <p role="status" className="text-muted">Calculando tu total…</p>;
  if ("failed" in quote) return <div role="alert"><p>No pudimos calcular el total.</p><button type="button" className="btn mt-4" onClick={retry}>Calcular de nuevo</button></div>;
  if (!quote.open) return <div className="max-w-xl"><h2 className="text-3xl">El pago en línea aún no está activo</h2><p className="mt-3 text-muted">Tu carrito queda guardado. Mientras tanto, te enviamos una cotización sin costo.</p><Link href="/cotizar" className="btn mt-5">Pedir cotización</Link></div>;

  const { cart } = quote, options = rates.filter((r) => r.region === null || r.region === region || r.method === "retiro");
  const rate = options.find((r) => r.id === method) ?? options[0], total = cart.subtotalClp + (rate?.priceClp ?? 0);
  // Sin saber si el marco está o con la receta por revisar, el pedido se envía y se paga después.
  const unsure = cart.lines.some((l) => l.availability.state === "sin_dato"), later = rx.review || unsure;
  const pickSaved = (id: string) => { const a = account?.addresses.find((x) => x.id === id) ?? null; setSaved(a); if (a) setRegion(a.region); };

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending || opening) return;
    const data = new FormData(e.currentTarget), signature = JSON.stringify([items, total, [...data.entries()], rx.stamp()]);
    rx.append(data);
    if (key.current?.for !== signature) key.current = { for: signature, id: crypto.randomUUID() };
    const id = key.current.id;
    setInvalid(null); setError(null); setRxProblem(null);
    start(async () => {
      const r = await startCheckout(data, items, id, total).catch(() => ({ ok: false as const, error: { code: "unavailable" as const } }));
      if (r.ok) {
        rememberOrder({ id: r.orderId, token: r.token, at: new Date().toISOString() });
        setOpening(true); clearCart(); window.location.assign(r.payUrl); return;
      }
      if ("rx" in r) { setRxProblem(r.rx); focusRx(rx, r.rx); return; }
      if ("field" in r) { setInvalid(r.field); (form.current?.elements.namedItem(r.field) as HTMLElement | null)?.focus?.(); return; }
      if (r.error.code === "payment" && "order" in r && r.order) {
        rememberOrder({ id: r.order.id, token: r.order.token, at: new Date().toISOString() });
        setOpening(true); clearCart(); router.push(`/pedido/${r.order.id}?t=${r.order.token}&aviso=pago`); return;
      }
      setError(r.error);
      if (r.error.code !== "unavailable") key.current = null; // ese intento se cerró; el próximo es otro
      if (["total_changed", "out_of_stock", "items"].includes(r.error.code)) retry();
    });
  }
  const bad = (f: FieldName) => ({ "aria-invalid": invalid === f || undefined, "aria-describedby": invalid === f ? `e-${f}` : undefined });
  const msg = (f: FieldName) => invalid === f && <span id={`e-${f}`} role="alert" className="mt-1 block text-sm font-medium text-olive">{FIELD_TEXT[f]}</span>;

  return (
    <form ref={form} onSubmit={submit} className="grid gap-10 pb-16 lg:grid-cols-[1.4fr_1fr]" aria-busy={pending || opening}>
      <div className="flex flex-col gap-9">
        <RxFields rx={rx} problem={rxProblem} />
        <fieldset className="grid gap-3 sm:grid-cols-2">
          <legend className="mb-3 text-2xl">Tus datos</legend>
          {!account && <p className="text-sm text-muted sm:col-span-2">Compras sin crear cuenta. Si ya tienes una, <Link href="/mi-cuenta" className="underline">ingresa</Link> para usar tus direcciones.</p>}
          <label className="sm:col-span-2">Nombre y apellido<ContactInput key={`n${saved?.id}`} format="name" name="name" defaultValue={saved?.recipient} required minLength={2} maxLength={120} autoComplete="name" className="field mt-1" {...bad("name")} />{msg("name")}</label>
          <label>Correo<ContactInput format="email" name="email" type="email" defaultValue={account?.email} required maxLength={254} autoComplete="email" className="field mt-1" {...bad("email")} />{msg("email")}</label>
          <label>Celular<PhoneInput key={`p${saved?.id}`} name="phone" defaultValue={saved?.phone} required className="field mt-1" {...bad("phone")} />{msg("phone")}</label>
        </fieldset>
        <fieldset>
          <legend className="mb-3 text-2xl">Entrega</legend>
          {rate?.method !== "retiro" && !!account?.addresses.length && <label className="mb-3 block">Dirección guardada
            <select className="field mt-1" value={saved?.id ?? ""} onChange={(e) => pickSaved(e.target.value)}>{account.addresses.map((a) => <option key={a.id} value={a.id}>{a.street} {a.street_number}, {a.comuna}</option>)}<option value="">Usar otra dirección</option></select></label>}
          {rates.some((r) => r.region) || rate?.method === "despacho" ? <label className="mb-3 block sm:max-w-xs">Región<select name="region" value={region} onChange={(e) => setRegion(e.target.value)} autoComplete="address-level1" className="field mt-1" {...bad("region")}>{REGIONES.map((r) => <option key={r}>{r}</option>)}</select>{msg("region")}</label> : null}
          <div className="grid gap-2" role="radiogroup" aria-label="Forma de entrega">
            {options.map((r) => (
              <label key={r.id} className={`lens-choice ${r.id === rate?.id ? "is-selected" : ""}`}>
                <input type="radio" name="shipping" value={r.id} checked={r.id === rate?.id} onChange={() => setMethod(r.id)} /><span className="flex-1">{r.label}</span><strong>{r.priceClp ? clp(r.priceClp) : "Sin costo"}</strong>
              </label>
            ))}
            {!options.length && <p role="alert" className="text-sm">Aún no tenemos entrega para esa región. Escríbenos y lo vemos contigo.</p>}
          </div>
          {msg("shipping")}
          {rate?.method === "despacho" && <div className="mt-4 grid gap-3 sm:grid-cols-2" key={`a${saved?.id}`}>
            <label>Comuna<ContactInput format="name" name="comuna" defaultValue={saved?.comuna} required minLength={2} maxLength={60} autoComplete="address-level2" className="field mt-1" {...bad("comuna")} />{msg("comuna")}</label>
            <label>Calle<ContactInput name="street" defaultValue={saved?.street} required minLength={2} maxLength={120} autoComplete="address-line1" className="field mt-1" {...bad("street")} />{msg("street")}</label>
            <label>Número<ContactInput format="number" name="street_number" defaultValue={saved?.street_number} required maxLength={20} className="field mt-1" {...bad("street_number")} />{msg("street_number")}</label>
            <label>Depto. o casa (opcional)<input name="unit" defaultValue={saved?.unit ?? ""} maxLength={40} autoComplete="address-line2" className="field mt-1" /></label>
          </div>}
          <label className="mt-3 block">Indicaciones (opcional)<input name="notes" maxLength={300} className="field mt-1" /></label>
        </fieldset>
      </div>
      <aside className="self-start box lg:sticky lg:top-28" aria-label="Resumen de la compra">
        <h2 className="text-2xl">Resumen</h2>
        <ul className="mt-4 divide-y divide-line border-y border-line">
          {cart.lines.map((l) => <li key={l.key} className="flex justify-between gap-4 py-3 text-sm"><span>{l.item.quantity > 1 && `${l.item.quantity} × `}<strong>{l.name}</strong><span className="block text-muted">{[l.color, l.lensLabel].filter(Boolean).join(". ")}</span></span><span className="whitespace-nowrap">{l.lineClp === null ? "" : clp(l.lineClp)}</span></li>)}
        </ul>
        <dl className="mt-4 grid grid-cols-[1fr_auto] gap-y-2 text-sm [&_dd]:pl-4 [&_dd]:text-right">
          <dt>Subtotal</dt><dd>{clp(cart.subtotalClp)}</dd><dt>{rate?.method === "retiro" ? "Retiro" : "Envío"}</dt><dd>{rate ? (rate.priceClp ? clp(rate.priceClp) : "Sin costo") : "Por definir"}</dd>
          <dt className="border-t border-line pt-3 text-lg font-semibold">{rx.review ? "Total estimado" : "Total"}</dt><dd className="border-t border-line pt-3 text-lg font-semibold" aria-live="polite">{clp(total)}</dd>
        </dl>
        {/* La norma pide el aviso antes de pagar, destacado y no más chico que el precio. */}
        <p className="cf-law">{items.some((i) => i.lens.kind === "receta") ? <><strong>Los lentes con tu receta van sin derecho a retracto</strong>, porque se fabrican con tu graduación. Si no salen como dice tu receta, los rehacemos o te devolvemos la plata. La garantía legal de 6 meses corre igual.</> : <><strong>Con derecho a retracto:</strong> tienes 10 días desde que los recibes para arrepentirte, sin uso.</>}</p>
        {(later || rx.pairs.length > 0) && <p className="mt-4 text-sm text-muted" aria-live="polite">{rx.review ? `Primero revisamos tu receta${unsure ? " y que el marco esté" : ""}. Ahora no se cobra nada. El precio puede subir según tus cristales: te lo damos por WhatsApp antes de pagar y tú decides.`
          : unsure ? "Primero confirmamos que el marco esté. Ahora no se cobra nada: te escribimos por WhatsApp y pagas desde tu pedido." : "Un profesional revisa tu receta antes de fabricar. Si algo no calza, te escribimos por WhatsApp."}</p>}
        <label className="mt-4 flex items-start gap-2 text-sm"><input type="checkbox" name="acepto" required className="mt-1 h-5 w-5 flex-none" {...bad("acepto")} /><span>Acepto que usen mis datos para procesar y entregar esta compra. Leí el <Link href="/privacidad" className="underline">aviso de privacidad</Link> y las <Link href="/condiciones" className="underline">condiciones de venta</Link>.</span></label>{msg("acepto")}
        {error && <p role="alert" className="mt-4 border-l-2 border-olive pl-3 text-sm font-medium">{errorText(error)} {["out_of_stock", "items"].includes(error.code) && <Link href="/carrito" className="underline">Volver al carrito</Link>}</p>}
        {!cart.ready && !error && <p role="alert" className="mt-4 text-sm">Hay algo por corregir en tu carrito. <Link href="/carrito" className="underline">Revísalo</Link>.</p>}
        <button className="btn mt-5 w-full" disabled={pending || opening || !rate || !cart.ready || !fresh || rx.busy}>{pending || opening ? (later ? "Enviando…" : "Abriendo el pago…") : later ? "Enviar pedido, sin pagar" : `Pagar ${clp(total)}`}</button>
        <p className="mt-3 text-xs text-muted">{later ? "Cuando esté confirmado, pagas en Mercado Pago." : "Pagas en Mercado Pago. Aquí no pedimos los datos de tu tarjeta."}</p>
      </aside>
    </form>
  );
}
