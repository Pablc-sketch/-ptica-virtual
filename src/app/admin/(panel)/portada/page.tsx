import type { Metadata } from "next";
import { Suspense } from "react";
import { discardContent, restoreContent } from "@/app/admin/panel-actions";
import { ActionForm } from "@/components/admin/action-form";
import { ContentEditor } from "@/components/admin/content-editor";
import { Empty, Loading, PageHead, Panel } from "@/components/admin/ui";
import { getAdmin } from "@/lib/admin";
import { contentDiff } from "@/lib/admin/content";
import { dateTime } from "@/lib/admin/dates";

export const metadata: Metadata = { title: "Portada" };
async function Editor() {
  const admin = await getAdmin(), [state, frames, photos] = await Promise.all([admin.content(), admin.pickable(), admin.library()]);
  const { published, draft, history } = state, start = draft ?? published;
  if (!frames.length) return <Empty title="Primero publica un marco">La portada se arma con marcos publicados. Cuando tengas uno, aquí eliges cómo se muestra.</Empty>;
  if (!start) return <Empty title="La portada todavía no está en la base">La tienda usa su portada de fábrica. Al publicar el sitio nuevo, esa portada se carga aquí y desde ahí la editas.</Empty>;
  return (
    <>
      {/* La llave reinicia el editor solo cuando cambia lo publicado. Guardar un borrador no cierra lo que tenías abierto. */}
      <ContentEditor key={published?.id ?? 0} initial={start.body} published={published?.body ?? null} frames={frames} photos={photos} demo={admin.demo} savedAt={draft ? dateTime(draft.createdAt) : null} live={published ? `A la vista: versión ${published.id}${published.publishedAt ? `, publicada el ${dateTime(published.publishedAt)}` : ""}` : null} />
      <Panel id="versiones" title="Versiones anteriores" note="Volver a una versión la publica de nuevo. La actual queda guardada aquí, así que siempre puedes deshacerlo." end={draft && <ActionForm action={discardContent} label="Descartar borrador" busy="Descartando…" tone="danger" />}>
        {published && <p className="pn-gapless"><strong>A la vista ahora:</strong> versión {published.id}{published.publishedAt ? `, desde el ${dateTime(published.publishedAt)}` : ""}.</p>}
        {history.length ? <ol className="pn-versions">{history.map((v) => { const diff = contentDiff(published?.body ?? null, v.body); return (
          <li key={v.id}><div><strong>Versión {v.id}</strong><small>{v.publishedAt && dateTime(v.publishedAt)}{v.by && `, ${v.by}`}</small><p className="pn-small pn-soft">{diff.length ? `Distinto a la actual: ${diff.join(", ").toLocaleLowerCase("es")}.` : "Igual a la actual."}</p></div>
            {diff.length > 0 && <ActionForm action={restoreContent.bind(null, v.id)} label={`Volver a la ${v.id}`} busy="Publicando…" tone="quiet" />}</li>); })}</ol> : <Empty title="Aún no hay versiones anteriores">Aparecen desde tu segunda publicación.</Empty>}
      </Panel>
    </>
  );
}
export default function PortadaPage() {
  return <><PageHead title="Portada" note="Marcos, textos, colecciones y orden de la página de inicio. Lo que cambias queda en borrador hasta que publiques." /><Suspense fallback={<Loading />}><Editor /></Suspense></>;
}
