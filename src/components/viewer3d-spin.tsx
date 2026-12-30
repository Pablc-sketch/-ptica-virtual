"use client";
import { useEffect, useRef, useState } from "react";
import { spinUrls, type FrameModel } from "@/lib/model3d/frame-model";

/** Giro con imágenes renderizadas en Blender: se arrastra, se usa con flechas y no necesita tarjeta gráfica. */
export function FrameSpin({ spin, name, className, start = 0 }: { spin: NonNullable<FrameModel["spin"]>; name: string; className?: string; start?: number }) {
  const urls = spinUrls(spin), [i, setI] = useState(start % spin.count), [got, setGot] = useState(0), [failed, setFailed] = useState(false);
  const drag = useRef<{ x: number; i: number } | null>(null), loaded = useRef<HTMLImageElement[]>([]);
  useEffect(() => {
    let live = true, n = 0;
    // Primero cuadros salteados y después el resto: se puede girar desde el principio.
    const order = [...urls.keys()].sort((a, b) => Number(a % 4 !== 0) - Number(b % 4 !== 0) || a - b);
    const next = () => { const k = order.shift(); if (k === undefined || !live) return; const im = new Image(); im.onload = () => { if (!live) return; setGot(++n); next(); }; im.onerror = () => { if (live) setFailed(true); }; im.src = urls[k]; loaded.current[k] = im; };
    for (let c = 0; c < 4; c++) next();
    return () => { live = false; loaded.current = []; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- las direcciones dependen solo del giro
  }, [spin.path, spin.count]);
  const wrap = (n: number) => ((Math.round(n) % spin.count) + spin.count) % spin.count, ready = got >= Math.ceil(spin.count / 4);
  const near = (n: number) => { for (let d = 0; d < spin.count; d++) for (const s of [d, -d]) { const k = wrap(n + s); if (loaded.current[k]?.complete && loaded.current[k].naturalWidth) return k; } return 0; };
  const go = (n: number) => setI(near(wrap(n)));
  return (
    <div className={className} style={{ position: "relative", touchAction: "pan-y", cursor: "grab", userSelect: "none" }} role="slider" tabIndex={0}
      aria-label={`Girar ${name}`} aria-valuemin={0} aria-valuemax={359} aria-valuenow={Math.round((i * 360) / spin.count)} aria-valuetext={`${Math.round((i * 360) / spin.count)} grados`}
      onKeyDown={(e) => { const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0; if (d) { e.preventDefault(); go(i + d); } }}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); drag.current = { x: e.clientX, i }; }}
      onPointerMove={(e) => { if (drag.current && ready) go(drag.current.i - ((e.clientX - drag.current.x) / e.currentTarget.clientWidth) * spin.count); }}
      onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}>
      {/* eslint-disable-next-line @next/next/no-img-element -- secuencia ya optimizada, cambia con cada movimiento */}
      <img src={urls[i]} alt="" draggable={false} style={{ width: "100%", height: "100%", objectFit: "contain", display: "block" }} />
      {!ready && !failed && <p role="status" style={{ position: "absolute", left: 0, right: 0, bottom: 10, margin: 0, textAlign: "center", fontSize: 13 }}>Cargando el giro…</p>}
      {failed && !ready && <p role="alert" style={{ position: "absolute", left: 0, right: 0, bottom: 10, margin: 0, textAlign: "center", fontSize: 13 }}>No se pudo cargar el giro. Recarga la página.</p>}
    </div>
  );
}
