"use client";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { FrameSpin } from "@/components/viewer3d-spin";
import type { FrameModel } from "@/lib/model3d/frame-model";

const Viewer = dynamic(() => import("./model-viewer"), { ssr: false, loading: () => <div className="pn-view"><p className="pn-view-msg" role="status">Abriendo el visor…</p></div> });
const SHOTS = ["Diagonal", "Frente", "Lado", "A ras de mesa"];
/** Dos formas de mirar el mismo modelo: el giro renderizado en Blender y el archivo 3D que se mueve libre. */
export function ModelReview({ spin, stills = [], ...p }: { url: string; name: string; example?: boolean; spin?: FrameModel["spin"]; stills?: string[] }) {
  const studio = !!spin || stills.length > 0, [mode, setMode] = useState<"foto" | "libre">(studio ? "foto" : "libre"), [shot, setShot] = useState(0);
  return (
    <div>
      {studio && <div className="pn-seg pn-mode" role="group" aria-label="Tipo de vista"><button type="button" aria-pressed={mode === "foto"} onClick={() => setMode("foto")}>Render de estudio</button><button type="button" aria-pressed={mode === "libre"} onClick={() => setMode("libre")}>3D libre</button></div>}
      {mode === "foto" && !spin && studio ? <><div className="pn-view">
        {/* eslint-disable-next-line @next/next/no-img-element -- render ya optimizado */}
        <img className="pn-spin pn-still" src={stills[shot]} alt={`${p.name}, ${SHOTS[shot]?.toLowerCase() ?? "render"}`} /></div><div className="pn-view-bar"><div className="pn-seg" role="group" aria-label="Vista">{stills.map((u, i) => <button key={u} type="button" aria-pressed={i === shot} onClick={() => setShot(i)}>{SHOTS[i] ?? i + 1}</button>)}</div></div></> : mode === "foto" && spin ? <><div className="pn-view"><FrameSpin spin={spin} name={p.name} className="pn-spin" /></div><p className="pn-soft pn-small">Arrastra para girarlo. Son {spin.count} imágenes hechas en Blender.</p></> : <Viewer {...p} />}
    </div>
  );
}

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
