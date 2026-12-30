import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Empty, Loading, PageHead, Panel, Thumb } from "@/components/admin/ui";
import { getAdmin } from "@/lib/admin";
import { dateTime } from "@/lib/admin/dates";
import { creditsToClp, DEFAULT_OPTIONS, estimateCredits, JOB_LABEL } from "@/lib/admin/model-options";
import { clp } from "@/lib/format";

export const metadata: Metadata = { title: "Motor 3D" };
async function Models() {
  const admin = await getAdmin(), [jobs, products, g, s] = await Promise.all([admin.jobs(), admin.products(), admin.generator(), admin.settings()]);
  const by = new Map(products.map((p) => [p.id, p])), live = products.filter((p) => p.model?.verified), each = estimateCredits(DEFAULT_OPTIONS), pesos = creditsToClp(each, s.creditClp);
  const need = (st: string) => (st === "revision" ? 0 : st === "borrador" || st === "incierto" ? 1 : st === "generando" || st === "enviando" ? 2 : 3);
  return (
    <>
      <dl className="pn-figs">
        <div className="pn-fig"><dt>Generador</dt><dd>{g.simulated ? "Simulado" : g.connected ? (g.problem ? "Con problema" : "Conectado") : "Sin conectar"}</dd><p>{g.simulated ? "No gasta ni usa Meshy" : g.problem ?? (g.connected ? "Meshy" : "Puedes subir archivos GLB")}</p></div>
        <div className="pn-fig"><dt>Créditos este mes</dt><dd>{g.usedThisMonth} de {s.creditCap}</dd><p>Tope que pusiste tú</p></div>
        <div className="pn-fig"><dt>Costo por modelo</dt><dd>{each} créditos</dd><p>{pesos === null ? "Falta el valor del crédito" : `Unos ${clp(pesos)}`}</p></div>
        <div className="pn-fig"><dt>En la tienda</dt><dd>{live.length} de {products.filter((p) => p.status === "published").length}</dd><p>{g.balance === null ? "Marcos con 3D aprobado" : `Quedan ${g.balance} créditos en Meshy`}</p></div>
      </dl>
      <Panel id="trabajos" title="Modelos" note="Cada modelo pasa por tu revisión. Hasta que lo apruebas, solo se ve aquí." end={<Link className="pn-btn" href="/admin/modelos/nuevo">Crear modelo</Link>}>
        {jobs.length ? <div className="pn-jobs">{[...jobs].sort((a, b) => need(a.status) - need(b.status)).map((j) => { const p = by.get(j.productId), tone = j.status === "aprobado" ? "good" : j.status === "fallido" || j.status === "incierto" ? "bad" : j.status === "revision" || j.status === "borrador" ? "act" : j.status === "rechazado" ? "idle" : "go"; return (
          <Link key={j.id} href={`/admin/modelos/${j.id}`} className="pn-job"><Thumb big src={j.frame?.posterUrl ?? p?.image ?? null} /><strong>{p?.name ?? "Marco retirado"}</strong><span className={`pn-status pn-${tone}`}>{JOB_LABEL[j.status]}</span><span className="pn-soft pn-small">{j.origin === "blender" ? "Hecho en Blender" : j.origin === "fotos" ? "Desde fotos" : "Archivo subido"}, {dateTime(j.createdAt)}</span></Link>); })}</div>
          : <Empty title="Todavía no hay modelos">Parte con un solo marco: tres fotos bastan para ver si el resultado te sirve.</Empty>}
      </Panel>
    </>
  );
}
export default function ModelosPage() {
  return <><PageHead title="Motor 3D" note="Convierte 3 o 4 fotos de un marco en un modelo que se puede girar. Es referencial: no sirve para medidas." /><Suspense fallback={<Loading />}><Models /></Suspense></>;
}
