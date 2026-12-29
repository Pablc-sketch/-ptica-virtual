"use client";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

const Viewer = dynamic(() => import("./model-viewer"), { ssr: false, loading: () => <div className="pn-view"><p className="pn-view-msg" role="status">Abriendo el visor…</p></div> });
export const ModelReview = ({ url, name }: { url: string; name: string }) => <Viewer url={url} name={name} />;

/** Pregunta el avance cada 5 segundos mientras la página está a la vista. */
export function JobProgress({ id, initial }: { id: string; initial: number }) {
  const router = useRouter(), [p, setP] = useState(initial), [slow, setSlow] = useState(false);
  useEffect(() => {
    let live = true, timer: ReturnType<typeof setTimeout>, misses = 0;
    const tick = async () => {
      if (document.visibilityState === "visible") {
        try {
          const r = await fetch(`/api/admin/modelos/${id}`, { cache: "no-store" });
          if (!r.ok) throw new Error();
          const j = (await r.json()) as { status: string; progress: number };
          if (!live) return;
          misses = 0; setSlow(false); setP(j.progress);
          if (j.status !== "generando" && j.status !== "enviando") return router.refresh();
        } catch { if (live && ++misses > 2) setSlow(true); }
      }
      if (live) timer = setTimeout(tick, 5000);
    };
    timer = setTimeout(tick, 2500);
    return () => { live = false; clearTimeout(timer); };
  }, [id, router]);
  return <div><div className="pn-prog" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={p} aria-label="Avance del modelo"><i style={{ width: `${Math.max(4, p)}%` }} /></div><p className="pn-soft pn-small pn-block">{slow ? "No hay respuesta. Se sigue intentando." : `${p} %. Puedes salir de esta página: el trabajo sigue.`}</p></div>;
}
