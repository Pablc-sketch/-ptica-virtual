import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { askRx, confirmRx, confirmStock, moveOrder, refundPayment, saveOrderPrivate } from "@/app/admin/panel-actions";
import { ActionForm } from "@/components/admin/action-form";
import { code, Loading, PageHead, Panel, Status } from "@/components/admin/ui";
import { getStaff } from "@/lib/admin";
import { lensLabel, orderMargin, totalCost } from "@/lib/admin/analytics";
import { dateTime } from "@/lib/admin/dates";
import { allowedMoves, CARRIERS, isCorrection, moveLabel, needsNote, staffMoves, STATUS_LABEL, type OrderStatus } from "@/lib/admin/order-status";
import type { Order } from "@/lib/admin/types";
import { REFUND_LABEL, refundable, type OrderMoney } from "@/lib/admin/refunds";
import { power, RX_LOG_LABEL, RX_REASON_ADMIN, RX_STATE_LABEL, waitsRx, waitsStock, type OrderRx } from "@/lib/admin/order-rx";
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

/** La receta se abre a propósito: cada vez queda anotado quién la vio. */
function Recipe({ o, rx }: { o: Order; rx: OrderRx }) {
  const wait = waitsRx(o);
  return (
    <Panel id="receta" title="Receta" note={RX_STATE_LABEL[rx.state]}>
      {rx.message && <p className="pn-soft">Se le pidió: {rx.message}</p>}
      {rx.items.map((i) => (
        <div key={i.id} className="pn-rx">
          <p><strong>{i.quantity > 1 ? `${i.quantity} × ` : ""}{i.name}</strong>{i.color ? `, ${i.color.toLowerCase()}` : ""}. {lensLabel(i.lens)}, para {i.use}.</p>
          {i.source === "escrita" && <table><thead><tr><th>Ojo</th><th className="num">Esfera</th><th className="num">Cilindro</th><th className="num">Eje</th>{i.use === "cerca" && <th className="num">Adición</th>}</tr></thead>
            <tbody>{([["Derecho", i.od], ["Izquierdo", i.oi]] as const).map(([n, e]) => <tr key={n}><td>{n}</td><td className="num">{power(e.sph)}</td><td className="num">{power(e.cyl) || "No"}</td><td className="num">{e.cyl ? `${e.axis}°` : "No"}</td>{i.use === "cerca" && <td className="num">{power(e.add) || "Falta"}</td>}</tr>)}</tbody></table>}
          {i.source === "escrita" && <p className="pn-small pn-soft">Distancia pupilar: {i.pd ? `${i.pd} mm` : "no la puso"}.{i.prism ? " Indica prisma." : ""} La escribió quien compra: compárala con el papel antes de fabricar.</p>}
          {i.hasFile && <p><a className="pn-btn pn-btn-quiet" href={`/api/admin/pedidos/receta/${i.id}`} target="_blank" rel="noopener noreferrer">Abrir la foto</a></p>}
          {i.source === "cuenta" && <p>{i.prescriptionId ? <Link href="/admin/recetas">Ver la receta de su cuenta</Link> : "Borró esa receta de su cuenta. Pídele otra."}</p>}
          {!i.source && <p className="pn-soft">La receta no está guardada.</p>}
          {i.reason && wait && <p className="pn-small">{RX_REASON_ADMIN[i.reason]}</p>}
        </div>))}
      {wait && <>
        <ActionForm action={confirmRx.bind(null, o.id, o.totalClp)} label={o.paidAt ? "Dar por revisada" : "Confirmar precio"}>
          {!o.paidAt && <div className="pn-fields">{rx.items.map((i) => <label key={i.id} className="pn-field"><span>Precio del par{rx.items.length > 1 ? ` ${i.name}` : ""}, con marco</span><input name={`precio:${i.id}`} inputMode="numeric" defaultValue={i.unitClp} required /><small>Publicado: {clp(i.unitClp)}</small></label>)}</div>}
          <label className="pn-check"><input type="checkbox" name="confirm" required />Revisé la receta{o.paidAt ? "" : " y este es el precio final. Recién ahora podrá pagar"}</label>
        </ActionForm>
        <details className="pn-more"><summary>No se lee o falta un dato</summary><ActionForm action={askRx.bind(null, o.id)} label="Pedir otra" tone="quiet">
          <label className="pn-field"><span>Qué le falta</span><input name="message" required minLength={5} maxLength={200} /><small>Lo lee quien compró. No escribas la graduación. La receta actual se borra.</small></label></ActionForm></details>
        <p className="pn-small pn-soft">La tienda no manda avisos sola: escríbele por WhatsApp para que vuelva a su pedido.</p>
      </>}
      {rx.log.length > 0 && <details className="pn-more"><summary>Quién la ha visto</summary><ol className="pn-log">{rx.log.map((l, n) => <li key={n}>{RX_LOG_LABEL[l.action] ?? l.action}<small>{dateTime(l.at)}{l.who ? `, ${l.who}` : ""}</small></li>)}</ol></details>}
    </Panel>
  );
}

async function Detail({ params, searchParams }: Pick<PageProps<"/admin/pedidos/[id]">, "params" | "searchParams">) {
  const { id } = await params, open = (await searchParams).receta === "1";
  const admin = await getStaff(), boss = admin.role === "admin";
  const d = UUID.test(id) ? await admin.order(id) : null;
  if (!d) notFound();
  const { order: o, events, supplier, lines = [] } = d, moves = (boss ? allowedMoves(o.status) : staffMoves(o.status)).filter((m) => m !== "paid" || o.paidAt || (!waitsStock(o) && o.rxState !== "por_revisar" && o.rxState !== "otra")), money = boss && o.paidAt ? await admin.money(o.id) : null, rx = boss && open && o.needsRx ? await admin.orderRx(o.id) : null, margin = orderMargin(o), cost = totalCost(o.costs), s = o.shipTo;
  const first = moves.find((m) => m !== "cancelled" && m !== "paid" && !isCorrection(o.status, m)), rest = moves.filter((m) => m !== first);
  const phone = o.buyerPhone.replace(/\D/g, "");
  return (
    <>
      <PageHead title={`Pedido ${code(o.id)}`} note={<>{o.quantity > 1 ? `${o.quantity} × ` : ""}{o.productName}{o.colorName ? `, ${o.colorName.toLowerCase()}` : ""}. {lensLabel(o.lens)}. {dateTime(o.createdAt)}</>}><Status s={o.status} /></PageHead>
      {o.stockResult === "faltante" && <p className="pn-callout pn-stop">Se pagó sin unidades suficientes en stock. Hay que pedir el marco antes de comprometer una fecha.</p>}
      {waitsRx(o) && !rx && <p className="pn-callout">{o.paidAt ? "Está pagado y" : "No se ha cobrado:"} falta revisar su receta{o.paidAt ? "" : " y confirmar el precio"}. {boss ? <Link href={`/admin/pedidos/${o.id}?receta=1#receta`}>Abrir la receta</Link> : "Lo hace un administrador."}</p>}
      {o.rxState === "otra" && o.status !== "cancelled" && <p className="pn-callout">Se le pidió otra receta y todavía no la manda.</p>}
      {o.needsRx && !waitsRx(o) && o.rxState !== "otra" && !rx && (o.status === "paid" || o.status === "ordered") && <p className="pn-callout">Lleva cristales con receta. {boss ? <Link href={`/admin/pedidos/${o.id}?receta=1#receta`}>Revisa la receta</Link> : "Un administrador debe revisar la receta"} antes de fabricar.</p>}
      <div className="pn-two">
        <div>
          {waitsStock(o) && <Panel id="marco" title="¿Está el marco?" note={o.paidAt ? "Se pagó sin confirmarlo." : "No se ha cobrado."}>
            <p>No tiene stock cargado en la tienda ni en Lentia. Búscalo antes de confirmar{o.paidAt ? "" : ": recién ahí podrá pagar"}.</p>
            <ActionForm action={confirmStock.bind(null, o.id)} label="Sí, está" />
            <p className="pn-small pn-soft">Si no está, {boss ? "cancela el pedido" : "pide a un administrador que cancele el pedido"}{o.paidAt ? " y devuelve el dinero" : ""}. La tienda no manda avisos sola: escríbele por WhatsApp.</p>
          </Panel>}
          {rx && <Recipe o={o} rx={rx} />}
          {lines.length > 1 && <Panel id="lleva" title="Qué lleva"><ul className="pn-sum">{lines.map((l, n) => <li key={n}><div><strong>{l.quantity > 1 ? `${l.quantity} × ` : ""}{l.name}{l.color ? `, ${l.color.toLowerCase()}` : ""}</strong><small>{l.lens}{l.unknownStock ? ". Sin stock cargado" : ""}</small></div><span>{clp(l.totalClp)}</span></li>)}</ul></Panel>}
          <Panel id="sigue" title="Qué sigue">
            {first ? <Move o={o} to={first} main /> : !rest.length ? <p className="pn-soft">Este pedido está cerrado.</p> : <p className="pn-soft">{o.status === "delivered" ? "El pedido ya se entregó." : waitsStock(o) ? "Confirma que el marco está. Después podrá pagar." : waitsRx(o) ? "Revisa la receta y confirma el precio. Después podrá pagar." : "Mercado Pago avisa solo cuando entra el pago."}</p>}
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
export default function PedidoPage({ params, searchParams }: PageProps<"/admin/pedidos/[id]">) {
  return <><p className="pn-back"><Link href="/admin/pedidos">Volver a pedidos</Link></p><Suspense fallback={<Loading />}><Detail params={params} searchParams={searchParams} /></Suspense></>;
}
