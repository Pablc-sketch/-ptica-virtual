"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { startWatchingEyes } from "@/lib/watching-eyes";

const FRAMES = [
  { slug: "cat-eye-ambar", name: "Riviera", src: "/portada/riviera.webp", height: 389 },
  { slug: "cat-eye-mosaico", name: "Brera", src: "/portada/brera.webp", height: 382 },
  { slug: "ovalo-negro", name: "Soho", src: "/portada/soho.webp", height: 310 },
];

export function TryBanner() {
  const [on, setOn] = useState(0);
  const stage = useRef<HTMLDivElement>(null);
  useEffect(() => (stage.current ? startWatchingEyes(stage.current) : undefined), []);
  return (
    <section className="try" aria-labelledby="try-title">
      <div className="container-page try-in">
        <div className="try-copy">
          <h2 id="try-title" className="display">Pruébatelos sin salir de tu casa</h2>
          <p>Sube una foto o usa la cámara y mira cómo te queda cada marco. Tu foto no sale de tu teléfono.</p>
          <Link href={`/probador?marco=${FRAMES[on].slug}`} className="btn">Probarme el {FRAMES[on].name}</Link>
        </div>
        <div className="try-stage" ref={stage}>
          <div className="eyes" aria-hidden="true" key={on}><span className="eye"><span className="eye-pupil" /></span><span className="eye"><span className="eye-pupil" /></span></div>
          {FRAMES.map((f, i) => <Image key={f.slug} src={f.src} alt={i === on ? `Marco ${f.name} visto de frente` : ""} aria-hidden={i !== on} data-on={i === on} className="try-frame" width={1200} height={f.height} sizes="(min-width:1024px) 640px, 92vw" />)}
        </div>
        <div className="try-picks" role="group" aria-label="Cambiar de marco">
          {FRAMES.map((f, i) => <button key={f.slug} type="button" aria-pressed={i === on} onClick={() => setOn(i)}>{f.name}</button>)}
        </div>
      </div>
    </section>
  );
}
