"use client";
/* eslint-disable @next/next/no-img-element -- fotos tomadas aquí mismo (blob:) y rostros de ejemplo */
import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { Engine, type Hint, type State } from "@/lib/tryon/engine";
import { TONES, toneFor } from "@/lib/studio";
import { track } from "@/lib/visits";
import type { TryOnFrame } from "@/lib/tryon-catalog";
import { FramePhoto } from "./frame-photo";

const HINT: Record<Hint, string> = {
  "": "", cargando: "Preparando el probador. La primera vez demora un poco.", "sin-cara": "Ponte de frente, con toda la cara a la vista.", lejos: "Acércate un poco.", cerca: "Aléjate un poco.", oscuro: "Falta luz. Ponte frente a una ventana.",
  "sin-ajuste": "No encontramos la cara. Mueve el marco con el dedo o prueba otra foto.", "sin-motor": "Este equipo no pudo ubicar tus ojos. Mueve el marco con el dedo.",
};
const ERROR: Record<Exclude<State["error"], "">, string> = {
  permiso: "Tu navegador bloqueó la cámara. Dale permiso en el candado de la dirección, o usa una foto.", "sin-camara": "No encontramos una cámara en este equipo. Puedes usar una foto.", ocupada: "Otra aplicación está usando la cámara. Ciérrala y vuelve a intentar.",
  imagen: "No pudimos abrir esa imagen. Prueba con un JPG o PNG.", cortada: "La cámara se apagó. Enciéndela cuando quieras seguir.",
};
type Shot = { id: number; url: string; name: string; color: string; href: string };
const START: State = { mode: "espera", hint: "", flat: false, measured: false, error: "" };

export function TryOn({ frames, initial, prices }: { frames: TryOnFrame[]; initial: string; prices: Record<string, string> }) {
  const [id, setId] = useState(initial), [s, setS] = useState<State>(START), [mirror, setMirror] = useState(true), [kind, setKind] = useState<"todos" | "opticos" | "sol">("todos");
  const [size, setSize] = useState(100), [up, setUp] = useState(0), [shots, setShots] = useState<Shot[]>([]), [box, setBox] = useState("3 / 4");
  const video = useRef<HTMLVideoElement>(null), back = useRef<HTMLCanvasElement>(null), front = useRef<HTMLCanvasElement>(null), flat = useRef<HTMLCanvasElement>(null), file = useRef<HTMLInputElement>(null), rail = useRef<HTMLDivElement>(null), stage = useRef<HTMLDivElement>(null), engine = useRef<Engine | null>(null), urls = useRef<string[]>([]);
  const f = frames.find((x) => x.id === id) ?? frames[0], live = s.mode === "camara", on = s.mode !== "espera", list = frames.filter((x) => kind === "todos" || (kind === "sol") === x.solar), start = useRef(f);
  const href = `/marcos/${f.slug}${f.variantId ? `?color=${f.variantId}` : ""}`;

  useEffect(() => {
    const e = new Engine(video.current!, back.current!, front.current!, flat.current!, (n) => { setS(n); if (n.mode !== "espera") setBox(`${e.aspect.width} / ${e.aspect.height}`); }), made = urls.current;
    engine.current = e; void e.choose(start.current);
    const sel = rail.current?.querySelector<HTMLElement>("[aria-pressed=true]"); if (sel && rail.current) rail.current.scrollLeft = sel.offsetLeft - 20;
    return () => { engine.current = null; e.dispose(); made.forEach((u) => URL.revokeObjectURL(u)); };
  }, []);
  const pick = (x: TryOnFrame) => { setId(x.id); void engine.current?.choose(x); };
  const fresh = () => { setSize(100); setUp(0); };
  const camera = () => { stage.current?.scrollIntoView({ block: "start" }); track("probador", f.productId); fresh(); setMirror(true); void engine.current?.camera(); };
  const photo = (src: Blob | string) => { stage.current?.scrollIntoView({ block: "start" }); track("probador", f.productId); fresh(); setMirror(false); void engine.current?.photo(src); };
  async function snap() {
    const b = await engine.current?.shot(mirror); if (!b) return;
    const url = URL.createObjectURL(b); urls.current.push(url); setShots((v) => [{ id: Date.now(), url, name: f.name, color: f.color, href }, ...v].slice(0, 6));
  }
  const drag = useRef<{ x: number; y: number; w: number; h: number; nx: number; ny: number } | null>(null), loose = s.hint === "sin-ajuste" || s.hint === "sin-motor";
  const down = (e: PointerEvent<HTMLDivElement>) => { const n = engine.current?.nudge; if (!loose || !n) return; const r = e.currentTarget.getBoundingClientRect(); e.currentTarget.setPointerCapture(e.pointerId); drag.current = { x: e.clientX, y: e.clientY, w: r.width, h: r.height, nx: n.x, ny: n.y }; };
  const move = (e: PointerEvent) => { const d = drag.current; if (d) engine.current?.adjust({ x: d.nx + ((e.clientX - d.x) / d.w) * (mirror ? -1 : 1), y: d.ny + (e.clientY - d.y) / d.h }); };

  return (
    <div className="to">
      <div className="to-left">
        <div ref={stage} className={`to-stage ${on ? "is-on" : ""} ${loose ? "is-loose" : ""}`} style={{ "--box": box, "--tone": TONES[toneFor(f.color)] } as CSSProperties}>
          <div className={`to-view ${mirror ? "is-mirror" : ""}`} onPointerDown={down} onPointerMove={move} onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }} role="img" aria-label={on ? `${f.name}, ${f.color}, sobre tu cara` : undefined}>
            <video ref={video} muted playsInline aria-hidden="true" /><canvas ref={back} /><canvas ref={front} /><canvas ref={flat} />
          </div>
          {!on && (
            <div className="to-ask">
              <FramePhoto key={f.thumb} src={f.thumb} alt={`${f.name}, ${f.color}`} sizes="(max-width: 960px) 100vw, 60vw" priority className="pv-in" />
              <div>
                <p className="to-h">Míralo en tu cara</p>
                <p>Tu imagen se queda en este equipo. No se sube, no se guarda y la cámara se apaga cuando cierras.</p>
                {s.error && <p role="alert" className="to-error">{ERROR[s.error]}</p>}
                <div className="to-cta"><button type="button" className="btn-solid" onClick={camera}>Encender la cámara</button><button type="button" className="btn-line" onClick={() => file.current?.click()}>Usar una foto</button></div>
              </div>
            </div>
          )}
          {on && s.hint && <p role="status" className="to-hint">{HINT[s.hint]}</p>}
          {on && <div className="to-tools">
            <button type="button" onClick={() => engine.current?.close()}>{live ? "Apagar la cámara" : "Quitar la foto"}</button>
            <button type="button" className="to-snap" onClick={() => void snap()} aria-label="Comparar: guarda esta vista aquí abajo"><i />Comparar</button>
            <button type="button" aria-pressed={mirror} onClick={() => setMirror((v) => !v)}>{mirror ? "Ver sin espejo" : "Ver como espejo"}</button>
          </div>}
        </div>
        <input ref={file} type="file" accept="image/*" hidden aria-label="Foto de tu cara" onChange={(e) => { const x = e.target.files?.[0]; e.target.value = ""; if (x) photo(x); }} />
        {shots.length > 0 && <section className="to-shots" aria-label="Tus vistas"><h2>Compara</h2><ul>{shots.map((x) => <li key={x.id}><img src={x.url} alt={`Tú con ${x.name}, ${x.color}`} /><p><Link href={x.href}><strong>{x.name}</strong> {x.color}</Link><a href={x.url} download={`${x.name}.jpg`} className="lnk">Descargar</a><button type="button" className="lnk" onClick={() => { URL.revokeObjectURL(x.url); setShots((v) => v.filter((y) => y.id !== x.id)); }}>Borrar</button></p></li>)}</ul></section>}
      </div>
      <div className="to-panel">
        <h1>{f.name}</h1>
        <p className="to-what">{f.color}<span>{prices[f.productId]}</span></p>
        <Link href={href} className="btn-solid to-go">Ver este marco</Link>
        <div className="ct-tabs" role="group" aria-label="Tipo de marco">{([["todos", "Todos"], ["opticos", "Ópticos"], ["sol", "De sol"]] as const).map(([k, t]) => <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)}>{t}</button>)}</div>
        <div ref={rail} className="to-rail" role="group" aria-label="Elegir marco">
          {list.map((x) => <button key={x.id} type="button" aria-pressed={x.id === f.id} aria-label={`${x.name}, ${x.color}`} title={`${x.name}, ${x.color}`} onClick={() => pick(x)} style={{ "--tone": TONES[toneFor(x.color)] } as CSSProperties}><span><FramePhoto src={x.thumb} alt="" sizes="130px" /></span><small>{x.name}</small></button>)}
        </div>
        {on && <div className="to-fine">
          <label>Tamaño<input type="range" min={88} max={114} value={size} onChange={(e) => { const v = Number(e.target.value); setSize(v); engine.current?.adjust({ size: v / 100 }); }} /></label>
          <label>Altura<input type="range" min={-10} max={10} value={up} onChange={(e) => { const v = Number(e.target.value); setUp(v); engine.current?.adjust({ up: v / 10 }); }} /></label>
        </div>}
        <div className="to-faces"><p>¿Sin cámara a mano? Prueba con un rostro de ejemplo.</p><div>{[1, 2, 3].map((n) => <button key={n} type="button" onClick={() => photo(`/tryon/modelo-${n}.webp`)} aria-label={`Rostro de ejemplo ${n}`}><img src={`/tryon/modelo-${n}.webp`} alt="" loading="lazy" /></button>)}</div></div>
        <p className="fine">{f.measured ? "El porte se calcula con las medidas del marco y el ancho de tus iris. Es aproximado." : "Este marco todavía no tiene sus medidas publicadas: lo mostramos en un ancho promedio."}{f.model && " Este se ve en 3D, con un modelo de referencia."} El probador no mide tu distancia pupilar ni reemplaza una prueba de ajuste.</p>
      </div>
    </div>
  );
}
