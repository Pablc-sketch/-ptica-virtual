"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import type { CatalogProduct } from "@/lib/catalog-types";

// El visor 3D (three/R3F) se descarga solo cuando la persona lo pide.
const Viewer3D = dynamic(() => import("@/components/viewer3d"), { ssr: false, loading: () => <p className="turn-wait" role="status">Cargando el modelo…</p> });

/** Un marco por sus dos lados. Si el producto tiene un modelo GLB verificado, además se puede girar en 3D; mientras tanto se ven sus fotos. */
export function FrameTurn({ p }: { p: CatalogProduct }) {
  const variant = p.variants?.[0];
  const front = variant?.front ?? p.images[0];
  const back = variant?.back ?? null;
  const [side, setSide] = useState<"front" | "back" | "3d">("front");
  const [failed, setFailed] = useState(false);
  const views = [
    { id: "front", label: "De frente" },
    ...(back ? [{ id: "back", label: "Por detrás" }] : []),
    ...(p.modelUrl && !failed ? [{ id: "3d", label: "Girar en 3D" }] : []),
  ] as { id: "front" | "back" | "3d"; label: string }[];
  const three = side === "3d" && p.modelUrl && !failed;
  return (
    <section className="turn" aria-labelledby="turn-title">
      <div className="container-page turn-in">
        <div className="turn-copy">
          <h2 id="turn-title" className="display">Míralo por todos lados</h2>
          <p>{p.name}{variant ? `, ${variant.name.toLowerCase()}` : ""}. {three ? "Arrástralo para girarlo y pellizca para acercarlo." : "Fíjate en las varillas y las plaquetas antes de elegir."}</p>
          <Link href={`/marcos/${p.slug}`} className="btn">Ver este marco</Link>
        </div>
        <div className="turn-stage">
          {three ? <Viewer3D url={p.modelUrl!} onError={() => { setFailed(true); setSide("front"); }} /> : (
            <div className="turn-card" data-side={side}>
              <Image src={front.url} alt={side === "front" ? front.alt : ""} fill sizes="(min-width:900px) 640px, 92vw" className="turn-front" />
              {back && <Image src={back.url} alt={side === "back" ? back.alt : ""} fill sizes="(min-width:900px) 640px, 92vw" className="turn-back" />}
            </div>
          )}
        </div>
        {views.length > 1 && <div className="try-picks turn-picks" role="group" aria-label="Lado del marco">{views.map((v) => <button key={v.id} type="button" aria-pressed={v.id === side} onClick={() => setSide(v.id)}>{v.label}</button>)}</div>}
        {failed && <p role="alert" className="turn-fail">El modelo 3D no cargó en este equipo. Te dejamos las fotos.</p>}
      </div>
    </section>
  );
}
