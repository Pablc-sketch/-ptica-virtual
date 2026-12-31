import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { moveStock, setMinStock } from "@/app/admin/panel-actions";
import { ActionForm } from "@/components/admin/action-form";
import { code, Empty, Level, Loading, PageHead, Panel, Swatch, Thumb } from "@/components/admin/ui";
import { getStaff } from "@/lib/admin";
import { dateTime } from "@/lib/admin/dates";
import { stockRows, type StockRow } from "@/lib/admin/stock";
import type { MovementKind } from "@/lib/admin/types";
import { clp } from "@/lib/format";

export const metadata: Metadata = { title: "Stock" };
const KIND: Record<MovementKind, string> = { entrada: "Entrada", salida: "Salida", ajuste: "Conteo", venta: "Venta", devolucion: "Devolución" };
const VIEWS: [string, string, (r: StockRow) => boolean][] = [
  ["todo", "Todo", () => true], ["atencion", "Por reponer", (r) => r.level === "quiebre" || r.level === "bajo"], ["con", "Con stock", (r) => r.level === "ok"], ["pedido", "Bajo pedido", (r) => r.level === "sin_control"],
];

async function Stock({ searchParams }: { searchParams: PageProps<"/admin/stock">["searchParams"] }) {
  const q = await searchParams, view = VIEWS.find(([k]) => k === q.ver) ?? VIEWS[0], only = typeof q.historial === "string" ? q.historial : undefined;
  const admin = await getStaff();
  const boss = admin.role === "admin", [products, items] = await Promise.all([admin.products(), admin.stock()]);
  const all = stockRows(products, items), byItem = new Map(all.flatMap((r) => (r.item ? [[r.item.id, r] as const] : [])));
  const focus = only && byItem.has(only) ? only : undefined, moves = await admin.movements(focus, focus ? 200 : 25);
  const units = items.reduce((a, i) => a + i.onHand, 0), valued = all.filter((r) => r.valueClp !== null), noCost = all.filter((r) => r.item && r.item.onHand > 0 && r.valueClp === null).length;
  const rows = all.filter(view[2]);
  const label = (r: StockRow) => `${r.product.name}${r.variant ? `, ${r.variant.name.toLowerCase()}` : ""}`;
  return (
    <>
      <dl className="pn-figs">
        <div className="pn-fig"><dt>Unidades</dt><dd>{units}</dd><p>En {items.length} {items.length === 1 ? "color controlado" : "colores controlados"}</p></div>
        <div className="pn-fig"><dt>Por reponer</dt><dd>{all.filter(VIEWS[1][2]).length}</dd><p>{all.filter((r) => r.level === "quiebre").length} sin unidades</p></div>
        {boss && <div className="pn-fig"><dt>Valor a costo</dt><dd>{clp(valued.reduce((a, r) => a + (r.valueClp ?? 0), 0))}</dd><p>{noCost ? `Falta el costo de ${noCost}` : "Plata puesta en marcos"}</p></div>}
        <div className="pn-fig"><dt>Bajo pedido</dt><dd>{all.filter((r) => r.level === "sin_control").length}</dd><p>Se compran al venderse</p></div>
      </dl>
      <Panel id="marcos" title="Por marco y color" note="Un color queda bajo pedido hasta que registras su primera entrada o conteo. Desde ahí cada venta pagada descuenta sola.">
        <nav className="pn-seg pn-tabs" aria-label="Filtrar stock">{VIEWS.map(([k, t, f]) => <Link key={k} href={k === "todo" ? "/admin/stock" : `/admin/stock?ver=${k}`} aria-current={k === view[0] ? "page" : undefined}>{t} {all.filter(f).length}</Link>)}</nav>
        {rows.length ? <ul className="pn-stock">{rows.map((r) => (
          <li key={r.key}><details>
            <summary><Thumb src={r.variant?.image ?? r.product.image} /><span><strong>{r.product.name}</strong><span className="pn-block pn-small pn-soft">{r.variant ? <><Swatch v={r.variant} />{r.variant.name}</> : "Sin colores cargados"}</span></span><Level l={r.level} /><b>{r.item ? r.item.onHand : "–"}{r.item && <small>aviso en {r.item.minStock}</small>}</b><em>Registrar</em></summary>
            <div className="pn-stock-body">
              <ActionForm action={moveStock.bind(null, r.key)} label="Registrar movimiento" reset once>
                <fieldset className="pn-radio"><legend className="sr-only">Tipo de movimiento</legend>
                  <label><input type="radio" name="kind" value="entrada" defaultChecked />Llegaron</label><label><input type="radio" name="kind" value="salida" />Salieron</label><label><input type="radio" name="kind" value="ajuste" />Conteo</label></fieldset>
                <div className="pn-fields"><label className="pn-field"><span>Unidades</span><input name="quantity" type="number" inputMode="numeric" min={0} max={10000} step={1} required /><small>En un conteo, las que tienes en la mano</small></label>
                  <label className="pn-field"><span>Motivo</span><input name="reason" maxLength={200} /><small>Obligatorio si salieron sin venta</small></label></div>
              </ActionForm>
              {r.item ? <div className="pn-gap">{boss && <ActionForm action={setMinStock.bind(null, r.item.id)} label="Guardar aviso" tone="quiet"><label className="pn-field"><span>Avisar cuando queden</span><input name="min" type="number" inputMode="numeric" min={0} max={1000} defaultValue={r.item.minStock} required /></label></ActionForm>}<Link href={`/admin/stock?historial=${r.item.id}#movimientos`}>Ver su historial</Link></div>
                : <p className="pn-soft pn-small">Hoy se pide a la importadora cuando alguien lo compra.</p>}
            </div>
          </details></li>))}</ul> : <Empty title={view[0] === "atencion" ? "Nada por reponer" : "No hay colores en este grupo"} />}
      </Panel>
      <Panel id="movimientos" title={focus ? `Historial de ${label(byItem.get(focus)!)}` : "Últimos movimientos"} end={focus && <Link className="pn-btn pn-btn-quiet" href="/admin/stock#movimientos">Ver todos</Link>}>
        {moves.length ? <div className="pn-stack"><table><thead><tr><th>Fecha</th><th>Marco</th><th>Movimiento</th><th className="num">Cambio</th><th className="num">Quedan</th></tr></thead><tbody>{moves.map((m) => { const r = byItem.get(m.itemId); return (
          <tr key={m.id}><td>{dateTime(m.createdAt)}</td><td className="pn-wide">{r ? label(r) : "Marco retirado"}</td><td className="pn-wide">{KIND[m.kind]}{m.orderId ? <>, <Link href={`/admin/pedidos/${m.orderId}`}>pedido {code(m.orderId)}</Link></> : m.reason ? `, ${m.reason.toLowerCase()}` : ""}</td><td className={`num ${m.delta < 0 ? "" : "pn-good"}`}>{m.delta > 0 ? "+" : m.delta < 0 ? "−" : ""}{Math.abs(m.delta)}</td><td className="num"><span className="pn-only-small">Quedan </span>{m.balance}</td></tr>); })}</tbody></table></div>
          : <Empty title="Sin movimientos">Registra una entrada o haz un conteo para empezar a controlar el stock.</Empty>}
      </Panel>
    </>
  );
}
export default function StockPage({ searchParams }: PageProps<"/admin/stock">) {
  return <><PageHead title="Stock" note="Marcos de la tienda online. Los que llevas a operativos siguen en Lentia." /><Suspense fallback={<Loading />}><Stock searchParams={searchParams} /></Suspense></>;
}
