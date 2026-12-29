"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { CatalogProduct } from "@/lib/catalog-types";
import { DUEL_ROUNDS, pickSide, startDuel, type Side } from "@/lib/frame-duel";
import { productPrice } from "@/lib/product-price";

const photo = (p: CatalogProduct) => p.variants?.[0]?.front ?? p.images[0];
const KINDS = [{ id: "optical", label: "Con receta" }, { id: "solar", label: "De sol" }] as const;

// "¿Mejor uno o dos?": la pregunta del examen de la vista, para elegir marco.
export function FrameDuel({ products }: { products: CatalogProduct[] }) {
  const pool = (kind: string) => products.filter((p) => (kind === "solar") === (p.use === "solar"));
  const [kind, setKind] = useState<string>("optical");
  const [duel, setDuel] = useState(() => startDuel(pool("optical")));
  const [picked, setPicked] = useState<Side | null>(null);
  const timer = useRef(0), result = useRef<HTMLHeadingElement>(null), asked = useRef(false);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  useEffect(() => { if (duel?.winner && asked.current) result.current?.focus({ preventScroll: true }); }, [duel?.winner]);
  if (!duel) return null;

  const restart = (k: string) => { window.clearTimeout(timer.current); setPicked(null); setKind(k); setDuel(startDuel(pool(k))); };
  const pick = (side: Side) => {
    if (picked !== null) return;
    asked.current = true;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setDuel(pickSide(duel, side)); return; }
    setPicked(side);
    timer.current = window.setTimeout(() => { setDuel(pickSide(duel, side)); setPicked(null); }, 420);
  };
  const w = duel.winner, others = duel.liked.filter((p) => p.id !== w?.id).slice(0, 3);
  return (
    <section className="duel" id="elige" aria-labelledby="duel-title">
      <div className="duel-head container-page">
        <h2 id="duel-title" className="display">¿Mejor uno o dos?</h2>
        <div className="shelf-tabs" role="group" aria-label="Tipo de lentes">
          {KINDS.map((k) => <button key={k.id} type="button" aria-pressed={k.id === kind} onClick={() => restart(k.id)}>{k.label}</button>)}
        </div>
      </div>
      {w ? (
        <div className="duel-result">
          <div className="duel-disc"><Image src={photo(w).url} alt={photo(w).alt} fill sizes="(min-width:900px) 760px, 100vw" /></div>
          <div className="duel-result-copy">
            <h3 ref={result} tabIndex={-1} className="display">{w.name.split(" · ")[0]}</h3>
            <p>Este es el tuyo. {productPrice(w).text}{w.use === "solar" ? ", el par completo." : ", con cristales y antirreflejo."}</p>
            <div className="duel-actions">
              {w.use === "solar" ? <Link href={`/marcos/${w.slug}`} className="btn">Ver colores y comprar</Link> : <Link href={`/cotizar-receta?marco=${w.slug}`} className="btn">Elegir mis cristales</Link>}
              <Link href={`/probador?marco=${w.slug}`} className="btn btn-ghost">Probármelo en una foto</Link>
            </div>
            {others.length > 0 && <p className="duel-others">También te gustó {others.map((p, i) => <span key={p.id}>{i > 0 && (i === others.length - 1 ? " y " : ", ")}<Link href={`/marcos/${p.slug}`}>{p.name.split(" · ")[0]}</Link></span>)}.</p>}
            <button type="button" className="hero-link" onClick={() => restart(kind)}>Empezar de nuevo</button>
          </div>
        </div>
      ) : (
        <div className="duel-pair" data-picked={picked ?? undefined}>
          {duel.pair.map((p, i) => (
            <button key={i} type="button" className="duel-side" onClick={() => pick(i as Side)} aria-label={`Prefiero el ${i + 1}: ${p.name}`}>
              <span className="duel-number" aria-hidden="true">{i + 1}</span>
              <span className="duel-disc" key={p.id}><Image src={photo(p).url} alt="" fill sizes="(min-width:900px) 48vw, 92vw" /></span>
              <span className="duel-name"><strong>{p.name.split(" · ")[0]}</strong><span>{productPrice(p).text}</span></span>
            </button>
          ))}
        </div>
      )}
      <div className="duel-foot container-page">
        <p role="status">{w ? "Listo, ya tienes tu marco" : `Pregunta ${duel.round} de ${DUEL_ROUNDS}. Toca el que más te guste.`}</p>
        <Link href={kind === "solar" ? "/marcos?categoria=sol" : "/marcos"}>Prefiero verlos todos</Link>
      </div>
    </section>
  );
}
