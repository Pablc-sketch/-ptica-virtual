"use client";
import Link from "next/link";
import { useState, type CSSProperties } from "react";
import type { CatalogProduct } from "@/lib/catalog-types";
import { colorFamilies } from "@/lib/catalog-filter";
import type { StockState } from "@/lib/checkout/types";
import { TONES, toneFor } from "@/lib/studio";
import { FavButton } from "./fav-button";
import { FramePhoto } from "./frame-photo";

const STOCK: Partial<Record<StockState, string>> = { agotado: "Agotado", ultimas: "Últimas unidades" };

/** Marco del catálogo: los puntos cambian el color sin salir de la lista. `to` arma el destino según el color elegido. */
export function CatalogCard({ p, price, color, stock, to, priority, sizes }: {
  p: CatalogProduct; price: string; color?: string; stock?: Record<string, StockState>; to: (variantId: string | null) => string; priority?: boolean; sizes: string;
}) {
  const looks = (p.variants ?? []).filter((v) => v.front);
  const first = color ? Math.max(0, looks.findIndex((v) => colorFamilies(v.name).includes(color))) : 0;
  const [picked, setPicked] = useState<number | null>(null);
  const n = picked ?? first, v = looks[n], front = v?.front ?? p.images[0], name = p.name.split(" · ")[0], colorName = v?.name ?? p.color;
  const state = stock?.[`${p.id}:${v?.id ?? ""}`], note = state && STOCK[state];
  return (
    <article className={`ct-card ${state === "agotado" ? "is-out" : ""}`}>
      <Link href={to(v?.id ?? null)} className={`tl ${v?.back ? "has-back" : ""}`}>
        <span className="tl-stage" style={{ "--tone": TONES[toneFor(colorName)] } as CSSProperties}>
          <FramePhoto key={front.url} src={front.url} alt={front.alt} sizes={sizes} className="tl-front" priority={priority} />
          {v?.back && <FramePhoto key={v.back.url} src={v.back.url} alt="" sizes={sizes} className="tl-back" />}
          {note && <em>{note}</em>}
        </span>
        <span className="tl-meta"><strong>{name}</strong><span>{price}</span><small>{colorName}{p.use === "solar" ? ", de sol" : ""}</small></span>
      </Link>
      <FavButton id={p.id} name={name} className="ct-fav" />
      {looks.length > 1 && (
        <div className="ct-dots" role="group" aria-label={`Colores de ${name}`}>
          {looks.map((x, i) => (
            <button key={x.id} type="button" aria-pressed={i === n} aria-label={x.name} title={x.name} onClick={() => setPicked(i)}>
              <span style={{ background: x.hex2 ? `linear-gradient(135deg,${x.hex} 50%,${x.hex2} 50%)` : x.hex }} />
            </button>
          ))}
        </div>
      )}
    </article>
  );
}
