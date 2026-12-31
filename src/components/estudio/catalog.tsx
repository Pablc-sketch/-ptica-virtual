"use client";
import { SHAPE_TEXT } from "@/lib/frame-copy";
import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { CATALOG_CATEGORIES, categoryHref, matchesCategory, type CatalogCategory } from "@/lib/catalog-categories";
import { COLOR_FAMILIES, colorFamilies, distinct, filterProducts, priceSteps, sizeOf, SIZES, type Filters, type Sort } from "@/lib/catalog-filter";
import type { CatalogProduct } from "@/lib/catalog-types";
import type { StockState } from "@/lib/checkout/types";
import { clp } from "@/lib/format";
import { useFavorites } from "@/lib/local-store";
import { productPrice } from "@/lib/product-price";
import { screenPairPrice } from "@/lib/screen-lenses";
import type { Media } from "@/lib/site-content";
import { CatalogCard } from "./catalog-card";

const ALIASES: Record<string, string[]> = { oval: ["oval", "ovalado"], rectangular: ["rectangular", "rectangulares"], round: ["redondo", "redondos", "round"], "cat-eye": ["cat eye", "cat-eye", "cateye"] };
const EMPTY = { shape: "", material: "", color: "", size: "", brand: "", price: "" };
type Facet = keyof typeof EMPTY;
export type Break = { title: string; text: string; href: string; label: string; media: Media };

export function Catalog(props: { products: CatalogProduct[]; stock?: Record<string, StockState>; screen?: boolean; brk?: Break | null }) {
  const params = useSearchParams();
  return <Shelf key={params.toString()} {...props} />;
}

function Shelf({ products, stock, screen = false, brk }: { products: CatalogProduct[]; stock?: Record<string, StockState>; screen?: boolean; brk?: Break | null }) {
  const params = useSearchParams(), favs = useFavorites();
  // Se aceptan también los enlaces antiguos ?uso=solar|optical y ?genero=mujer|hombre.
  const asked = params.get("categoria") ?? (params.get("uso") === "solar" ? "sol" : params.get("genero") ?? "");
  const category: CatalogCategory = screen ? "filtro-azul" : CATALOG_CATEGORIES.some(([v]) => v === asked) ? (asked as CatalogCategory) : "";
  const wanted = params.get("forma");
  const [q, setQ] = useState(params.get("q") ?? "");
  const [f, setF] = useState(() => ({ ...EMPTY, color: params.get("color") ?? "", shape: wanted ? products.find((p) => p.frameShape && (ALIASES[wanted] ?? [wanted]).includes(p.frameShape.toLowerCase()))?.frameShape ?? "" : "" }));
  const [sort, setSort] = useState<Sort>("recomendado");
  const [onlyFavs, setOnlyFavs] = useState(params.get("favoritos") === "1");
  const [open, setOpen] = useState(false);
  const search = useRef<HTMLInputElement>(null);
  useEffect(() => { if (params.get("buscar") === "1") search.current?.focus(); }, [params]);

  const pool = useMemo(() => products.filter((p) => matchesCategory(p, category)), [products, category]);
  // Un filtro aparece solo cuando sirve para separar: con una sola marca o sin medidas no se muestra.
  const facets = useMemo(() => {
    const colors = new Set(pool.flatMap((p) => (p.variants?.length ? p.variants.map((v) => v.name) : [p.color])).flatMap(colorFamilies)), sizes = new Set(pool.map(sizeOf));
    const all: { id: Facet; label: string; options: { value: string; text: string; hint?: string; hex?: string }[] }[] = [
      { id: "shape", label: "Forma", options: distinct(pool, "frameShape").map((v) => ({ value: v, text: SHAPE_TEXT[v] ?? v })) },
      { id: "color", label: "Color", options: COLOR_FAMILIES.filter(([id]) => colors.has(id)).map(([value, text, hex]) => ({ value, text, hex })) },
      { id: "material", label: "Material", options: distinct(pool, "material").map((v) => ({ value: v, text: v.replace(/ \(.*\)$/, "") })) },
      { id: "size", label: "Talla", options: SIZES.filter(([id]) => sizes.has(id)).map(([value, text, hint]) => ({ value, text, hint })) },
      { id: "price", label: "Precio", options: screen ? [] : priceSteps(pool).map((n) => ({ value: String(n), text: clp(n) })) },
      { id: "brand", label: "Marca", options: distinct(pool, "brand").map((v) => ({ value: v, text: v })) },
    ];
    return all.filter((x) => x.options.length > 1);
  }, [pool, screen]);
  const list = useMemo(() => filterProducts(pool, { q, onlyFavs, sort, ...f } satisfies Filters, favs), [pool, q, onlyFavs, sort, f, favs]);

  const active = facets.flatMap((x) => (f[x.id] ? [{ id: x.id, text: x.options.find((o) => o.value === f[x.id])?.text ?? f[x.id] }] : []));
  const dirty = active.length > 0 || Boolean(q) || onlyFavs;
  const clear = () => { setQ(""); setF(EMPTY); setOnlyFavs(false); };
  const price = (p: CatalogProduct) => { if (!screen) return productPrice(p).text; const n = screenPairPrice(p); return n ? `Desde ${clp(n)}` : "Precio por confirmar"; };

  const none = onlyFavs && !favs.length ? ["Todavía no guardas ninguno", "Toca el corazón de un marco y lo encuentras aquí."]
    : q.trim() ? [`No tenemos marcos para «${q.trim()}»`, active.length || onlyFavs ? "Saca un filtro o prueba con otro nombre o color." : "Prueba con otro nombre o color."] : ["Ningún marco calza con esos filtros", "Saca uno y aparecen más."];

  if (!products.length) return <div className="wrap ct-none"><h2>Estamos preparando el catálogo</h2><p>Todavía no hay marcos publicados. Escríbenos y te mostramos lo que tenemos.</p><a href="https://wa.me/56975512281" className="btn-solid">Escribir por WhatsApp</a></div>;
  return (
    <section className="wrap ct" aria-label="Marcos">
      {!screen && <nav className="ct-tabs" aria-label="Categoría">{CATALOG_CATEGORIES.map(([v, label]) => <Link key={v} href={categoryHref(v)} aria-current={category === v ? "page" : undefined}>{label}</Link>)}</nav>}
      <div className="ct-bar">
        <label className="ct-search"><span className="sr-only">Buscar marcos</span>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM15.5 15.5 21 21" /></svg>
          <input ref={search} type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nombre o color" /></label>
        <button type="button" className="ct-toggle" aria-expanded={open} aria-controls="filtros" onClick={() => setOpen((v) => !v)}>Filtrar{active.length > 0 && ` (${active.length})`}</button>
        <label className="ct-sort"><span>Ordenar por</span>
          <select value={sort} onChange={(e) => setSort(e.target.value as Sort)}><option value="recomendado">Novedades</option><option value="nombre">Nombre</option>{facets.some((x) => x.id === "price") && <><option value="precio">Precio, de menor a mayor</option><option value="precio-desc">Precio, de mayor a menor</option></>}</select></label>
      </div>
      <div id="filtros" className="ct-panel" hidden={!open}>
        {facets.map((x) => (
          <fieldset key={x.id}><legend>{x.label}</legend>
            <div>{x.options.map((o) => (
              <button key={o.value} type="button" aria-pressed={f[x.id] === o.value} onClick={() => setF((s) => ({ ...s, [x.id]: s[x.id] === o.value ? "" : o.value }))}>
                {o.hex && <i style={{ background: o.hex }} />}{o.text}{o.hint && <small>{o.hint}</small>}
              </button>))}</div>
          </fieldset>
        ))}
        <fieldset><legend>Guardados</legend><div><button type="button" aria-pressed={onlyFavs} onClick={() => setOnlyFavs((v) => !v)}>Mis favoritos</button></div></fieldset>
      </div>
      <p className="ct-count" role="status" aria-live="polite">
        <span>{list.length} {list.length === 1 ? "marco" : "marcos"}</span>
        {active.map((a) => <button key={a.id} type="button" onClick={() => setF((s) => ({ ...s, [a.id]: "" }))} aria-label={`Quitar filtro ${a.text}`}>{a.text}<b aria-hidden="true">×</b></button>)}
        {onlyFavs && <button type="button" onClick={() => setOnlyFavs(false)} aria-label="Quitar filtro favoritos">Favoritos<b aria-hidden="true">×</b></button>}
        {dirty && <button type="button" className="lnk" onClick={clear}>Limpiar</button>}
      </p>
      {list.length === 0 ? (
        <div className="ct-none"><h2>{none[0]}</h2><p>{none[1]}</p><button type="button" className="btn-solid" onClick={clear}>Ver todos los marcos</button></div>
      ) : (
        <div className="ct-grid">
          {list.map((p, i) => [
            brk && !dirty && !screen && category === "" && i === 6 ? (
              <Link key="pausa" href={brk.href} className="ct-break"><Image src={brk.media.src} alt={brk.media.alt} fill sizes="(max-width: 760px) 100vw, 66vw" style={{ objectPosition: `${brk.media.focal[0]}% ${brk.media.focal[1]}%` }} /><span><strong>{brk.title}</strong>{brk.text}<b className="lnk">{brk.label}</b></span>{brk.media.staged && <small>Imagen ambientada</small>}</Link>
            ) : null,
            <CatalogCard key={p.id} p={p} price={price(p)} color={f.color || undefined} stock={stock} priority={i < 3} sizes="(max-width: 620px) 100vw, (max-width: 1100px) 50vw, 33vw"
              to={(v) => (screen ? `/comprar/${p.slug}?${new URLSearchParams({ para: "pantalla", ...(v ? { color: v } : {}) })}` : `/marcos/${p.slug}${v ? `?color=${v}` : ""}`)} />,
          ])}
        </div>
      )}
    </section>
  );
}
