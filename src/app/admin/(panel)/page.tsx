import Link from "next/link";
import { Suspense } from "react";
import { getStaff } from "@/lib/admin";
import { netSale, totals } from "@/lib/admin/analytics";
import { ageDays, dayKey, rangeFor } from "@/lib/admin/dates";
import { isSale } from "@/lib/admin/order-status";
import { waitsRx, waitsStock } from "@/lib/admin/order-rx";
import { stockRows } from "@/lib/admin/stock";
import { clp } from "@/lib/format";
import { Empty, Loading, PageHead, Panel } from "@/components/admin/ui";
import { OrderTable } from "@/components/admin/order-table";

const s = (n: number, one: string, many: string) => (n === 1 ? one : many);

async function Today() {
  const admin = await getStaff();
  const boss = admin.role === "admin";
  const [orders, products, stock, jobs, pending, alerts] = await Promise.all([admin.orders(), admin.products(), admin.stock(), boss ? admin.jobs() : [], boss ? admin.pending() : { prescriptions: 0, quotes: 0, drafts: 0 }, boss ? admin.openAlerts() : 0]);
  const now = new Date(), month = rangeFor("30", now), today = dayKey(now);
  const by = (k: string) => orders.filter((o) => o.status === k);
  const paid = by("paid"), ordered = by("ordered"), shipped = by("shipped");
  const missing = orders.filter((o) => o.stockResult === "faltante" && (o.status === "paid" || o.status === "ordered")).length;
  const low = stockRows(products, stock).filter((r) => r.level === "quiebre" || r.level === "bajo"), out = low.filter((r) => r.level === "quiebre").length;
  const recipes = orders.filter(waitsRx).length, loose = orders.filter(waitsStock).length;
  const review = jobs.filter((j) => j.status === "revision").length;
  const oldest = paid.length ? Math.max(...paid.map((o) => ageDays(o.paidAt ?? o.createdAt, now))) : 0;
  const todo: [number, string, string, string, string][] = ([
    [alerts, s(alerts, "aviso de pago o de Lentia", "avisos de pagos o de Lentia"), "Dinero, stock o pedidos que no calzan", "/admin/cuadre", "Revisar"],
    [recipes, s(recipes, "pedido espera que revises su receta", "pedidos esperan que revises su receta"), "No pueden pagar hasta que confirmes el precio", "/admin/pedidos?estado=receta", "Revisar"],
    [loose, s(loose, "pedido espera que confirmes el marco", "pedidos esperan que confirmes el marco"), "No pueden pagar hasta saber que está", "/admin/pedidos?estado=marco", "Confirmar"],
    [paid.length, s(paid.length, "pedido pagado sin gestionar", "pedidos pagados sin gestionar"), oldest > 0 ? `El más antiguo se pagó hace ${oldest} ${s(oldest, "día", "días")}` : "Se pagaron hoy", "/admin/pedidos?estado=paid", "Gestionar"],
    [ordered.length, s(ordered.length, "pedido espera el marco", "pedidos esperan el marco"), "Despáchalos cuando llegue de la importadora", "/admin/pedidos?estado=ordered", "Ver pedidos"],
    [shipped.length, s(shipped.length, "despacho por confirmar", "despachos por confirmar"), "Revisa el seguimiento y confirma la entrega", "/admin/pedidos?estado=shipped", "Ver despachos"],
    [pending.prescriptions, s(pending.prescriptions, "receta por revisar", "recetas por revisar"), "No fabriques cristales antes de revisarla", "/admin/recetas", "Revisar"],
    [pending.quotes, s(pending.quotes, "cotización sin responder", "cotizaciones sin responder"), "", "/admin/cotizaciones", "Responder"],
    [low.length, s(low.length, "color con pocas unidades", "colores con pocas unidades"), out ? `${out} sin ninguna` : "Todavía queda al menos una de cada uno", "/admin/stock?ver=atencion", "Ver stock"],
    [review, s(review, "modelo 3D por revisar", "modelos 3D por revisar"), "No se ve en la tienda hasta que lo apruebes", "/admin/modelos", "Revisar"],
  ] as [number, string, string, string, string][]).filter(([n]) => n > 0);
  const t = totals(orders.filter((o) => isSale(o.status) && dayKey(o.paidAt ?? o.createdAt) >= month.from));
  const todaySales = orders.filter((o) => isSale(o.status) && dayKey(o.paidAt ?? o.createdAt) === today);
  return (
    <>
      <Panel id="pendiente" title="Pendiente" note={missing ? `${missing} ${s(missing, "pedido se vendió", "pedidos se vendieron")} sin unidades suficientes en stock.` : undefined}>
        {todo.length ? <ul className="pn-todo">{todo.map(([n, t1, t2, href, go]) => <li key={href}><Link href={href} className="pn-todo-row"><b>{n}</b><span><strong>{t1}</strong>{t2 && <small>{t2}</small>}</span><em>{go}</em></Link></li>)}</ul>
          : <Empty title="No hay nada pendiente">Aquí aparecen los pedidos por gestionar, las recetas por revisar y el stock bajo.</Empty>}
      </Panel>
      {boss && <dl className="pn-figs">
        <div className="pn-fig"><dt>Vendido hoy</dt><dd>{clp(todaySales.reduce((a, o) => a + netSale(o), 0))}</dd><p>{todaySales.length} {s(todaySales.length, "pedido", "pedidos")}</p></div>
        <div className="pn-fig"><dt>Últimos 30 días</dt><dd>{clp(t.sales)}</dd><p>{t.orders} {s(t.orders, "pedido pagado", "pedidos pagados")}</p></div>
        <div className="pn-fig"><dt>Margen, 30 días</dt><dd>{t.margin === null ? "Sin datos" : clp(t.margin)}</dd><p>{t.uncosted ? `Faltan costos en ${t.uncosted}` : "Antes de impuestos"}</p></div>
        <div className="pn-fig"><dt>Compra promedio</dt><dd>{t.average === null ? "Sin datos" : clp(t.average)}</dd><p><Link href="/admin/analisis" prefetch={false}>Ver análisis</Link></p></div>
      </dl>}
      <Panel id="ultimos" title="Últimos pedidos" end={<Link href="/admin/pedidos" className="pn-btn pn-btn-quiet">Ver todos</Link>}>
        {orders.length ? <OrderTable orders={[...orders].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 6)} /> : <Empty title="Aún no hay pedidos">El primero aparecerá aquí apenas alguien compre en la tienda.</Empty>}
      </Panel>
    </>
  );
}
export default function AdminPage() {
  return <><PageHead title="Hoy" /><Suspense fallback={<Loading />}><Today /></Suspense></>;
}
