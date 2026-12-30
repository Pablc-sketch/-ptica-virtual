"use client";
import { Suspense, useRef, useState } from "react";
import { Canvas } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { NoToneMapping } from "three";
import { Boundary, Camera, type Controls, FOV, hasWebgl, Model, Studio } from "@/components/viewer3d-scene";
import type { V3 } from "@/lib/model3d/view-fit";

const VIEWS: Record<string, V3> = { Frente: [0, 0.16, 3], Diagonal: [-1.7, 1, 2.6], Lado: [-3, 0.2, 0.01], Atrás: [0, 0.6, -3], Arriba: [0, 3, 0.4] };

export default function ModelViewer({ url, name, example }: { url: string; name: string; example?: boolean }) {
  const [view, setView] = useState("Diagonal"), [half, setHalf] = useState<V3>([0.95, 0.4, 0.95]), [nonce, setNonce] = useState(0), [dark, setDark] = useState(false), [spin, setSpin] = useState(false), [state, setState] = useState<"load" | "ready" | "error" | "nogl">(() => (hasWebgl() ? "load" : "nogl"));
  const controls = useRef<Controls | null>(null), ready = useRef((h: V3) => { setHalf(h); setState("ready"); });
  return (
    <div>
      <div className="pn-view" data-bg={dark ? "oscuro" : "claro"} role="group" aria-label={`${example ? "Modelo 3D de ejemplo" : `Modelo 3D de ${name}`}. Arrastra para girarlo.`}>
        {(state === "load" || state === "ready") && <Boundary onError={() => setState("error")}>
          <Canvas frameloop="demand" dpr={[1, 2]} gl={{ antialias: true, toneMapping: NoToneMapping }} camera={{ fov: FOV, near: 0.01, far: 50, position: VIEWS[view] }} onCreated={({ gl }) => gl.domElement.addEventListener("webglcontextlost", () => setState("error"))}>
            <Studio />
            {/* eslint-disable-next-line react-hooks/refs -- referencia estable, solo se usa al cargar */}
            <Suspense fallback={null}><Model url={url} onReady={ready.current} /></Suspense>
            <OrbitControls ref={controls} makeDefault enablePan={false} minDistance={0.9} maxDistance={18} autoRotate={spin} autoRotateSpeed={1.6} />
            <Camera key={nonce} from={VIEWS[view]} half={half} turn={spin} controls={controls} />
          </Canvas></Boundary>}
        {example && <p className="pn-view-tag">Ejemplo, no es tu marco</p>}
        {state !== "ready" && <p className="pn-view-msg" role={state === "load" ? "status" : "alert"}>{state === "nogl" ? "Este navegador no puede mostrar 3D. Ábrelo en Chrome o Safari al día, en tu celular o computador." : state === "error" ? "No se pudo abrir el modelo. Recarga la página y prueba otra vez." : "Abriendo el modelo…"}</p>}
      </div>
      <div className="pn-view-bar">
        <div className="pn-seg" role="group" aria-label="Vista">{Object.keys(VIEWS).map((v) => <button key={v} type="button" aria-pressed={v === view} onClick={() => { setView(v); setNonce((n) => n + 1); }}>{v}</button>)}</div>
        <div className="pn-seg" role="group" aria-label="Ver mejor"><button type="button" aria-pressed={spin} onClick={() => setSpin((s) => !s)}>Girar solo</button><button type="button" aria-pressed={dark} onClick={() => setDark((d) => !d)}>Fondo oscuro</button></div>
      </div>
    </div>
  );
}
