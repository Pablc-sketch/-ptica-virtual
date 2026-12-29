"use client";
import { Component, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode } from "react";
import { Canvas, useThree } from "@react-three/fiber";
import { OrbitControls, useGLTF } from "@react-three/drei";
import { Box3, PMREMGenerator, Vector3 } from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

type Controls = ComponentRef<typeof OrbitControls>;
const VIEWS: Record<string, [number, number, number]> = { Frente: [0, 0.1, 3], "Tres cuartos": [2, 0.7, 2.2], Lado: [3, 0.1, 0.01], Atrás: [0, 0.2, -3], Arriba: [0, 3, 0.4] };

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
function Model({ url, onReady }: { url: string; onReady: () => void }) {
  const { scene } = useGLTF(url), invalidate = useThree((s) => s.invalidate);
  const fit = useMemo(() => { const box = new Box3().setFromObject(scene), c = box.getCenter(new Vector3()), s = box.getSize(new Vector3()); return { scale: 1.9 / Math.max(s.x, s.y, s.z, 1e-6), at: c }; }, [scene]);
  useEffect(() => { onReady(); invalidate(); }, [scene, onReady, invalidate]);
  return <group scale={fit.scale}><primitive object={scene} position={[-fit.at.x, -fit.at.y, -fit.at.z]} /></group>;
}
function Camera({ view, controls }: { view: string; controls: React.RefObject<Controls | null> }) {
  const { camera, invalidate, size } = useThree();
  useLayoutEffect(() => {
    // En pantallas angostas se aleja para que el frente entre completo.
    const far = Math.max(1, 1.15 / Math.min(1.15, size.width / size.height));
    camera.position.set(...VIEWS[view]).multiplyScalar(far);
    controls.current?.target.set(0, 0, 0);
    controls.current?.update();
    invalidate();
  }, [view, camera, controls, invalidate, size.width, size.height]);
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

export default function ModelViewer({ url, name }: { url: string; name: string }) {
  const [view, setView] = useState("Tres cuartos"), [nonce, setNonce] = useState(0), [dark, setDark] = useState(false), [spin, setSpin] = useState(false), [state, setState] = useState<"load" | "ready" | "error" | "nogl">(() => (hasWebgl() ? "load" : "nogl"));
  const controls = useRef<Controls | null>(null), ready = useRef(() => setState("ready"));
  return (
    <div>
      <div className="pn-view" data-bg={dark ? "oscuro" : "claro"} role="group" aria-label={`Modelo 3D de ${name}. Arrastra para girarlo.`}>
        {(state === "load" || state === "ready") && <Boundary onError={() => setState("error")}>
          <Canvas frameloop="demand" dpr={[1, 2]} camera={{ fov: 36, near: 0.01, far: 50, position: VIEWS[view] }} onCreated={({ gl }) => gl.domElement.addEventListener("webglcontextlost", () => setState("error"))}>
            <Studio /><directionalLight position={[2, 4, 3]} intensity={0.9} />
            {/* eslint-disable-next-line react-hooks/refs -- referencia estable, solo se usa al cargar */}
            <Suspense fallback={null}><Model url={url} onReady={ready.current} /></Suspense>
            <OrbitControls ref={controls} makeDefault enablePan={false} minDistance={0.8} maxDistance={7} autoRotate={spin} autoRotateSpeed={1.6} />
            <Camera key={nonce} view={view} controls={controls} />
          </Canvas></Boundary>}
        {state !== "ready" && <p className="pn-view-msg" role={state === "load" ? "status" : "alert"}>{state === "nogl" ? "Este navegador no puede mostrar 3D. Ábrelo en Chrome o Safari al día, en tu celular o computador." : state === "error" ? "No se pudo abrir el modelo. Recarga la página y prueba otra vez." : "Abriendo el modelo…"}</p>}
      </div>
      <div className="pn-view-bar">
        <div className="pn-seg" role="group" aria-label="Vista">{Object.keys(VIEWS).map((v) => <button key={v} type="button" aria-pressed={v === view} onClick={() => { setView(v); setNonce((n) => n + 1); }}>{v}</button>)}</div>
        <div className="pn-seg" role="group" aria-label="Ver mejor"><button type="button" aria-pressed={spin} onClick={() => setSpin((s) => !s)}>Girar solo</button><button type="button" aria-pressed={dark} onClick={() => setDark((d) => !d)}>Fondo oscuro</button></div>
      </div>
    </div>
  );
}
