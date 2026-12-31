import type { Metadata } from "next";
import Link from "next/link";
import { after } from "next/server";
import { Suspense } from "react";
import { DemoNotice } from "@/components/demo-notice";
import { RefreshOrder } from "@/components/refresh-order";
import { SubmitButton } from "@/components/submit-button";
import { getCheckout } from "@/lib/checkout";
import { applyDemoPayment, demoOrder } from "@/lib/checkout/demo";
import { isDemo } from "@/lib/checkout/mode";
import { describeOrder, orderStep } from "@/lib/checkout/order-view";
import { isUuid, lensLabel } from "@/lib/checkout/pricing";
import type { OrderView } from "@/lib/checkout/types";
import { clp } from "@/lib/format";
import { flushLentia } from "@/lib/lentia-store";
import { getPayment, isTestAccount, paymentsEnabled } from "@/lib/mercadopago";
import { getSession } from "@/lib/session";
import { syncPayment } from "@/lib/store-orders";
import { createClient } from "@/lib/supabase/server";
import { cancelOrder, claimOrder, payAgain, simulateReview, simulateStock } from "../actions";
import { SendRx } from "../send-rx";

// El enlace lleva la llave del pedido: no se indexa ni se comparte con otros sitios al salir de aquí.
export const metadata: Metadata = { title: "Tu pedido", robots: { index: false, follow: false }, referrer: "no-referrer" };
const WHATSAPP = "https://wa.me/56975512281?text=";
const NOTICE: Record<string, [string, boolean]> = {
  pago: ["No pudimos abrir Mercado Pago. No se cobró nada; inténtalo de nuevo.", true], agotado: ["El marco se agotó mientras esperaba el pago. No se cobró nada.", true],
  stock: ["No pudimos confirmar que el marco siga disponible, así que no abrimos el cobro. Inténtalo en unos minutos.", true], cerrado: ["El pago en línea no está activo en este momento.", true],
  error: ["No pudimos completar esa acción. Inténtalo de nuevo.", true], guardado: ["Listo, el pedido quedó en tu cuenta.", false], revision: ["Tu receta todavía está por revisar, así que no abrimos el cobro.", true], marco: ["Todavía no confirmamos que el marco esté, así que no abrimos el cobro.", true],
};
const STEPS = ["Pago recibido", "En preparación", "En camino", "Entregado"];
const day = (v: string | null) => (v ? new Date(v).toLocaleDateString("es-CL", { timeZone: "America/Santiago", day: "numeric", month: "long" }) : "");

async function load(id: string, token: string, paymentId: string): Promise<OrderView | null> {
  if (!isDemo()) {
    // Al volver de Mercado Pago se consulta el pago en su API. Lo que diga la dirección no marca nada como pagado.
    if (paymentId && paymentsEnabled()) {
      const r = await syncPayment(paymentId);
      if (r.kind === "synced") after(() => flushLentia(r.orderId).catch(() => console.error("lentia_flush_failed")));
    }
    return getCheckout().order(id, token);
  }
  const o = await demoOrder(id, token);
  if (!o || !paymentId || !(await isTestAccount())) return o;
  const p = await getPayment(paymentId);
  if (p.kind !== "found" || p.payment.externalReference !== id || p.payment.currency !== "CLP" || p.payment.amount !== o.total) return o;
  const s = p.payment.status;
  return applyDemoPayment(o, s === "approved" ? "approved" : s === "rejected" || s === "cancelled" ? "rejected" : "pending");
}

/** Solo cuando el pedido espera una receta: se pidió otra, o entró el pago y ya no la teníamos. */
async function Prescription({ o, token }: { o: OrderView; token: string }) {
  // Un pedido anterior a esta versión no tiene el detalle por par: su receta llega por WhatsApp.
  if (!o.items.some((i) => i.kind === "receta" && i.lens && i.use)) return <p className="mt-8"><a className="btn" href={`${WHATSAPP}${encodeURIComponent(`Hola, envío la receta de mi pedido ${o.id.slice(0, 8).toUpperCase()}.`)}`}>Enviar mi receta por WhatsApp</a></p>;
  const supabase = await createClient(), [session, info] = await Promise.all([getSession(supabase), getCheckout().info()]);
  const { data: mine } = session.status === "user"
    ? await supabase.from("prescriptions").select("id, created_at").eq("user_id", session.user.id).neq("status", "needs_new_file").order("created_at", { ascending: false }).limit(10) : { data: null };
  return <SendRx id={o.id} token={token} limits={info.rxLimits} saved={(mine ?? []).map((r) => ({ id: r.id, label: `Enviada el ${day(r.created_at)}` }))}
    pairs={o.items.flatMap((i, n) => (i.kind === "receta" && i.lens && i.use ? [{ key: String(n + 1), title: i.name, detail: [i.color, lensLabel(i.kind, i.lens, i.use)].filter(Boolean).join(". "), treatment: i.lens, use: i.use }] : []))} />;
}
/** Vista de prueba: lo que haría administración en el panel. */
function DemoReview({ o, token }: { o: OrderView; token: string }) {
  const go = (extra: number | null, label: string) => <form action={simulateReview.bind(null, o.id, token, extra)}><SubmitButton busy="Un momento…" className="btn btn-ghost w-full">{label}</SubmitButton></form>;
  return <section className="box mt-8 max-w-md"><h2 className="text-xl">Prueba: revisa como si fueras la óptica</h2><div className="mt-3 grid gap-2">
    {o.stock_state === "por_confirmar" && <form action={simulateStock.bind(null, o.id, token)}><SubmitButton busy="Un momento…" className="btn btn-ghost w-full">Confirmar que el marco está</SubmitButton></form>}
    {o.rx_state === "por_revisar" && <>{go(0, "Confirmar el mismo precio")}{go(7000, `Subir ${clp(7000)} por par`)}{go(null, "Pedir otra receta")}</>}</div></section>;
}

async function Claim({ o, token }: { o: OrderView; token: string }) {
  if (o.claimed) return null;
  const session = await getSession(await createClient());
  if (session.status !== "user") return <p className="mt-6 text-sm text-muted">¿Quieres tener tus pedidos juntos? <Link href="/mi-cuenta" className="underline">Ingresa a tu cuenta</Link> y vuelve a este enlace para guardarlo.</p>;
  return <form action={claimOrder.bind(null, o.id, token)} className="mt-6"><SubmitButton busy="Guardando…" className="btn btn-ghost">Guardar en mi cuenta</SubmitButton></form>;
}

async function Pedido({ params, searchParams }: PageProps<"/pedido/[id]">) {
  const { id } = await params, q = await searchParams, one = (k: string) => (typeof q[k] === "string" ? (q[k] as string) : ""), token = one("t");
  const o = isUuid(id) && /^[0-9a-f]{20,64}$/.test(token) ? await load(id, token, one("payment_id") || one("collection_id")) : null;
  if (!o) return <div role="alert" className="max-w-xl"><h1 className="text-4xl">No encontramos ese pedido</h1><p className="mt-3 text-muted">Revisa que el enlace esté completo. También puedes buscarlo en los pedidos guardados en este equipo.</p><Link href="/pedido" className="btn mt-5">Mis pedidos</Link></div>;
  const s = describeOrder(o), step = orderStep(o), unpaid = o.status === "pending_payment" || o.status === "rejected", ref = id.slice(0, 8).toUpperCase(), notice = NOTICE[one("aviso")], paid = step >= 0, waits = o.rx_state === "por_revisar" || o.stock_state === "por_confirmar";
  return (
    <div className="grid gap-10 pb-16 lg:grid-cols-[1.4fr_1fr]">
      <div className="min-w-0">
        <p className="eyebrow">Pedido {ref}</p>
        <h1 className="mt-2 text-[clamp(34px,5vw,58px)] leading-tight">{s.title}</h1>
        <p className="mt-3 max-w-prose text-muted">{s.detail}</p>
        {notice && <p role={notice[1] ? "alert" : "status"} className="mt-4 border-l-2 border-olive pl-3 text-sm font-medium">{notice[0]}</p>}
        <div className="mt-5 flex flex-wrap items-end gap-3">
          {s.canPay && <form action={payAgain.bind(null, id, token)}><SubmitButton busy="Abriendo el pago…">Pagar {clp(o.total)}</SubmitButton></form>}
          {(s.canRefresh || waits) && !isDemo() && <RefreshOrder />}
        </div>
        {paid && <ol className="mt-8 grid gap-3 border-t border-line pt-6 sm:grid-cols-4" aria-label="Avance del pedido">
          {STEPS.map((x, i) => <li key={x} aria-current={i === step ? "step" : undefined} className={`border-t-2 pt-2 text-sm ${i <= step ? "border-olive" : "border-line text-muted"}`}>
            <span className={i === step ? "font-semibold" : ""}>{i === 2 && o.shipping_method === "retiro" ? "Listo para retirar" : x}</span><span className="block text-xs text-muted">{day([o.paid_at, null, o.shipped_at, o.delivered_at][i])}</span></li>)}
        </ol>}
        {(o.carrier || o.tracking) && <p className="mt-5">Envío por <strong>{o.carrier ?? "transporte"}</strong>{o.tracking && <>, código <strong className="select-all">{o.tracking}</strong></>}.</p>}
        {((unpaid && o.rx_state === "otra") || (o.status === "paid" && o.needs_prescription && !o.has_prescription)) && <Prescription o={o} token={token} />}
        {isDemo() && unpaid && waits && <DemoReview o={o} token={token} />}
        {paid && o.has_prescription && step < 2 && <p className="mt-6 text-sm">Ya tenemos tu receta para este pedido.</p>}
        {!isDemo() && <Claim o={o} token={token} />}
        {unpaid && o.payment_state !== "pendiente" && <details className="mt-6 text-sm"><summary className="cursor-pointer underline">Ya no lo quiero</summary><form action={cancelOrder.bind(null, id, token)} className="mt-3"><p className="mb-3">Cancelamos el pedido{o.needs_prescription && " y borramos tu receta"}. No se cobra nada.</p><SubmitButton busy="Cancelando…" className="btn btn-ghost">Cancelar pedido</SubmitButton></form></details>}
        <p className="mt-6 text-sm"><a className="underline" href={`${WHATSAPP}${encodeURIComponent(`Hola, necesito ayuda con mi pedido ${ref}.`)}`}>Ayuda con este pedido</a></p>
        <p className="mt-2 text-xs text-muted">Guarda este enlace: con él puedes volver a ver tu pedido. No lo compartas.</p>
      </div>
      <aside className="self-start box" aria-label="Detalle del pedido">
        <ul className="divide-y divide-line border-b border-line">
          {o.items.map((i, n) => <li key={n} className="flex justify-between gap-4 pb-3 pt-3 text-sm first:pt-0"><span>{i.quantity > 1 && `${i.quantity} × `}<strong>{i.name}</strong><span className="block text-muted">{[i.color, lensLabel(i.kind, i.lens, i.use)].filter(Boolean).join(". ")}</span></span><span className="whitespace-nowrap">{clp(i.line_total)}</span></li>)}
        </ul>
        <dl className="mt-4 grid grid-cols-[1fr_auto] gap-x-4 gap-y-2 text-sm [&_dd]:text-right">
          <dt>Subtotal</dt><dd>{clp(o.subtotal)}</dd><dt>{o.shipping_label ?? "Entrega"}</dt><dd>{o.shipping ? clp(o.shipping) : "Sin costo"}</dd>
          <dt className="border-t border-line pt-3 text-lg font-semibold">{paid ? "Pagado" : "Total"}</dt><dd className="border-t border-line pt-3 text-lg font-semibold">{clp(o.total)}</dd>
          {o.refunded > 0 && <><dt>Devuelto</dt><dd>{clp(o.refunded)}</dd></>}
        </dl>
        <p className="mt-4 text-xs text-muted">Pedido hecho el {day(o.created_at)}.</p>
      </aside>
    </div>
  );
}

export default function PedidoPage(props: PageProps<"/pedido/[id]">) {
  return (
    <main className="container-page py-10 md:py-14">
      <DemoNotice />
      <Suspense fallback={<p role="status" className="text-muted">Buscando tu pedido…</p>}><Pedido {...props} /></Suspense>
    </main>
  );
}
