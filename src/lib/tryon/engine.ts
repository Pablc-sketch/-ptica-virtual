import type { TryOnFrame } from "@/lib/tryon-catalog";
import { flatPlacement, PoseFilter, pupils, realScale, Settled, type Pt, type Size } from "./pose";
import type { Fit, Stage } from "./stage";

export type Hint = "" | "cargando" | "sin-cara" | "lejos" | "cerca" | "oscuro" | "sin-ajuste" | "sin-motor";
export type State = { mode: "espera" | "camara" | "foto"; hint: Hint; flat: boolean; measured: boolean; error: "" | "permiso" | "sin-camara" | "ocupada" | "imagen" | "cortada" };
type Reply = { id: number; pts?: Pt[] | null; m?: number[] | null; ms?: number; bitmap?: ImageBitmap; error?: boolean };
export type Nudge = { size: number; up: number; x: number; y: number };
const START: State = { mode: "espera", hint: "", flat: false, measured: false, error: "" };

/** Cámara o foto → rostro (en otro hilo) → marco. La imagen vive solo en la memoria de esta pestaña. */
export class Engine {
  state: State = START;
  nudge: Nudge = { size: 1, up: 0, x: 0, y: 0 };
  private worker: Worker | null = null; private stream: MediaStream | null = null; private stage: Stage | null = null; private frame: TryOnFrame | null = null; private img: HTMLImageElement | null = null;
  private busy = false; private id = 0; private run = 0; private raf = 0; private size: Size = { width: 1, height: 1 }; private pts: Pt[] | null = null; private m: Float32Array | number[] | null = null;
  private pose = new PoseFilter(); private unit = new Settled(); private cx = new Settled(9); private cy = new Settled(9); private seen = 0; private ms = 30; private side = 640; private synced = true; private still: ImageBitmap | null = null; private lightAt = 0; private probe = document.createElement("canvas");
  private timer: ReturnType<typeof setTimeout> | null = null; private dead = false;
  constructor(private video: HTMLVideoElement, private back: HTMLCanvasElement, private front: HTMLCanvasElement, private flat: HTMLCanvasElement, private notify: (s: State) => void) {
    this.probe.width = this.probe.height = 16;
    document.addEventListener("visibilitychange", this.hide); window.addEventListener("pagehide", this.leave);
  }
  private set(p: Partial<State>) { const n = { ...this.state, ...p }; if ((Object.keys(n) as (keyof State)[]).some((k) => n[k] !== this.state[k])) { this.state = n; if (!this.dead) this.notify(n); } }
  private hide = () => { if (document.hidden && this.state.mode === "camara") { this.stop(); this.set({ ...START, flat: this.state.flat, error: "cortada" }); } };
  private leave = () => this.stop();

  async choose(f: TryOnFrame) {
    this.frame = f;
    if (this.state.flat) { const i = new Image(); i.src = f.cut.src; await i.decode().catch(() => {}); if (this.frame === f) { this.img = i; this.paint(); } return; }
    if (!this.stage) {
      try { const { Stage } = await import("./stage"); if (this.dead) return; this.stage ??= new Stage(this.front, () => this.fallback()); } catch { return this.fallback(); }
    }
    this.stage.size(this.size.width, this.size.height);
    try { if (await this.stage.show(this.frame)) this.paint(); } catch { this.fallback(); }
  }
  /** Sin gráficos 3D, o si se pierden a mitad de camino, se sigue con el frente plano. */
  private fallback() { this.stage?.dispose(); this.stage = null; if (this.dead) return; this.set({ flat: true }); if (this.frame) void this.choose(this.frame); }

  async camera() {
    const run = this.reset();
    if (!navigator.mediaDevices?.getUserMedia) return this.set({ ...START, flat: this.state.flat, error: "sin-camara" });
    this.set({ mode: "camara", hint: "cargando", error: "" });
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 960 }, frameRate: { ideal: 30 } } });
      if (run !== this.run || this.dead) { s.getTracks().forEach((t) => t.stop()); return; }
      this.stream = s; s.getVideoTracks()[0]?.addEventListener("ended", () => { if (run === this.run) { this.stop(); this.set({ ...START, flat: this.state.flat, error: "cortada" }); } });
      this.video.srcObject = s; await this.video.play();
      if (run !== this.run) return;
      this.fitTo({ width: this.video.videoWidth || 640, height: this.video.videoHeight || 480 }); this.loop(run);
    } catch (e) {
      if (run !== this.run) return;
      const n = (e as DOMException)?.name; this.stop();
      this.set({ ...START, flat: this.state.flat, error: n === "NotAllowedError" || n === "SecurityError" ? "permiso" : n === "NotReadableError" ? "ocupada" : "sin-camara" });
    }
  }
  /** Foto de la persona o rostro de ejemplo. */
  async photo(src: Blob | string) {
    const run = this.reset();
    this.set({ mode: "foto", hint: "cargando", error: "" });
    try {
      const b = typeof src === "string" ? await (await fetch(src)).blob() : src, full = await createImageBitmap(b, { imageOrientation: "from-image" }), k = Math.min(1, 1440 / Math.max(full.width, full.height));
      const bmp = await createImageBitmap(full, { resizeWidth: Math.round(full.width * k), resizeHeight: Math.round(full.height * k), resizeQuality: "high" }); full.close();
      if (run !== this.run || this.dead) return bmp.close();
      this.still = bmp; this.fitTo({ width: bmp.width, height: bmp.height }); this.back.getContext("2d")!.drawImage(bmp, 0, 0);
      // Los rostros de ejemplo ya traen sus puntos: calzan siempre y no hay que bajar el detector.
      const known = typeof src === "string" ? await fetch(src.replace(/\.\w+$/, ".json")).then((x) => (x.ok ? (x.json() as Promise<Reply>) : null)).catch(() => null) : null, r = known ?? await this.ask(await createImageBitmap(bmp, this.small(1024)), 0, true); r?.bitmap?.close();
      if (run !== this.run) return;
      if (!r || r.error || !r.pts || !r.m) { this.pts = null; this.m = null; this.set({ hint: !r || r.error ? "sin-motor" : "sin-ajuste" }); return this.paint(); }
      this.pts = r.pts; this.m = r.m; this.measure(r.pts, r.m); this.light(); this.set({ hint: "", measured: true }); this.paint();
    } catch { if (run === this.run) { this.stop(); this.set({ ...START, flat: this.state.flat, error: "imagen" }); } }
  }
  private fitTo(s: Size) { this.size = s; for (const c of [this.back, this.flat]) { c.width = s.width; c.height = s.height; } this.stage?.size(s.width, s.height); }
  private small(side: number) { const k = Math.min(1, side / Math.max(this.size.width, this.size.height)); return { resizeWidth: Math.round(this.size.width * k), resizeHeight: Math.round(this.size.height * k), resizeQuality: "low" as const }; }
  private ask(shot: ImageBitmap, t: number, still: boolean): Promise<Reply | null> {
    // Navegadores antiguos no dibujan fuera de la página: ahí se le pasan los puntos de la imagen ya leídos.
    let bitmap: ImageBitmap | ImageData = shot;
    if (typeof OffscreenCanvas === "undefined") { const c = document.createElement("canvas"); c.width = shot.width; c.height = shot.height; const x = c.getContext("2d", { willReadFrequently: true })!; x.drawImage(shot, 0, 0); bitmap = x.getImageData(0, 0, c.width, c.height); shot.close(); }
    if (!this.worker) this.worker = new Worker(new URL("./face.worker.ts", import.meta.url), { type: "module" });
    const w = this.worker, id = ++this.id;
    return new Promise((done) => {
      const end = (r: Reply | null) => { if (this.timer) clearTimeout(this.timer); this.timer = null; w.onmessage = w.onerror = null; done(r); };
      this.timer = setTimeout(() => { w.terminate(); if (this.worker === w) this.worker = null; end(null); }, 30000);
      w.onmessage = (e: MessageEvent<Reply>) => { if (e.data.id === id) end(e.data); else e.data.bitmap?.close(); };
      w.onerror = () => { w.terminate(); if (this.worker === w) this.worker = null; end(null); };
      w.postMessage({ id, bitmap, t, still, origin: location.origin }, bitmap instanceof ImageData ? [] : [bitmap]);
    });
  }
  private loop(run: number) {
    let fails = 0;
    const step = async () => {
      if (run !== this.run || this.busy || this.video.readyState < 2) return;
      if (this.video.videoWidth && this.video.videoWidth !== this.size.width) this.fitTo({ width: this.video.videoWidth, height: this.video.videoHeight }); // giro del celular
      this.busy = true;
      const now = performance.now();
      try {
        // Se conserva el mismo cuadro que se analizó: así el marco y la cara se dibujan juntos y no se separan al moverse.
        const shot = this.synced ? await createImageBitmap(this.video) : null, r = await this.ask(await createImageBitmap(this.video, this.small(this.side)), now, false);
        r?.bitmap?.close();
        if (run !== this.run) { shot?.close(); return; }
        if (!r || r.error) { shot?.close(); if (++fails > 2) { this.stop(); this.set({ ...START, flat: this.state.flat, error: "cortada" }); } return; }
        fails = 0; this.pace(performance.now() - now); this.face(r, now);
        if (shot) { this.back.getContext("2d")!.drawImage(shot, 0, 0); shot.close(); }
        this.paint();
      } catch { /* cuadro perdido: se sigue con el próximo */ } finally { this.busy = false; }
    };
    const tick = () => { if (run !== this.run) return; void step(); this.raf = requestAnimationFrame(tick); };
    tick();
  }
  /** Calidad según el equipo: baja la resolución del análisis y, si no alcanza, muestra el video directo. */
  private pace(ms: number) {
    this.ms += (ms - this.ms) * 0.1;
    if (this.ms > 55 && this.side > 384) { this.side = this.side > 480 ? 480 : 384; this.ms = 40; } else if (this.ms > 85 && this.synced) this.synced = false; else if (this.ms < 40 && !this.synced) this.synced = true;
    this.back.hidden = !this.synced;
  }
  private measure(pts: Pt[], m: ArrayLike<number>) { this.unit.next(realScale(pts, m, this.size)); const p = pupils(pts, m, this.size); this.cx.next(p?.x ?? null); this.cy.next(p?.y ?? null); }
  private face(r: Reply, now: number) {
    if (!r.pts || !r.m) { if (now - this.seen > 600) { this.pts = null; this.m = null; this.set({ hint: "sin-cara" }); } return; }
    this.seen = now; this.pts = r.pts; this.measure(r.pts, r.m); this.m = this.pose.next(r.m, now);
    if (now - this.lightAt > 700) { this.lightAt = now; this.light(); }
    const w = Math.abs(r.pts[454].x - r.pts[234].x) * (this.size.width / Math.min(this.size.width, this.size.height));
    this.set({ measured: this.unit.next(null) != null, hint: this.dark ? "oscuro" : w < 0.2 ? "lejos" : w > 0.72 ? "cerca" : "" });
  }
  private dark = false;
  private light() {
    const p = this.pts; if (!p) return;
    const c = this.probe.getContext("2d", { willReadFrequently: true })!, x = p[234].x * this.size.width, y = p[10].y * this.size.height, w = (p[454].x - p[234].x) * this.size.width, h = (p[152].y - p[10].y) * this.size.height;
    try { c.drawImage(this.still ?? this.video, x, y, w, h, 0, 0, 16, 16); } catch { return; }
    const d = c.getImageData(0, 0, 16, 16).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2];
    const v = s / 256; this.dark = v < 38; this.stage?.tint(Math.min(1.06, Math.max(0.62, 0.62 + v / 260)));
  }
  adjust(n: Partial<Nudge>) { Object.assign(this.nudge, n); this.paint(); }
  /** Dibuja con lo último que se sabe. */
  paint() {
    const f = this.frame, live = this.state.mode !== "espera"; if (!f) return;
    const fit: Fit = { unit: (this.unit.next(null) ?? 1.06) * this.nudge.size, x: this.cx.next(null) ?? 0, y: (this.cy.next(null) ?? 2.6) + this.nudge.up };
    const c = this.flat.getContext("2d")!; c.clearRect(0, 0, this.size.width, this.size.height);
    if (this.stage && (this.m || !live)) this.stage.draw(live ? this.m : null, fit);
    else this.stage?.draw(null, fit);
    if (!live || (this.stage && this.m) || !(this.state.flat || this.state.hint.startsWith("sin-ajuste") || this.state.hint === "sin-motor")) return;
    this.flatDraw(c, f);
  }
  private flatDraw(c: CanvasRenderingContext2D, f: TryOnFrame) {
    const i = this.img; if (!i || !i.src.endsWith(f.cut.src)) { const n = new Image(); n.onload = () => { this.img = n; this.paint(); }; n.src = f.cut.src; return; }
    const p = this.pts && flatPlacement(this.pts, this.m, this.size, f.widthMm), min = Math.min(this.size.width, this.size.height);
    // Sin rostro reconocido parte al centro y se mueve con el dedo.
    const at = p ?? { x: this.size.width / 2, y: this.size.height * 0.42, width: min * 0.5, squeeze: 1, rotation: 0 }, w = at.width * this.nudge.size, h = w * f.cut.h;
    c.save(); c.translate(at.x + (p ? 0 : this.nudge.x * this.size.width), at.y + (p ? (-this.nudge.up + 0.3) * (w / (f.widthMm / 10)) : this.nudge.y * this.size.height)); c.rotate(at.rotation); c.scale(at.squeeze, 1); c.drawImage(i, -w / 2, -h * f.cut.ey, w, h); c.restore();
  }
  /** Foto de lo que se ve, en este equipo. */
  shot(mirror: boolean): Promise<Blob | null> {
    const c = document.createElement("canvas"); c.width = this.size.width; c.height = this.size.height; const x = c.getContext("2d")!;
    if (mirror) { x.translate(c.width, 0); x.scale(-1, 1); }
    x.drawImage(this.still ?? (this.synced ? this.back : this.video), 0, 0, c.width, c.height); this.paint(); if (this.stage) x.drawImage(this.front, 0, 0, c.width, c.height); x.drawImage(this.flat, 0, 0);
    return new Promise((r) => c.toBlob(r, "image/jpeg", 0.92));
  }
  get aspect() { return this.size; }
  private reset() { this.stop(); this.nudge = { size: 1, up: 0, x: 0, y: 0 }; return this.run; }
  /** Apaga la cámara y suelta la imagen. */
  stop() {
    this.run++; cancelAnimationFrame(this.raf); this.stream?.getTracks().forEach((t) => t.stop()); this.stream = null; this.video.srcObject = null; this.still?.close(); this.still = null;
    if (this.busy || this.timer) { this.worker?.terminate(); this.worker = null; if (this.timer) clearTimeout(this.timer); this.timer = null; this.busy = false; }
    this.pts = null; this.m = null; this.pose = new PoseFilter(); this.unit.reset(); this.cx.reset(); this.cy.reset(); this.dark = false; this.synced = true; this.back.hidden = false;
    this.back.getContext("2d")?.clearRect(0, 0, this.back.width, this.back.height); this.flat.getContext("2d")?.clearRect(0, 0, this.flat.width, this.flat.height); this.stage?.draw(null, { unit: 1, x: 0, y: 0 });
  }
  close() { this.stop(); this.set({ ...START, flat: this.state.flat }); }
  dispose() { this.dead = true; this.stop(); this.worker?.terminate(); this.worker = null; this.stage?.dispose(); this.stage = null; document.removeEventListener("visibilitychange", this.hide); window.removeEventListener("pagehide", this.leave); }
}
