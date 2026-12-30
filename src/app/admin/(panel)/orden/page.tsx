import type { Metadata } from "next";
import { Suspense } from "react";
import { SeoForm } from "@/components/admin/seo-form";
import { Empty, Loading, PageHead, Panel, Thumb } from "@/components/admin/ui";
import { getAdmin } from "@/lib/admin";
import { autoSeo, catalogOrder } from "@/lib/admin/seo";

export const metadata: Metadata = { title: "Orden y Google" };
async function List() {
  const admin = await getAdmin(), [products, seo] = await Promise.all([admin.products(), admin.seo()]), by = new Map(seo.map((s) => [s.productId, s]));
  const rows = catalogOrder(products.filter((p) => p.status !== "archived"), seo);
  if (!rows.length) return <Empty title="Aún no hay marcos">Crea el primero en Marcos y vuelve a ordenarlo.</Empty>;
  const own = rows.filter((p) => by.get(p.id)?.title || by.get(p.id)?.description).length;
  return (
    <Panel id="lista" title="Marcos, en el orden de la tienda" note={`${own ? `${own} con texto propio para Google; el resto usa` : "Todos usan"} uno automático con el nombre, los colores y el precio.`}>
      <ul className="pn-stock pn-order">{rows.map((p) => { const s = by.get(p.id); return (
        <li key={p.id}><details><summary><Thumb src={p.image} /><span><strong>{p.name}</strong><span className="pn-block pn-small pn-soft">{p.use === "solar" ? "Lentes de sol" : "Óptico"}{p.status === "draft" ? ", en borrador" : ""}{s?.tags.length ? `, ${s.tags.join(", ")}` : ""}</span></span><b>{s?.sortOrder ?? "–"}<small>lugar</small></b><em>Editar</em></summary>
          <SeoForm id={p.id} name={p.name} path={`marcos › ${p.slug}`} auto={autoSeo(p)} seo={s} /></details></li>); })}</ul>
    </Panel>
  );
}
export default function OrdenPage() {
  return <><PageHead title="Orden y Google" note="El lugar de cada marco en el catálogo, sus etiquetas para filtrar y el texto que se ve al buscarlo en Google." /><Suspense fallback={<Loading />}><List /></Suspense></>;
}
