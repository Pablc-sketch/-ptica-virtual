import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { resolveAlert, retryLentia } from "@/app/admin/panel-actions";
import { ActionForm } from "@/components/admin/action-form";
import { code, Empty, Loading, PageHead, Panel } from "@/components/admin/ui";
import { getAdmin } from "@/lib/admin";
import { dateTime, PERIODS, rangeFor, shortDay } from "@/lib/admin/dates";
import { alertText, cashTotals, JOB_LABEL, sortAlerts, verdict, type Verdict } from "@/lib/admin/reconcile";
import { clp } from "@/lib/format";

export const metadata: Metadata = { title: "Cuadre y avisos" };
const STATE: Record<Verdict["state"], [string, string]> = { cuadra: ["Cuadra", "good"], espera: ["Espera a Lentia", "act"], descuadra: ["No cuadra", "bad"] };
const SEE = [["", "Todos"], ["descuadra", "No cuadran"], ["espera", "En espera"], ["cuadra", "Cuadran"]] as const;
const Order = ({ id }: { id: string }) => <Link href={`/admin/pedidos/${id}`} prefetch={false}>Pedido {code(id)}</Link>;

async function Cuadre({ searchParams }: { searchParams: PageProps<"/admin/cuadre">["searchParams"] }) {
  const { periodo, ver } = await searchParams, admin = await getAdmin(), range = rangeFor(typeof periodo === "string" ? periodo : undefined, new Date());
  const cash = await admin.cash(range.from, range.to);
  if (!cash.ready) return <Empty title="Todavía no hay pagos que cuadrar">Esta pantalla se activa cuando la tienda nueva quede conectada a Mercado Pago y se actualice la base de datos.</Empty>;
  const open = sortAlerts(cash.alerts.filter((a) => !a.resolvedAt)), closed = cash.alerts.filter((a) => a.resolvedAt).slice(0, 10);
  const all = cash.rows.map((r) => ({ r, v: verdict(r) })), t = cashTotals(cash.rows), only = SEE.find(([k]) => k && k === ver)?.[0] ?? "", rows = all.filter((x) => !only || x.v.state === only);
  const href = (p: string, v: string) => `/admin/cuadre?periodo=${p}${v ? `&ver=${v}` : ""}`;
  return (
    <>
      <Panel id="avisos" title={open.length ? `Avisos por revisar (${open.length})` : "Avisos por revisar"} note="Un aviso solo se cierra cuando lo marcas tú. Cerrarlo no mueve dinero ni cambia el pedido.">
        {open.length ? <ul className="pn-alerts">{open.map((a) => <li key={a.id}><div><strong>{alertText(a.kind).title}</strong><p>{alertText(a.kind).todo}</p>{a.detail && <p className="pn-soft">{a.detail}</p>}<small><Order id={a.orderId} />, {dateTime(a.at)}</small></div>
          <ActionForm action={resolveAlert.bind(null, a.id)} label="Ya lo resolví" busy="Cerrando…" tone="quiet" /></li>)}</ul>
          : <Empty title="Sin avisos">Aquí aparecen los pagos dobles, los montos que no calzan, los reclamos y lo que Lentia no acepta.</Empty>}
        {closed.length > 0 && <details className="pn-more"><summary>Cerrados hace poco</summary><ul className="pn-plain">{closed.map((a) => <li key={a.id}>{alertText(a.kind).title}, <Order id={a.orderId} /> <small>{a.resolvedAt && dateTime(a.resolvedAt)}{a.resolvedBy && `, ${a.resolvedBy}`}</small></li>)}</ul></details>}
      </Panel>
      {cash.queue.length > 0 && <Panel id="lentia" title="Pendiente en Lentia" note="Lo que aún no llega se reintenta solo. Lo que Lentia rechazó espera que lo corrijas.">
        <ul className="pn-alerts">{cash.queue.map((j) => <li key={j.id}><div><strong>{JOB_LABEL[j.kind]}</strong><p>{j.status === "revisar" ? j.error ?? "Lentia no dio detalle." : j.attempts ? `Van ${j.attempts} ${j.attempts === 1 ? "intento" : "intentos"}. ${j.error ?? ""}` : "En la cola, por enviarse."}</p><small><Order id={j.orderId} /></small></div>
          {j.status === "revisar" && <ActionForm action={retryLentia.bind(null, j.id)} label="Enviar otra vez" busy="Enviando…" tone="quiet" />}</li>)}</ul>
      </Panel>}
      <nav className="pn-seg pn-tabs" aria-label="Período">{PERIODS.map((p) => <Link key={p.key} href={href(p.key, only)} aria-current={p.key === range.key ? "page" : undefined}>{p.label}</Link>)}</nav>
      <p className="pn-soft pn-small pn-range">Pedidos pagados del {shortDay(range.from)} al {shortDay(range.to)}.</p>
      {!t.orders ? <Empty title="No hay pagos en este período">Prueba con un período más largo.</Empty> : <>
        <dl className="pn-figs">
          <div className="pn-fig"><dt>Cobrado</dt><dd>{clp(t.charged)}</dd><p>{t.orders} {t.orders === 1 ? "pedido" : "pedidos"}</p></div>
          <div className="pn-fig"><dt>Devuelto</dt><dd>{clp(t.refunded)}</dd><p>Queda {clp(t.kept)}</p></div>
          <div className="pn-fig"><dt>Comisión de pago</dt><dd>{t.feeUnknown === t.orders ? "Sin datos" : clp(t.fee)}</dd><p>{t.feeUnknown ? `Falta en ${t.feeUnknown}` : "Informada por Mercado Pago"}</p></div>
          <div className="pn-fig"><dt>IVA incluido</dt><dd>{clp(t.iva)}</dd><p>19 %, sin lo devuelto</p></div>
        </dl>
        <Panel id="cuadre" title="Pedido por pedido" note={`${t.ok} ${t.ok === 1 ? "cuadra" : "cuadran"}, ${t.waiting} en espera y ${t.wrong} ${t.wrong === 1 ? "no cuadra" : "no cuadran"}. Se compara el pedido con Mercado Pago y con Lentia.`}
          end={<nav className="pn-seg" aria-label="Filtrar">{SEE.map(([k, l]) => <Link key={l} href={href(range.key, k)} aria-current={k === only ? "page" : undefined}>{l}</Link>)}</nav>}>
          {rows.length ? <div className="pn-stack"><table>
            <thead><tr><th>Pedido</th><th>Cuadre</th><th className="num">Cobrado</th><th className="num">Devuelto</th><th className="num">Comisión</th><th className="num">Neto</th><th>Lentia</th></tr></thead>
            <tbody>{rows.map(({ r, v }) => <tr key={r.orderId}>
              <td><Link href={`/admin/pedidos/${r.orderId}`} prefetch={false}><strong>{code(r.orderId)}</strong></Link><small>{dateTime(r.paidAt)}</small></td>
              <td className="pn-wide"><span className={`pn-status pn-${STATE[v.state][1]}`}>{STATE[v.state][0]}</span>{v.reasons.map((x) => <small key={x}>{x}</small>)}</td>
              <td className="num" data-l="Cobrado"><strong>{clp(r.chargedClp)}</strong></td><td className="num" data-l="Devuelto">{r.refundedClp ? clp(r.refundedClp) : "Nada"}</td><td className="num" data-l="Comisión">{r.feeClp === null ? "Sin dato" : clp(r.feeClp)}</td><td className="num" data-l="Neto">{r.netClp === null ? "Sin dato" : clp(r.netClp)}</td>
              <td className="pn-soft" data-l="Lentia">{r.folio ?? (r.lentia === "revisar" ? "Rechazada" : "Pendiente")}</td>
            </tr>)}</tbody></table></div> : <Empty title="Ninguno en este grupo" />}
        </Panel>
        <p className="pn-soft pn-small">El neto es lo que informa Mercado Pago después de su comisión, antes de devoluciones.</p></>}
    </>
  );
}
export default function CuadrePage({ searchParams }: PageProps<"/admin/cuadre">) {
  return <><PageHead title="Cuadre y avisos" note="Que lo cobrado, lo devuelto y lo anotado en Lentia digan lo mismo." /><Suspense fallback={<Loading />}><Cuadre searchParams={searchParams} /></Suspense></>;
}
