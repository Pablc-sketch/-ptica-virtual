"use client";
import { Component, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode } from "react";
import { Canvas, useThree } from "@react-three/fiber";
import { OrbitControls, useGLTF } from "@react-three/drei";
import { Box3, PMREMGenerator, Vector3 } from "three";
import { fitDistance, fitTurn, type V3 } from "@/lib/admin/view-fit";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

type Controls = ComponentRef<typeof OrbitControls>;
const FOV = 36;
const VIEWS: Record<string, V3> = { Frente: [0, 0.1, 3], Diagonal: [2, 0.7, 2.2], Lado: [3, 0.1, 0.01], Atrás: [0, 0.2, -3], Arriba: [0, 3, 0.4] };

/** Luz de estudio generada aquí mismo: no descarga nada de terceros y hace brillar el metal. */
function Studio() {
  const { gl, scene, invalidate } = useThree();
  useEffect(() => {
    const pm = new PMREMGenerator(gl), room = new RoomEnvironment(), env = pm.fromScene(room, 0.04).texture;
    // eslint-disable-next-line react-hooks/immutability -- la escena de three.js se configura por mutación
    scene.environment = env;
    invalidate();
    return () => { scene.environment = null; env.dispose(); room.dispose(); pm.dispose(); };
  }, [gl, scene, invalidate]);
  return null;
}
function Model({ url, onReady }: { url: string; onReady: (half: V3) => void }) {
  const { scene } = useGLTF(url), invalidate = useThree((s) => s.invalidate);
  const fit = useMemo(() => { const box = new Box3().setFromObject(scene), c = box.getCenter(new Vector3()), s = box.getSize(new Vector3()); const scale = 1.9 / Math.max(s.x, s.y, s.z, 1e-6); return { scale, at: c, half: [(s.x * scale) / 2, (s.y * scale) / 2, (s.z * scale) / 2] as V3 }; }, [scene]);
  useEffect(() => { onReady(fit.half); invalidate(); }, [fit, onReady, invalidate]);
  return <group scale={fit.scale}><primitive object={scene} position={[-fit.at.x, -fit.at.y, -fit.at.z]} /></group>;
}
function Camera({ view, half, spin, controls }: { view: string; half: V3; spin: boolean; controls: React.RefObject<Controls | null> }) {
  const { camera, invalidate, size } = useThree();
  useLayoutEffect(() => {
    // La distancia sale de las medidas del modelo y de la pantalla, así el marco siempre entra completo.
    camera.position.set(...VIEWS[view]).setLength((spin ? fitTurn : fitDistance)(half, VIEWS[view], FOV, size.width / size.height));
    controls.current?.target.set(0, 0, 0);
    controls.current?.update();
    invalidate();
  }, [view, half, spin, camera, controls, invalidate, size.width, size.height]);
  return null;
}
/** Sin WebGL no hay visor posible: conviene decirlo así y no culpar al archivo. */
function hasWebgl() {
  try { const gl = document.createElement("canvas").getContext("webgl2"); gl?.getExtension("WEBGL_lose_context")?.loseContext(); return !!gl; } catch { return false; }
}
class Boundary extends Component<{ onError: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.onError(); }
  render() { return this.state.failed ? null : this.props.children; }
}

export default function ModelViewer({ url, name, example }: { url: string; name: string; example?: boolean }) {
  const [view, setView] = useState("Diagonal"), [half, setHalf] = useState<V3>([0.95, 0.4, 0.95]), [nonce, setNonce] = useState(0), [dark, setDark] = useState(false), [spin, setSpin] = useState(false), [state, setState] = useState<"load" | "ready" | "error" | "nogl">(() => (hasWebgl() ? "load" : "nogl"));
  const controls = useRef<Controls | null>(null), ready = useRef((h: V3) => { setHalf(h); setState("ready"); });
  return (
    <div>
      <div className="pn-view" data-bg={dark ? "oscuro" : "claro"} role="group" aria-label={`${example ? "Modelo 3D de ejemplo" : `Modelo 3D de ${name}`}. Arrastra para girarlo.`}>
        {(state === "load" || state === "ready") && <Boundary onError={() => setState("error")}>
          <Canvas frameloop="demand" dpr={[1, 2]} camera={{ fov: FOV, near: 0.01, far: 50, position: VIEWS[view] }} onCreated={({ gl }) => gl.domElement.addEventListener("webglcontextlost", () => setState("error"))}>
            <Studio /><directionalLight position={[2, 4, 3]} intensity={0.9} />
            {/* eslint-disable-next-line react-hooks/refs -- referencia estable, solo se usa al cargar */}
            <Suspense fallback={null}><Model url={url} onReady={ready.current} /></Suspense>
            <OrbitControls ref={controls} makeDefault enablePan={false} minDistance={0.8} maxDistance={14} autoRotate={spin} autoRotateSpeed={1.6} />
            <Camera key={nonce} view={view} half={half} spin={spin} controls={controls} />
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
