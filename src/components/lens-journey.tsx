"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { startLensJourney } from "@/lib/lens-journey";

const FRAME = "/portada/riviera.webp";

// Sin JavaScript o con "reducir movimiento" se ve el titular nítido y el marco quieto (portada.css).
export function LensJourney() {
  const track = useRef<HTMLElement>(null), canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => (track.current && canvas.current ? startLensJourney(track.current, canvas.current, FRAME) : undefined), []);
  return (
    <section className="journey" ref={track} aria-labelledby="hero-title">
      <div className="journey-stage">
        <canvas ref={canvas} className="journey-canvas" aria-hidden="true" />
        <div className="journey-still">
          <h1 id="hero-title" className="display">Mira lo que te estabas perdiendo</h1>
          <Image src={FRAME} alt="Marco Riviera Ámbar visto de frente" width={1200} height={389} sizes="92vw" />
        </div>
        <div className="journey-foot container-page">
          <p className="hero-lede">Lentes con tu receta desde <strong>$38.000</strong>, con marco y antirreflejo incluidos.</p>
          <div className="hero-actions">
            <a href="#elige" className="btn">Elegir mi marco</a>
            <Link href="/marcos/cat-eye-ambar" className="hero-link">Quiero estos</Link>
          </div>
        </div>
      </div>
    </section>
  );
}
