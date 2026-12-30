import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Empty, Loading, PageHead, Panel, Thumb } from "@/components/admin/ui";
import { getAdmin } from "@/lib/admin";
import { productPrice } from "@/lib/product-price";

export const metadata: Metadata = { title: "Marcos" };
const LABEL = { draft: "Borrador", published: "Publicado", archived: "Archivado" } as const;
async function List() {
  const admin = await getAdmin(), rows = await admin.products();
  if (!rows.length) return <Empty title="Aún no hay marcos" action={<Link className="pn-btn" href="/admin/productos/nuevo">Crear el primero</Link>} />;
  return (
    <Panel id="marcos" title={`${rows.length} marcos`} end={!admin.demo && <Link href="/admin/productos/nuevo" className="pn-btn">Nuevo marco</Link>}>
      <div className="pn-stack"><table><thead><tr><th>Marco</th><th>Precio</th><th>Colores</th><th>Modelo 3D</th><th>Estado</th></tr></thead><tbody>{rows.map((p) => (
        <tr key={p.id}><td><span className="pn-frame"><Thumb src={p.image} /><span><Link href={`/admin/productos/${p.id}`}><strong>{p.name}</strong></Link><small>{p.use === "solar" ? "Lente de sol" : "Óptico"}{p.isSample ? ", muestra" : ""}</small></span></span></td>
          <td>{productPrice({ priceClp: p.framePriceClp, pairBasePriceClp: p.pairPriceClp, use: p.use }).text}</td><td className="pn-hide">{p.variants.length || "Sin cargar"}</td><td className="pn-hide">{p.model?.verified ? "En la tienda" : <Link href={`/admin/modelos/nuevo?marco=${p.id}`}>Crear</Link>}</td>
          <td><span className={`pn-status pn-${p.status === "published" ? "good" : p.status === "draft" ? "act" : "idle"}`}>{LABEL[p.status]}</span></td></tr>))}</tbody></table></div>
    </Panel>
  );
}
export default function ProductosAdminPage() { return <><PageHead title="Marcos" /><Suspense fallback={<Loading />}><List /></Suspense></>; }
