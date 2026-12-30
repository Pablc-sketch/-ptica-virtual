import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { getStaff } from "@/lib/admin";
import { isOrderStatus, ORDER_STATUSES, STATUS_LABEL } from "@/lib/admin/order-status";
import { waitsRx, waitsStock } from "@/lib/admin/order-rx";
import { matchesOrder } from "@/lib/admin/search";
import { OrderTable } from "@/components/admin/order-table";
import { code, Empty, Loading, PageHead, Panel } from "@/components/admin/ui";

export const metadata: Metadata = { title: "Pedidos" };
const SIZE = 40;

async function List({ searchParams }: { searchParams: PageProps<"/admin/pedidos">["searchParams"] }) {
  const q = await searchParams, status = isOrderStatus(q.estado) ? q.estado : null, recipe = q.estado === "receta", loose = q.estado === "marco", special = recipe ? "receta" : loose ? "marco" : null, term = typeof q.buscar === "string" ? q.buscar.trim().slice(0, 80) : "";
  const admin = await getStaff(), all = (await admin.orders()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const found = all.filter((o) => matchesOrder(o, term, code(o.id))), waiting = found.filter(waitsRx), noStock = found.filter(waitsStock), rows = recipe ? waiting : loose ? noStock : found.filter((o) => !status || o.status === status);
  const page = Math.min(Math.max(1, Number(q.pagina) || 1), Math.max(1, Math.ceil(rows.length / SIZE)));
  const href = (p: { estado?: string | null; pagina?: number }) => { const u = new URLSearchParams(); const e = p.estado === undefined ? (special ?? status) : p.estado; if (e) u.set("estado", e); if (term) u.set("buscar", term); if (p.pagina && p.pagina > 1) u.set("pagina", String(p.pagina)); return `/admin/pedidos${u.size ? `?${u}` : ""}`; };
  if (!all.length) return <Empty title="Aún no hay pedidos">Cuando alguien compre en la tienda, el pedido aparecerá aquí con su pago, sus datos de despacho y lo que sigue.</Empty>;
  return (
    <>
      <form className="pn-filter" role="search">
        {(status || special) && <input type="hidden" name="estado" value={status ?? special!} />}
        <label className="pn-field"><span>Buscar por código, nombre, correo o seguimiento</span><input type="search" name="buscar" defaultValue={term} /></label>
        <button className="pn-btn pn-btn-quiet">Buscar</button>
      </form>
      <nav className="pn-seg pn-tabs" aria-label="Filtrar por estado">
        <Link href={href({ estado: null })} aria-current={!status && !special ? "page" : undefined}>Todos {found.length}</Link>
        {(waiting.length > 0 || recipe) && <Link href={href({ estado: "receta" })} aria-current={recipe ? "page" : undefined}>Receta por revisar {waiting.length}</Link>}
        {(noStock.length > 0 || loose) && <Link href={href({ estado: "marco" })} aria-current={loose ? "page" : undefined}>Marco por confirmar {noStock.length}</Link>}
        {ORDER_STATUSES.map((s) => { const n = found.filter((o) => o.status === s).length; return n || s === status ? <Link key={s} href={href({ estado: s })} aria-current={s === status ? "page" : undefined}>{STATUS_LABEL[s]} {n}</Link> : null; })}
      </nav>
      <Panel id="lista" title={recipe ? "Receta por revisar" : loose ? "Marco por confirmar" : status ? STATUS_LABEL[status] : "Todos los pedidos"} end={admin.role === "admin" && <a className="pn-btn pn-btn-quiet" href="/api/admin/pedidos/csv" download>Descargar planilla</a>}>
        {rows.length ? <OrderTable orders={rows.slice((page - 1) * SIZE, page * SIZE)} /> : <Empty title="Ningún pedido calza">Prueba con otra palabra o quita el filtro de estado.</Empty>}
        {rows.length > SIZE && <nav className="pn-pages" aria-label="Páginas">{page > 1 ? <Link className="pn-btn pn-btn-quiet" href={href({ pagina: page - 1 })}>Más nuevos</Link> : <span />}<span>{(page - 1) * SIZE + 1} a {Math.min(rows.length, page * SIZE)} de {rows.length}</span>{page * SIZE < rows.length ? <Link className="pn-btn pn-btn-quiet" href={href({ pagina: page + 1 })}>Más antiguos</Link> : <span />}</nav>}
      </Panel>
    </>
  );
}
export default function PedidosPage({ searchParams }: PageProps<"/admin/pedidos">) {
  return <><PageHead title="Pedidos" /><Suspense fallback={<Loading />}><List searchParams={searchParams} /></Suspense></>;
}
