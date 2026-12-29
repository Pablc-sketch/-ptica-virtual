"use client";

import Image from "next/image";
import Link from "next/link";
import { useRef, useState } from "react";
import type { CatalogProduct } from "@/lib/catalog-types";
import { toggleFavorite, useFavorites } from "@/lib/local-store";
import { productPrice } from "@/lib/product-price";

const TABS = [
  { id: "optical", label: "Con receta", all: "/marcos", allLabel: "Ver todos los marcos" },
  { id: "solar", label: "De sol", all: "/marcos?categoria=sol", allLabel: "Ver todos los de sol" },
] as const;

function ShelfCard({ p }: { p: CatalogProduct }) {
  const saved = useFavorites().includes(p.id);
  const variants = p.variants ?? [];
  const [color, setColor] = useState(0);
  const variant = variants[color];
  const img = variant?.front ?? p.images[0];
  const href = `/marcos/${p.slug}${color > 0 && variant ? `?color=${variant.id}` : ""}`;
  return (
    <li className="shelf-card">
      <Link href={href} className="shelf-photo" aria-label={`Ver ${p.name}${variant ? `, ${variant.name}` : ""}`}>
        <Image src={img.url} alt={img.alt} fill sizes="(min-width:1024px) 380px, 78vw" />
      </Link>
      <button type="button" className="shelf-save" aria-pressed={saved} aria-label={saved ? `Quitar ${p.name} de favoritos` : `Guardar ${p.name} en favoritos`} onClick={() => toggleFavorite(p.id)}>
        <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" fill={saved ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8"><path d="M12 20s-7-4.6-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.4-7 10-7 10Z" /></svg>
      </button>
      <div className="shelf-info">
        <h3><Link href={href}>{p.name}</Link></h3>
        <p className="shelf-price">{productPrice(p).text}</p>
        <p className="shelf-color">{variant?.name ?? p.color}</p>
      </div>
      <div className="card-swatches" role="group" aria-label={`Colores de ${p.name}`}>
        {variants.length > 1 && variants.map((v, i) => (
          <button key={v.id} type="button" aria-pressed={i === color} aria-label={v.name} title={v.name} onClick={() => setColor(i)}>
            <span aria-hidden="true" style={{ background: v.hex2 ? `linear-gradient(135deg, ${v.hex} 50%, ${v.hex2} 50%)` : v.hex }} />
          </button>
        ))}
      </div>
    </li>
  );
}

// Repisa que se desliza con el dedo. En computador se mueve también con las flechas.
export function FrameShelf({ products }: { products: CatalogProduct[] }) {
  const [tab, setTab] = useState<(typeof TABS)[number]>(TABS[0]);
  const rail = useRef<HTMLUListElement>(null);
  const shown = products.filter((p) => (tab.id === "solar") === (p.use === "solar"));
  const move = (dir: 1 | -1) => {
    const el = rail.current;
    if (!el) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollBy({ left: dir * el.clientWidth * 0.8, behavior: calm ? "auto" : "smooth" });
  };
  const pick = (t: (typeof TABS)[number]) => { setTab(t); rail.current?.scrollTo({ left: 0 }); };
  return (
    <>
      <div className="shelf-bar container-page">
        <div className="shelf-tabs" role="group" aria-label="Tipo de lentes">
          {TABS.map((t) => <button key={t.id} type="button" aria-pressed={t.id === tab.id} onClick={() => pick(t)}>{t.label}</button>)}
        </div>
        <div className="shelf-arrows">
          <button type="button" aria-label="Marcos anteriores" onClick={() => move(-1)}><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg></button>
          <button type="button" aria-label="Marcos siguientes" onClick={() => move(1)}><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg></button>
        </div>
      </div>
      <ul className="shelf" ref={rail} key={tab.id} aria-label={tab.id === "solar" ? "Lentes de sol" : "Marcos para tu receta"}>
        {shown.map((p) => <ShelfCard key={p.id} p={p} />)}
      </ul>
      <p className="shelf-note container-page"><Link href={tab.all}>{tab.allLabel}</Link><span>Fotos retocadas del marco. Confirmamos disponibilidad antes de que pagues.</span></p>
    </>
  );
}
