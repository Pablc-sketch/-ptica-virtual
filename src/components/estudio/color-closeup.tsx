"use client";

import Link from "next/link";
import { useRef, useState, type CSSProperties } from "react";
import { FramePhoto } from "./frame-photo";

export type CloseupColor = { id: string; name: string; tone: string; src: string; alt: string };

/** Acercamiento a un marco: al elegir un color, el nuevo se abre en círculo desde donde tocaste. */
export function ColorCloseup({ title, text, href, colors }: { title: string; text: string; href: string; colors: CloseupColor[] }) {
  const [layers, setLayers] = useState<{ c: CloseupColor; k: number; at: string }[]>([{ c: colors[0], k: 0, at: "50% 50%" }]);
  const root = useRef<HTMLElement>(null);
  const cur = layers[layers.length - 1].c;
  const pick = (c: CloseupColor, el: HTMLElement) => {
    if (c.id === cur.id || !root.current) return;
    const a = root.current.getBoundingClientRect(), b = el.getBoundingClientRect();
    const at = `${b.left - a.left + b.width / 2}px ${b.top - a.top + b.height / 2}px`;
    setLayers((l) => [l[l.length - 1], { c, k: l[l.length - 1].k + 1, at }]);
  };
  return (
    <section ref={root} className="cu" aria-labelledby="cu-title">
      {layers.map((l, n) => (
        <div key={l.k} className={`cu-layer ${n > 0 ? "is-new" : ""}`} style={{ "--tone": l.c.tone, "--at": l.at } as CSSProperties} aria-hidden={n < layers.length - 1}>
          <FramePhoto src={l.c.src} alt={n === layers.length - 1 ? l.c.alt : ""} sizes="(max-width: 760px) 190vw, 125vw" zoom />
        </div>
      ))}
      <div className="wrap cu-in">
        <div className="cu-copy">
          <h2 id="cu-title">{title}</h2>
          <p>{text}</p>
        </div>
        <div className="cu-pick">
          <div role="group" aria-label="Color del marco">
            {colors.map((c) => (
              <button key={c.id} type="button" aria-pressed={c.id === cur.id} onClick={(e) => pick(c, e.currentTarget)}>
                <span style={{ "--tone": c.tone } as CSSProperties}><FramePhoto src={c.src} alt="" sizes="120px" /></span>{c.name}
              </button>
            ))}
          </div>
          <Link href={`${href}?color=${cur.id}`} className="lnk">Ver este color</Link>
        </div>
      </div>
    </section>
  );
}
