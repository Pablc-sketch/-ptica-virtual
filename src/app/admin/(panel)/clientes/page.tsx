import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Empty, Loading, PageHead, Panel } from "@/components/admin/ui";
import { getStaff } from "@/lib/admin";
import { customers } from "@/lib/admin/analytics";
import { dateTime } from "@/lib/admin/dates";
import { clp } from "@/lib/format";

export const metadata: Metadata = { title: "Clientes" };
async function List() {
  const rows = customers(await (await getStaff()).orders()), again = rows.filter((c) => c.orders > 1).length;
  if (!rows.length) return <Empty title="Aún no hay clientes">Se agregan solos con su primera compra pagada.</Empty>;
  return (
    <Panel id="clientes" title={`${rows.length} ${rows.length === 1 ? "cliente" : "clientes"}`} note={`${again} ${again === 1 ? "ha comprado" : "han comprado"} más de una vez.`}>
      <div className="pn-stack"><table><thead><tr><th>Cliente</th><th>Contacto</th><th>Última compra</th><th className="num">Compras</th><th className="num">Total</th></tr></thead>
        <tbody>{rows.slice(0, 300).map((c) => <tr key={c.email}><td><Link href={`/admin/pedidos/${c.lastOrderId}`}><strong>{c.name}</strong></Link><small>{c.comuna}</small></td><td className="pn-wide">{c.phone}<small>{c.email}</small></td><td className="pn-hide">{dateTime(c.last)}</td><td className="num">{c.orders}<span className="pn-only-small"> {c.orders === 1 ? "compra" : "compras"}</span></td><td className="num"><strong>{clp(c.spent)}</strong></td></tr>)}</tbody></table></div>
      {rows.length > 300 && <p className="pn-soft pn-small">Se muestran los 300 más recientes. La planilla de pedidos los trae todos.</p>}
    </Panel>
  );
}
export default function ClientesPage() {
  return <><PageHead title="Clientes" note="Personas que compraron en la tienda online. Úsalos para atender su pedido, no para enviar publicidad que no pidieron." /><Suspense fallback={<Loading />}><List /></Suspense></>;
}
