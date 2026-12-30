import {
  BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, Color, DirectionalLight, DoubleSide, Group, HemisphereLight, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  type Material, type Object3D, PerspectiveCamera, Plane, PlaneGeometry, Scene, SphereGeometry, SRGBColorSpace, type Texture, TextureLoader, Vector3, WebGLRenderer,
} from "three";
import { prepareFrame, studioLight } from "@/lib/model3d/studio";
import type { TryOnFrame } from "@/lib/tryon-catalog";
import face from "./face-mesh.json";
import { FOV } from "./pose";

type Arm = [Mesh<BufferGeometry, MeshStandardMaterial>, number];
export type Fit = { unit: number; x: number; y: number };
/** Dónde queda el plano del frente respecto de la cabeza de referencia (cm): el puente apoya en la nariz y el cristal, un poco bajo la pupila. */
const FRONT_Z = 5.85, DROP = 0.3, TILT = 0.1, WRAP = 0.55;
const EAR = { x: 7.95, y: 2.35, z: -4.1 };

/** Dibuja el marco sobre la cara. La cabeza se dibuja solo en profundidad: tapa lo que queda detrás y no se ve. */
export class Stage {
  private gl: WebGLRenderer; private scene = new Scene(); private cam = new PerspectiveCamera(FOV, 1, 1, 400); private head = new Group(); private slot = new Group();
  private light: { texture: Texture; dispose: () => void } | null = null; private clip = new Plane(); private token = 0; private sun = new DirectionalLight(0xffffff, 1.6); private sky = new HemisphereLight(0xffffff, 0x8a8078, 1.5);
  private current: TryOnFrame | null = null; private gain = 1; private three = false; private paint: MeshBasicMaterial[] = []; private arms: Arm[] = [];
  constructor(canvas: HTMLCanvasElement, onLost: () => void) {
    this.gl = new WebGLRenderer({ canvas, alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: "high-performance" });
    this.gl.setClearColor(0, 0); this.gl.localClippingEnabled = true;
    canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); onLost(); });
    this.sun.position.set(-3, 6, 8); this.head.matrixAutoUpdate = false; this.head.visible = false;
    this.scene.add(this.sky, this.sun, this.head); this.head.add(...this.occluder(), this.slot);
  }
  private occluder(): Object3D[] {
    const g = new BufferGeometry(); g.setAttribute("position", new BufferAttribute(new Float32Array(face.v), 3)); g.setIndex(face.i);
    const hide = () => new MeshBasicMaterial({ colorWrite: false, side: DoubleSide });
    const mask = new Mesh(g, hide()); mask.scale.set(0.985, 1, 1); mask.position.z = -0.3; mask.renderOrder = -2;
    const skull = new Mesh(new SphereGeometry(1, 40, 28), hide()); skull.scale.set(7.55, 10.2, 8.1); skull.position.set(0, 1.6, -3.6); skull.renderOrder = -2;
    return [mask, skull];
  }
  size(w: number, h: number) { this.gl.setPixelRatio(1); this.gl.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }
  /** Cambia el marco. Devuelve false si llegó tarde, porque ya se eligió otro. */
  async show(f: TryOnFrame): Promise<boolean> {
    const mine = ++this.token, root = f.model ? await this.model(f).catch(() => this.photo(f)) : await this.photo(f);
    if (mine !== this.token) { free(root); return false; }
    for (const o of [...this.slot.children]) { this.slot.remove(o); free(o); }
    this.three = root.userData.three === true; this.paint = root.userData.paint ?? []; this.arms = root.userData.arms ?? []; this.slot.add(root); this.current = f; this.tint(this.gain);
    return true;
  }
  /** Frente fotográfico sobre una lámina con la curva del marco, sombra de contacto y varillas. */
  private async photo(f: TryOnFrame): Promise<Object3D> {
    const tex = await new TextureLoader().loadAsync(f.cut.src); tex.colorSpace = SRGBColorSpace; tex.anisotropy = 4; tex.generateMipmaps = true;
    const g = new Group(), W = f.widthMm / 10, H = W * f.cut.h, geo = new PlaneGeometry(W, H, 28, 1), pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setZ(i, -WRAP * (pos.getX(i) / (W / 2)) ** 2);
    const front = new Mesh(geo, new MeshBasicMaterial({ map: tex, transparent: true, side: DoubleSide, depthWrite: false, toneMapped: false })); front.renderOrder = 3;
    const drop = (f.cut.ey - 0.5) * H, body = new Group(), soft = blurred(tex.image as HTMLImageElement), sc = soft.image as HTMLCanvasElement; front.position.y = drop;
    const shade = new Mesh(geo.clone(), new MeshBasicMaterial({ map: soft, color: 0, transparent: true, opacity: f.solar ? 0.38 : 0.26, depthWrite: false, depthTest: false })); shade.renderOrder = 1; shade.position.set(0, drop - 0.32, -0.9); shade.scale.set(sc.width / (sc.width - 2 * PAD), sc.height / (sc.height - 2 * PAD), 1);
    body.add(shade, front); body.rotation.x = TILT; g.add(body);
    // Varillas: del color que tienen en la foto. Van de la bisagra a la oreja y se pierden detrás.
    const arms: Arm[] = [], arm = () => new MeshStandardMaterial({ color: new Color(f.cut.t), roughness: 0.35, metalness: 0.05, transparent: true, vertexColors: true }), hingeY = (f.cut.ey - f.cut.hy) * H, x0 = W / 2 - 0.22;
    for (const s of [1, -1]) { const m = new Mesh(temple([s * x0, hingeY, -WRAP + 0.05], [s * Math.max(EAR.x, x0 - 0.1), EAR.y - 2.3, EAR.z - FRONT_Z]), arm()); m.renderOrder = 2; arms.push([m, s]); g.add(m); }
    g.userData = { paint: [front.material], arms }; return g;
  }
  private async model(f: TryOnFrame): Promise<Object3D> {
    const { GLTFLoader } = await import("three/examples/jsm/loaders/GLTFLoader.js"), { scene } = await new GLTFLoader().loadAsync(f.model!.url);
    this.light ??= studioLight(this.gl); this.scene.environment = this.light.texture;
    prepareFrame(scene);
    scene.traverse((o) => { const m = o as Mesh; if (m.isMesh) { m.renderOrder += 2; for (const x of [m.material].flat() as Material[]) x.clippingPlanes = [this.clip]; } });
    const g = new Group(); scene.scale.setScalar((100 * f.widthMm) / f.model!.widthMm); scene.position.y = 0.75; scene.rotation.x = TILT * 0.6; g.add(scene); g.userData = { three: true }; return g;
  }
  /** Ajusta el marco a la luz del lugar para que no parezca pegado encima. */
  tint(gain: number) { this.gain = gain; for (const m of this.paint) m.color.setScalar(gain); this.sun.intensity = 1.6 * gain; this.sky.intensity = 1.5 * gain; this.scene.environmentIntensity = 0.9 * gain; }
  /** `m` es la matriz de la cabeza; `fit`, el tamaño real y el centro de las pupilas de esta persona. */
  draw(m: ArrayLike<number> | null, fit: Fit) {
    this.head.visible = !!m && !!this.current;
    if (m) {
      this.head.matrix.fromArray(m as number[]); this.head.matrixWorldNeedsUpdate = true;
      this.slot.position.set(fit.x, fit.y - DROP, FRONT_Z); this.slot.scale.setScalar(fit.unit);
      // De frente las varillas no se ven: asoman solo del lado que la cara muestra al girar.
      const k = Math.hypot(m[0], m[1], m[2]) || 1; for (const [a, s] of this.arms) { const o = Math.min(1, Math.max(0, ((s * m[2]) / k - 0.05) / 0.14)); a.visible = o > 0.01; a.material.opacity = o; }
      if (this.three) this.clip.set(new Vector3(0, 0, 1), 4.6).applyMatrix4(new Matrix4().fromArray(m as number[]));
    }
    this.gl.render(this.scene, this.cam);
  }
  dispose() { this.token++; this.scene.traverse((o) => free(o)); this.light?.dispose(); this.gl.dispose(); this.gl.forceContextLoss(); }
}
function free(o: Object3D) { o.traverse((c) => { const m = c as Mesh; if (!m.isMesh) return; m.geometry.dispose(); for (const x of [m.material].flat() as (Material & { map?: Texture | null })[]) { x.map?.dispose(); x.dispose(); } }); }
/** Sombra suave: la silueta en chico, con el alfa promediado a mano. Funciona también en Safari, que no tiene `filter` en canvas. */
const PAD = 7;
function blurred(img: HTMLImageElement) {
  const w = 84, h = Math.max(20, Math.round(((w - 2 * PAD) * img.naturalHeight) / img.naturalWidth) + 2 * PAD), c = document.createElement("canvas"); c.width = w; c.height = h;
  const x = c.getContext("2d")!; x.imageSmoothingQuality = "high"; x.drawImage(img, PAD, PAD, w - 2 * PAD, h - 2 * PAD);
  const px = x.getImageData(0, 0, w, h), a = new Float32Array(w * h), b = new Float32Array(w * h); for (let i = 0; i < a.length; i++) a[i] = px.data[i * 4 + 3];
  const pass = (from: Float32Array, to: Float32Array, step: number, n: number, lines: number, jump: number) => { for (let l = 0; l < lines; l++) for (let i = 0; i < n; i++) { let s = 0; for (let d = -2; d <= 2; d++) { const k = i + d; if (k >= 0 && k < n) s += from[l * jump + k * step]; } to[l * jump + i * step] = s / 5; } };
  for (let i = 0; i < 2; i++) { pass(a, b, 1, w, h, w); pass(b, a, w, h, w, 1); }
  for (let i = 0; i < a.length; i++) { px.data[i * 4] = px.data[i * 4 + 1] = px.data[i * 4 + 2] = 0; px.data[i * 4 + 3] = a[i]; }
  x.putImageData(px, 0, 0); const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; return t;
}
/** Varilla en tres tramos, con transparencia que baja al llegar a la oreja. */
function temple(a: number[], ear: number[]) {
  const path = [[a[0], a[1], a[2], 1], [a[0] + (ear[0] - a[0]) * 0.12, a[1] + (ear[1] - a[1]) * 0.05, a[2] - 0.9, 1], [ear[0], ear[1] + 0.35, ear[2] + 3.2, 1], [ear[0], ear[1], ear[2], 0.55], [ear[0] - 0.2, ear[1] - 1.4, ear[2] - 1.6, 0]];
  const g = new BoxGeometry(1, 1, 1, 1, 1, path.length - 1), p = g.attributes.position, col = new Float32Array(p.count * 4);
  for (let i = 0; i < p.count; i++) {
    const n = Math.round((0.5 - p.getZ(i)) * (path.length - 1)), [x, y, z, o] = path[n], thick = 0.26, tall = n < 2 ? 0.62 : 0.5;
    p.setXYZ(i, x + p.getX(i) * thick, y + p.getY(i) * tall, z); col.set([1, 1, 1, o], i * 4);
  }
  g.setAttribute("color", new BufferAttribute(col, 4)); g.computeVertexNormals(); return g;
}
