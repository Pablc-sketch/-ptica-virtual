import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { reviewModelJob, submitModelJob } from "@/app/admin/panel-actions";
import { ActionForm } from "@/components/admin/action-form";
import { JobProgress, ModelReview } from "@/components/admin/model-review";
import { Loading, PageHead, Panel } from "@/components/admin/ui";
import { getAdmin } from "@/lib/admin";
import { GLB_HEAVY_BYTES, megabytes } from "@/lib/admin/glb";
import { creditsToClp, JOB_LABEL, PHOTO_SLOTS, PRICES_READ_ON, REVIEW_CHECKS } from "@/lib/admin/model-options";
import { MM_LABEL } from "@/lib/model3d/frame-model";
import { clp } from "@/lib/format";

export const metadata: Metadata = { title: "Modelo 3D" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function Job({ params }: { params: PageProps<"/admin/modelos/[id]">["params"] }) {
  const { id } = await params, admin = await getAdmin(), j = UUID.test(id) ? await admin.job(id) : null;
  if (!j) notFound();
  const [products, s, g] = await Promise.all([admin.products(), admin.settings(), admin.generator()]);
  const p = products.find((x) => x.id === j.productId), name = p?.name ?? "Marco retirado", credits = j.estimatedCredits ?? 0, pesos = creditsToClp(credits, s.creditClp), over = g.usedThisMonth + credits > s.creditCap;
  const photos = j.photos.filter(Boolean), example = admin.demo && !j.frame, f = j.frame;
  return (
    <>
      <PageHead title={name} note={`${JOB_LABEL[j.status]}. ${j.origin === "blender" ? "Hecho en Blender" : j.origin === "fotos" ? `Desde ${j.photos.length} fotos` : "Archivo subido"}.`} />
      {j.error && <p className="pn-callout pn-stop">{j.error}</p>}
      {j.status === "borrador" && <Panel id="costo" title="Confirmar el gasto">
        <p className="pn-cost">{credits} créditos</p>
        <p className="pn-soft pn-gapless">{pesos === null ? "Sin valor en pesos: anota cuánto te cuesta un crédito en Precios y costos." : `Unos ${clp(pesos)} con el valor que anotaste.`} Llevas {g.usedThisMonth} de {s.creditCap} este mes. Tarifa de Meshy leída el {PRICES_READ_ON}.</p>
        <p className="pn-callout">El generador puede inventar lo que no se ve en las fotos. Si el resultado no sirve, los créditos no vuelven.</p>
        {g.connected && !over ? <ActionForm action={submitModelJob.bind(null, j.id, credits)} label={`Generar y gastar ${credits} créditos`} busy="Enviando…"><label className="pn-check"><input type="checkbox" name="confirm" required />Acepto gastar {credits} créditos en este modelo{admin.demo ? " (en esta prueba no se gasta nada)" : ""}</label></ActionForm>
          : <p>{over ? <>Pasa tu tope mensual. <Link href="/admin/precios">Cambiar el tope</Link></> : <>Falta conectar Meshy. Mientras tanto, <Link href="/admin/modelos/nuevo">sube un archivo 3D</Link>.</>}</p>}
      </Panel>}
      {(j.status === "enviando" || j.status === "generando") && <Panel id="avance" title="Generando el modelo"><JobProgress id={j.id} initial={j.progress} /></Panel>}
      {j.status === "incierto" && <Panel id="incierto" title="No se sabe si Meshy lo creó"><p>Entra a tu cuenta de Meshy y busca el modelo. Si está, descárgalo como GLB y <Link href="/admin/modelos/nuevo">súbelo aquí</Link>. Repetirlo sin mirar podría cobrarte dos veces.</p></Panel>}
      {j.draftUrl && (j.status === "revision" || j.status === "aprobado" || j.status === "rechazado") && <div className="pn-two">
        <Panel id="modelo" title={example ? "Modelo de ejemplo" : "Modelo"} note={example ? `Sirve para probar cómo gira y se aprueba. El modelo de ${name} aparecerá aquí cuando se genere con sus fotos.` : undefined}>
          <ModelReview url={j.draftUrl} name={name} example={example} spin={j.frame?.spin} stills={j.frame?.stills} />
          {!example && photos.length > 0 && <div className="pn-refs">{photos.map((src, i) => <figure key={src}>
            {/* eslint-disable-next-line @next/next/no-img-element -- enlace privado y temporal */}
            <img src={src} alt="" /><figcaption>{j.origin === "blender" ? `Foto de la tienda ${i + 1}` : PHOTO_SLOTS[i]?.label ?? "Foto"}</figcaption></figure>)}</div>}
        </Panel>
        <Panel id="revision" title={j.status === "revision" ? "Compáralo con el marco real" : JOB_LABEL[j.status]} note={j.status === "revision" ? "Tenlo en la mano. Si algo no calza, recházalo." : undefined}>
          {j.status === "revision" ? <>
            <ActionForm action={reviewModelJob.bind(null, j.id, true)} label="Aprobar para la tienda">{REVIEW_CHECKS.map((c) => <label key={c.key} className="pn-check"><input type="checkbox" name={c.key} required />{c.label}</label>)}
              {f && !f.assumed.length && <label className="pn-check"><input type="checkbox" name="checked" />Comparé forma y medidas con el marco en la mano: puede usarse en el probador</label>}
              <p className="pn-soft pn-small">{f && !f.assumed.length ? "Sin esa última marca queda como referencial." : "Se publica como modelo referencial y no entra al probador."}{j.license === "cc-by-meshy" ? " Hay que nombrar a Meshy junto a él." : ""}{p?.model ? " Reemplaza al que está en la tienda." : ""}</p></ActionForm>
            <div className="pn-moves"><ActionForm action={reviewModelJob.bind(null, j.id, false)} label="Rechazar" tone="danger" /></div></>
            : <p>{j.status === "aprobado" ? "Ya puede verse en la ficha del marco." : "No se verá en la tienda."}</p>}
          {f && <><h3 className="pn-h3">Medidas</h3><dl className="pn-mm">{(Object.keys(MM_LABEL) as (keyof typeof MM_LABEL)[]).map((k) => <div key={k}><dt>{MM_LABEL[k]}</dt><dd>{f.mm[k].toLocaleString("es-CL")} mm</dd></div>)}</dl>
            {f.assumed.length > 0 && <><h3 className="pn-h3">Supuesto, por revisar con el marco en la mano</h3><ul className="pn-list">{f.assumed.map((a) => <li key={a}>{a}</li>)}</ul></>}</>}
          {j.sizeBytes !== null && <p className={`pn-small ${j.sizeBytes > GLB_HEAVY_BYTES ? "pn-bad" : "pn-soft"}`}>Pesa {megabytes(j.sizeBytes)}.{j.sizeBytes > GLB_HEAVY_BYTES ? " Demorará en abrir con datos móviles; prueba con textura normal." : ""}</p>}
        </Panel></div>}
    </>
  );
}
export default function ModeloPage({ params }: PageProps<"/admin/modelos/[id]">) {
  return <><p className="pn-back"><Link href="/admin/modelos">Volver al motor 3D</Link></p><Suspense fallback={<Loading />}><Job params={params} /></Suspense></>;
}
