"use client";
import { Component, useEffect, useLayoutEffect, useMemo, type ComponentRef, type ReactNode, type RefObject } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { useGLTF, type OrbitControls } from "@react-three/drei";
import { Box3, Vector3 } from "three";
import { prepareFrame, studioLight } from "@/lib/model3d/studio";
import { fitDistance, fitTurn, type V3 } from "@/lib/model3d/view-fit";

export type Controls = ComponentRef<typeof OrbitControls>;
export const FOV = 28;

/** Luz de estudio que acompaña a la cámara: el marco gira y los brillos se deslizan, como en una mesa giratoria. */
export function Studio() {
  const { gl, scene, invalidate } = useThree();
  useEffect(() => {
    const light = studioLight(gl);
    // eslint-disable-next-line react-hooks/immutability -- la escena de three.js se configura por mutación
    scene.environment = light.texture;
    invalidate();
    return () => { scene.environment = null; light.dispose(); };
  }, [gl, scene, invalidate]);
  useFrame(({ camera, scene: s }) => { s.environmentRotation.set(0, Math.atan2(camera.position.x, camera.position.z), 0); }, -1);
  return null;
}
export function Model({ url, onReady }: { url: string; onReady: (half: V3) => void }) {
  const { scene } = useGLTF(url, false), invalidate = useThree((s) => s.invalidate);
  const fit = useMemo(() => {
    prepareFrame(scene);
    const box = new Box3().setFromObject(scene), c = box.getCenter(new Vector3()), s = box.getSize(new Vector3()), scale = 1.9 / Math.max(s.x, s.y, s.z, 1e-6);
    return { scale, at: c, half: [(s.x * scale) / 2, (s.y * scale) / 2, (s.z * scale) / 2] as V3 };
  }, [scene]);
  useEffect(() => { onReady(fit.half); invalidate(); }, [fit, onReady, invalidate]);
  return <group scale={fit.scale}><primitive object={scene} position={[-fit.at.x, -fit.at.y, -fit.at.z]} /></group>;
}
/** Acerca la cámara lo justo: el marco entra completo en cualquier pantalla. */
export function Camera({ from, half, turn, controls }: { from: V3; half: V3; turn: boolean; controls: RefObject<Controls | null> }) {
  const { camera, invalidate, size } = useThree();
  useLayoutEffect(() => {
    camera.position.set(...from).setLength((turn ? fitTurn : fitDistance)(half, from, FOV, size.width / size.height));
    controls.current?.target.set(0, 0, 0);
    controls.current?.update();
    invalidate();
  }, [from, half, turn, camera, controls, invalidate, size.width, size.height]);
  return null;
}
/** Sin WebGL no hay visor posible: conviene decirlo así y no culpar al archivo. */
export function hasWebgl() {
  try { const gl = document.createElement("canvas").getContext("webgl2"); gl?.getExtension("WEBGL_lose_context")?.loseContext(); return !!gl; } catch { return false; }
}
export class Boundary extends Component<{ onError: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.onError(); }
  render() { return this.state.failed ? null : this.props.children; }
}
