"use client";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { Canvas } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { NoToneMapping } from "three";
import { Boundary, Camera, type Controls, FOV, hasWebgl, Model, Studio } from "@/components/viewer3d-scene";
import { canShow, type FrameModel } from "@/lib/model3d/frame-model";
import type { V3 } from "@/lib/model3d/view-fit";

const FROM: V3 = [-1.7, 1, 2.6];
/** Visor de la ficha: solo pinta cuando algo cambia y se detiene fuera de pantalla. */
export default function Viewer3D({ url, onError }: { url: string; onError: () => void }) {
  const [half, setHalf] = useState<V3>([0.95, 0.4, 0.95]), [gl] = useState(hasWebgl), [seen, setSeen] = useState(true);
  const controls = useRef<Controls | null>(null), box = useRef<HTMLDivElement>(null);
  const ready = useCallback((h: V3) => setHalf(h), []);
  useEffect(() => { if (!gl) onError(); }, [gl, onError]);
  useEffect(() => {
    if (!box.current) return;
    const io = new IntersectionObserver(([e]) => setSeen(e.isIntersecting));
    io.observe(box.current);
    return () => io.disconnect();
  }, []);
  if (!gl) return null;
  return (
    <div ref={box} style={{ width: "100%", height: "100%" }}>
      <Boundary onError={onError}>
        <Canvas frameloop={seen ? "demand" : "never"} dpr={[1, 1.75]} gl={{ antialias: true, toneMapping: NoToneMapping }} camera={{ position: FROM, fov: FOV, near: 0.01, far: 50 }}
          onCreated={({ gl: r }) => r.domElement.addEventListener("webglcontextlost", (e) => { e.preventDefault(); onError(); })}>
          <Studio />
          <Suspense fallback={null}><Model url={url} onReady={ready} /></Suspense>
          <OrbitControls ref={controls} makeDefault enablePan={false} minDistance={0.9} maxDistance={18} />
          <Camera from={FROM} half={half} turn={false} controls={controls} />
        </Canvas>
      </Boundary>
    </div>
  );
}

/** Contrato con la tienda: muestra el 3D aprobado del color elegido y, si no hay o falla, la foto. */
export function FrameViewer({ model, variantId, poster, name = "el marco" }: { model: FrameModel | null; variantId: string | null; poster: string | null; name?: string }) {
  const [failed, setFailed] = useState<string | null>(null), url = model?.glbUrl ?? null, fail = () => setFailed(url);
  const photo = poster ?? model?.posterUrl ?? null;
  if (!model || !canShow(model) || model.variantId !== variantId || failed === url)
    // eslint-disable-next-line @next/next/no-img-element -- respaldo del visor
    return photo ? <img src={photo} alt={`Foto de ${name}`} style={{ width: "100%", height: "100%", objectFit: "contain" }} /> : null;
  return (
    <figure style={{ width: "100%", height: "100%", margin: 0, position: "relative" }}>
      <Viewer3D url={model.glbUrl} onError={fail} />
      <figcaption style={{ position: "absolute", left: 12, bottom: 10, fontSize: 12 }}>{model.accuracy === "comprobado" ? "Modelo 3D revisado con el marco real" : "Modelo 3D referencial"}{model.credit ? `. ${model.credit}` : ""}</figcaption>
    </figure>
  );
}
