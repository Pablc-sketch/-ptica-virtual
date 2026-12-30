"use client";

import { getImageProps } from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import type { Scene } from "@/lib/site-content";
import { FramePhoto } from "./frame-photo";

export type HeroFrame = { id: string; word: string; tone: string; src: string; alt: string; href: string; name: string; price: string; scene?: Scene | null };

// Ancho aproximado del nombre, en em, para que siempre llene la pantalla sin salirse.
const wordEm = (w: string) => [...w].reduce((n, c) => n + (/[ijlI.]/.test(c) ? 0.24 : /[rtfsz]/.test(c) ? 0.37 : /[mwMW]/.test(c) ? 0.82 : /[A-ZÑÁÉÍÓÚ]/.test(c) ? 0.62 : 0.48), 0);
const QUERY = "(prefers-reduced-motion: reduce)";
const watchMotion = (cb: () => void) => { const m = window.matchMedia(QUERY); m.addEventListener("change", cb); return () => m.removeEventListener("change", cb); };

const SPOTS = (s: Scene) => Object.fromEntries(([["d", s.spot.desktop], ["m", s.spot.mobile]] as const).flatMap(([k, [x, y, w]]) => [[`--${k}x`, `${x}%`], [`--${k}y`, `${y}%`], [`--${k}w`, `${w}%`]]));
/** Fondo fotográfico con su propio encuadre para celular. */
function SceneArt({ scene, on, first }: { scene: Scene; on: boolean; first: boolean }) {
  const common = { alt: "", fill: true, sizes: "100vw", priority: first } as const;
  const { props: { srcSet: small } } = getImageProps({ ...common, src: scene.mobile.src }), { props: big } = getImageProps({ ...common, src: scene.desktop.src });
  // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text -- <picture> con imágenes ya optimizadas por next/image
  return <picture className={`hs-scene ${on ? "is-on" : ""}`}><source media="(max-width: 760px)" srcSet={small} /><img {...big} style={{ objectFit: "cover", objectPosition: `${scene.desktop.focal[0]}% ${scene.desktop.focal[1]}%` }} /></picture>;
}

export function HeroStage({ frames, autoplayMs, children }: { frames: HeroFrame[]; autoplayMs: number | null; children: React.ReactNode }) {
  const [i, setI] = useState(0);
  const calm = useSyncExternalStore(watchMotion, () => window.matchMedia(QUERY).matches, () => false);
  const [wanted, setPlaying] = useState<boolean | null>(null); // null: nadie ha tocado la pausa
  const playing = autoplayMs != null && frames.length > 1 && (wanted ?? !calm);
  const [turn, setTurn] = useState(0); // reinicia la barra de avance
  const root = useRef<HTMLElement>(null);
  const seen = useRef(true);
  const cur = frames[i];

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => { seen.current = e.isIntersecting; }, { threshold: 0.35 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    if (!playing || !autoplayMs) return;
    const t = setInterval(() => { if (seen.current && !document.hidden) { setI((v) => (v + 1) % frames.length); setTurn((v) => v + 1); } }, autoplayMs);
    return () => clearInterval(t);
  }, [playing, autoplayMs, frames.length, turn]);

  // La luz del estudio sigue al puntero; marco y nombre se mueven a distinta profundidad.
  const move = (e: React.PointerEvent) => {
    if (e.pointerType !== "mouse" || calm) return;
    const el = root.current!, r = el.getBoundingClientRect();
    el.style.setProperty("--px", ((e.clientX - r.left) / r.width - 0.5).toFixed(3));
    el.style.setProperty("--py", ((e.clientY - r.top) / r.height - 0.5).toFixed(3));
  };
  const drag = useRef<number | null>(null);
  const go = (n: number) => { setI((n + frames.length) % frames.length); setPlaying(false); };

  return (
    <section ref={root} className={`hs ${cur.scene ? "has-scene" : ""}`} aria-label="Marcos destacados" style={{ "--tone": cur.tone } as CSSProperties} onPointerMove={move}>
      {frames.map((f, n) => f.scene && <SceneArt key={`s-${f.id}`} scene={f.scene} on={n === i} first={n === 0} />)}
      <span className="sun" aria-hidden="true" />
      <div className="hs-stage" onPointerDown={(e) => { drag.current = e.clientX; }} onPointerUp={(e) => { const d = drag.current; drag.current = null; if (d != null && Math.abs(e.clientX - d) > 48) go(i + (e.clientX < d ? 1 : -1)); }}>
        {frames.map((f, n) => {
          const state = n === i ? "on" : n === (i + frames.length - 1) % frames.length ? "past" : "next";
          return <span key={`w-${f.id}`} className={`hs-word is-${state}`} aria-hidden="true" style={{ "--em": wordEm(f.word).toFixed(2) } as CSSProperties} hidden={!!f.scene}>{f.word}</span>;
        })}
        {frames.map((f, n) => {
          const state = n === i ? "on" : n === (i + frames.length - 1) % frames.length ? "past" : "next";
          return <FramePhoto key={f.id} src={f.src} alt={n === i ? f.alt : ""} sizes="(max-width: 760px) 112vw, 66vw" priority={n === 0} zoom className={`hs-frame is-${state} ${f.scene ? "on-scene" : ""}`} style={f.scene ? (SPOTS(f.scene) as CSSProperties) : undefined} />;
        })}
      </div>
      <div className="wrap hs-foot">
        <div className="hs-copy">{children}</div>
        <div className="hs-nav">
          <Link href={cur.href} className="hs-current" aria-live={playing ? "off" : "polite"}><strong>{cur.name}</strong><span>{cur.price}</span></Link>
          <div className="hs-thumbs" role="group" aria-label="Elegir marco destacado">
            {frames.map((f, n) => (
              <button key={f.id} type="button" aria-label={`Ver ${f.name}`} aria-pressed={n === i} onClick={() => go(n)} style={{ "--tone": f.tone } as CSSProperties}>
                <FramePhoto src={f.src} alt="" sizes="96px" />
                {n === i && playing && autoplayMs && <i key={turn} style={{ animationDuration: `${autoplayMs}ms` }} />}
              </button>
            ))}
            {frames.length > 1 && autoplayMs && (
              <button type="button" className="hs-pause" onClick={() => setPlaying(!playing)} aria-label={playing ? "Pausar el cambio automático" : "Reanudar el cambio automático"}>
                <svg viewBox="0 0 24 24" aria-hidden="true">{playing ? <path d="M8 5v14M16 5v14" /> : <path d="M8 5l11 7-11 7z" />}</svg>
              </button>
            )}
          </div>
        </div>
      </div>
      {cur.scene?.desktop.staged && <small className="hs-note">Fondo ambientado</small>}
    </section>
  );
}
