import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { moveOrder, refundPayment, saveOrderPrivate } from "@/app/admin/panel-actions";
import { ActionForm } from "@/components/admin/action-form";
import { code, Loading, PageHead, Panel, Status } from "@/components/admin/ui";
import { getStaff } from "@/lib/admin";
import { lensLabel, orderMargin, totalCost } from "@/lib/admin/analytics";
import { dateTime } from "@/lib/admin/dates";
import { allowedMoves, CARRIERS, isCorrection, moveLabel, needsNote, staffMoves, STATUS_LABEL, type OrderStatus } from "@/lib/admin/order-status";
import type { Order } from "@/lib/admin/types";
import { REFUND_LABEL, refundable, type OrderMoney } from "@/lib/admin/refunds";
import { clp } from "@/lib/format";

export const metadata: Metadata = { title: "Pedido" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const COSTS: [keyof Order["costs"], string][] = [["frame", "Marco"], ["lens", "Cristales"], ["packaging", "Empaque"], ["shipping", "Envío"], ["fee", "Comisión de pago"]];

function Move({ o, to, main }: { o: Order; to: OrderStatus; main: boolean }) {
  const note = needsNote(o.status, to);
  return (
    <ActionForm action={moveOrder.bind(null, o.id, o.status, to)} label={moveLabel(o.status, to)} tone={main ? "main" : to === "cancelled" ? "danger" : "quiet"}>
      {to === "shipped" && !isCorrection(o.status, to) && <div className="pn-fields">
        <label className="pn-field"><span>Transporte</span><select name="carrier" required defaultValue={o.carrier ?? ""}><option value="" disabled>Elegir</option>{CARRIERS.map((c) => <option key={c}>{c}</option>)}</select></label>
        <label className="pn-field"><span>Número de seguimiento</span><input name="tracking" defaultValue={o.tracking ?? ""} maxLength={40} pattern="[A-Za-z0-9\-]{4,40}" title="Solo letras, números y guiones" autoCapitalize="characters" /></label>
      </div>}
      {note && <label className="pn-field"><span>{to === "paid" && !isCorrection(o.status, to) ? "Cómo pagó" : "Motivo"}</span><input name="note" required maxLength={300} /></label>}
      {to === "cancelled" && o.paidAt && <p className="pn-small pn-soft">Cancelar no devuelve el dinero. Para devolverlo, usa Devolver dinero en esta misma página.{o.stockResult === "descontado" ? " Las unidades vuelven al stock." : ""}</p>}
    </ActionForm>
  );
}

/** Devolver dinero va aparte de cancelar: son decisiones distintas y cada una pide su confirmación. */
function Money({ o, m, demo }: { o: Order; m: OrderMoney; demo: boolean }) {
  return (
    <Panel id="devolver" title="Devolver dinero">
      {m.refunds.length > 0 && <ul className="pn-sum">{m.refunds.map((r) => <li key={r.id}><div><strong>{clp(r.amountClp)}</strong><small>{r.reason}</small></div><span className={r.status === "aprobada" ? "pn-good" : r.status === "rechazada" || r.status === "incierta" ? "pn-bad" : "pn-soft"}>{REFUND_LABEL[r.status]}<small>{dateTime(r.at)}</small></span></li>)}</ul>}
      {!m.ready ? <p className="pn-soft">Por ahora se devuelve desde Mercado Pago, buscando el pago {o.paymentId}. Cuando la compra nueva esté conectada se hará aquí.</p>
        : m.payments.map((p) => { const left = refundable(p, m.refunds); return left ? (
          <details key={p.id} className="pn-more"><summary>Devolver todo o una parte</summary>
            <ActionForm action={refundPayment.bind(null, o.id, p.id)} label="Devolver" busy="Devolviendo…" tone="danger" once>
              <div className="pn-fields"><label className="pn-field"><span>Cuánto, en pesos</span><input name="amount" inputMode="numeric" defaultValue={left} required /><small>Quedan {clp(left)} de {clp(p.amountClp)}</small></label><label className="pn-field"><span>Motivo</span><input name="reason" required minLength={3} maxLength={300} /><small>No escribas datos de salud</small></label></div>
              <label className="pn-check"><input type="checkbox" name="confirm" required />Confirmo la devolución a la misma cuenta o tarjeta con que pagó. No se puede deshacer{demo ? " (en esta prueba no se mueve dinero)" : ""}</label>
              <p className="pn-soft pn-small">{o.status === "paid" || o.status === "ordered" ? "Si devuelves todo, el pedido se cancela y sus unidades vuelven al stock." : "El pedido conserva su estado. Si te devuelven el marco, regístralo en Stock."}</p>
            </ActionForm></details>) : <p key={p.id} className="pn-soft">Ya se devolvió todo lo pagado.</p>; })}
    </Panel>
  );
}

async function Detail({ params }: { params: PageProps<"/admin/pedidos/[id]">["params"] }) {
  const { id } = await params;
  const admin = await getStaff(), boss = admin.role === "admin";
  const d = UUID.test(id) ? await admin.order(id) : null;
  if (!d) notFound();
  const { order: o, events, supplier } = d, moves = boss ? allowedMoves(o.status) : staffMoves(o.status), money = boss && o.paidAt ? await admin.money(o.id) : null, margin = orderMargin(o), cost = totalCost(o.costs), s = o.shipTo;
  const first = moves.find((m) => m !== "cancelled" && m !== "paid" && !isCorrection(o.status, m)), rest = moves.filter((m) => m !== first);
  const phone = o.buyerPhone.replace(/\D/g, "");
  return (
    <>
      <PageHead title={`Pedido ${code(o.id)}`} note={<>{o.quantity > 1 ? `${o.quantity} × ` : ""}{o.productName}{o.colorName ? `, ${o.colorName.toLowerCase()}` : ""}. {lensLabel(o.lens)}. {dateTime(o.createdAt)}</>}><Status s={o.status} /></PageHead>
      {o.stockResult === "faltante" && <p className="pn-callout pn-stop">Se pagó sin unidades suficientes en stock. Hay que pedir el marco antes de comprometer una fecha.</p>}
      {o.needsRx && (o.status === "paid" || o.status === "ordered") && <p className="pn-callout">Lleva cristales con receta. {boss ? <Link href="/admin/recetas">Revisa la receta</Link> : "Un administrador debe revisar la receta"} antes de fabricar.</p>}
      <div className="pn-two">
        <div>
          <Panel id="sigue" title="Qué sigue">
            {first ? <Move o={o} to={first} main /> : !rest.length ? <p className="pn-soft">Este pedido está cerrado.</p> : <p className="pn-soft">{o.status === "delivered" ? "El pedido ya se entregó." : "Mercado Pago avisa solo cuando entra el pago."}</p>}
            {rest.length > 0 && <details className="pn-more"><summary>Otros cambios</summary><div className="pn-moves">{rest.map((m) => <Move key={m} o={o} to={m} main={false} />)}</div></details>}
          </Panel>
          {boss && <Panel id="plata" title="Lo que deja este pedido" note="Costos en pesos, tal como los pagas. Se copian al momento del pago; aquí los corriges si algo salió distinto.">
            {o.status === "cancelled" && o.paidAt && <p className="pn-callout">Este pedido se canceló: no cuenta en ventas ni en margen. Los costos quedan de referencia; bórralos si no alcanzaste a gastarlos.</p>}
            {o.paidAt ? <>
              <dl className="pn-sum"><div><dt>Cobrado</dt><dd>{clp(o.totalClp)}</dd></div>{!!o.refundedClp && <div><dt>Devuelto</dt><dd>−{clp(o.refundedClp)}</dd></div>}<div><dt>Costos</dt><dd>{cost === null ? "Faltan datos" : `−${clp(cost)}`}</dd></div><div className="pn-total"><dt>Margen antes de impuestos</dt><dd>{margin === null ? "Sin calcular" : margin < 0 ? `−${clp(-margin)}` : clp(margin)}</dd></div></dl>
              <details className="pn-more" open={cost === null}><summary>{cost === null ? "Completar costos" : "Ver o corregir costos"}</summary>
                <ActionForm action={saveOrderPrivate.bind(null, o.id)} label="Guardar costos y nota" tone="quiet">
                  <div className="pn-fields">{COSTS.map(([k, t]) => <label key={k} className="pn-field"><span>{t}</span><input name={k} inputMode="numeric" defaultValue={o.costs[k] ?? ""} placeholder="Falta" /></label>)}</div>
                  <label className="pn-field"><span>Nota interna</span><textarea name="note" defaultValue={o.note ?? ""} maxLength={1000} /><small>Solo se ve en este panel. No escribas datos de salud.</small></label>
                </ActionForm>
              </details></> : <p className="pn-soft">Se calcula cuando el pedido está pagado.</p>}
          </Panel>}
          {money && <Money o={o} m={money} demo={admin.demo} />}
        </div>
        <div>
          <Panel id="despacho" title="Cliente y despacho">
            <dl className="pn-dl">
              <dt>Nombre</dt><dd>{o.buyerName}</dd><dt>Teléfono</dt><dd>{o.buyerPhone}</dd><dt>Correo</dt><dd>{o.buyerEmail}</dd>
              <dt>Dirección</dt><dd>{[s.street, s.street_number].filter(Boolean).join(" ")}{s.unit ? `, ${s.unit}` : ""}<br />{[s.comuna, s.region].filter(Boolean).join(", ")}{s.notes && <><br />{s.notes}</>}</dd>
              {o.carrier && <><dt>Transporte</dt><dd>{o.carrier}</dd></>}{o.tracking && <><dt>Seguimiento</dt><dd>{o.tracking}</dd></>}
              {o.paymentId && <><dt>Pago</dt><dd>Mercado Pago {o.paymentId}</dd></>}
              {boss && <><dt>Proveedor</dt><dd>{supplier ? `${supplier.supplierCode}${supplier.colorCode ? `, color ${supplier.colorCode}` : ""}${supplier.confirmed ? "" : " (por comprobar)"}` : "Sin código cargado"}</dd></>}
            </dl>
            {!admin.demo && phone.length >= 9 && <p className="pn-actions"><a className="pn-btn pn-btn-quiet" href={`https://wa.me/${phone}`} target="_blank" rel="noopener noreferrer">Escribir por WhatsApp</a></p>}
          </Panel>
          <Panel id="historial" title="Historial">
            <ol className="pn-log"><li>Pedido creado<small>{dateTime(o.createdAt)}</small></li>{events.map((e) => <li key={e.id}>{STATUS_LABEL[e.to]}{e.note && <>: {e.note}</>}<small>{dateTime(e.createdAt)}, {e.byPayment ? "aviso de Mercado Pago" : "desde el panel"}</small></li>)}</ol>
          </Panel>
        </div>
      </div>
    </>
  );
}
export default function PedidoPage({ params }: PageProps<"/admin/pedidos/[id]">) {
  return <><p className="pn-back"><Link href="/admin/pedidos">Volver a pedidos</Link></p><Suspense fallback={<Loading />}><Detail params={params} /></Suspense></>;
}
