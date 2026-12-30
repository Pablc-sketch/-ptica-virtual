"use client";
import { useRef, useState, type CSSProperties } from "react";
import type { CatalogProduct } from "@/lib/catalog-types";
import { clp } from "@/lib/format";
import { TONES } from "@/lib/studio";
import { CatalogCard } from "./catalog-card";
import { FramePhoto } from "./frame-photo";

type Need = "lejos" | "cerca" | "pantalla" | "sol";
const NEEDS: [Need, string, string, string, string][] = [
  ["lejos", "Ver de lejos", "Manejar, la calle, la tele.", "optico-kensington-azul", TONES.miel],
  ["cerca", "Leer de cerca", "El celular, los libros, el trabajo fino.", "optico-perla-fucsia-nacarado", TONES.menta],
  ["pantalla", "La pantalla", "Filtro azul, sin aumento y sin receta.", "optico-bauhaus-dorado-rosa", TONES.cielo],
  ["sol", "El sol", "Cristales de color, sin aumento.", "sol-riva-plateado-con-celeste-frente", TONES.rosado],
];
/** Primero la necesidad y después los marcos que sirven, con el precio de ese par. */
export function NeedPicker({ products, rx, screens, sun, rxExtra, screensExtra }: { products: CatalogProduct[]; rx: number; screens: number; sun: number; rxExtra: number; screensExtra: number }) {
  const [need, setNeed] = useState<Need | null>(null), list = useRef<HTMLDivElement>(null);
  const from = { lejos: rx, cerca: rx, pantalla: screens, sol: sun };
  const shown = need ? products.filter((p) => (need === "sol" ? p.use === "solar" : p.use !== "solar") && p.pairBasePriceClp) : [];
  const price = (p: CatalogProduct) => clp(p.pairBasePriceClp! + (need === "sol" ? 0 : need === "pantalla" ? screensExtra : rxExtra));
  return (
    <div className="wrap np">
      <div className="np-needs" role="group" aria-label="Para qué los quieres">
        {NEEDS.map(([id, t, d, photo, tone]) => <button key={id} type="button" style={{ "--tone": tone } as CSSProperties} aria-pressed={need === id} onClick={() => { setNeed(id); requestAnimationFrame(() => list.current?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" })); }}><i aria-hidden="true"><FramePhoto src={`/products/${photo}.webp`} alt="" sizes="(max-width: 1100px) 60vw, 36vw" priority /></i><strong>{t}</strong><span>{d}</span><b>desde {clp(from[id])}</b></button>)}
      </div>
      <div ref={list} className="np-list" aria-live="polite">
        {need && <><h2>Elige el marco</h2><div className="ct-grid">{shown.map((p, i) => <CatalogCard key={`${need}${p.id}`} p={p} price={price(p)} priority={i < 3} sizes="(max-width: 620px) 100vw, 33vw"
          to={(v) => (need === "sol" ? `/marcos/${p.slug}${v ? `?color=${v}` : ""}` : `/comprar/${p.slug}?${new URLSearchParams({ para: need, ...(v ? { color: v } : {}) })}`)} />)}</div></>}
      </div>
    </div>
  );
}
