"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type CSSProperties } from "react";
import { addToCart } from "@/lib/cart";
import { CompareButton } from "@/components/compare-button";
import { clp } from "@/lib/format";
import { track } from "@/lib/visits";
import { FavButton } from "./fav-button";
import { FramePhoto } from "./frame-photo";
import { FrameSpin } from "@/components/viewer3d-spin";

const Viewer3D = dynamic(() => import("@/components/viewer3d"), { ssr: false, loading: () => <p className="pv-wait" role="status">Cargando el 3D…</p> });

export type ViewColor = { id: string | null; name: string; tone: string; front: { url: string; alt: string }; back: { url: string; alt: string } | null };
export type ViewLens = { id: string; name: string; note: string; totalClp: number };
export type ViewScene = { url: string; alt: string };

export function ProductView({ id, slug, name, kind, solar, colors, scenes, lenses, priceClp, initial, model, children }: {
  id: string; slug: string; name: string; kind: { label: string; href: string }; solar: boolean; colors: ViewColor[]; scenes: ViewScene[];
  lenses: ViewLens[]; priceClp: number | null; initial: number; model: { url: string; variantId: string | null; note: string; spin: { path: string; count: number } | null } | null; children: React.ReactNode;
}) {
  const [n, setN] = useState(initial);
  const [lens, setLens] = useState(lenses[0]?.id ?? null);
  const group = useId();
  useEffect(() => track("ficha", id), [id]);
  const [mode, setMode] = useState<"foto" | "3d">("foto");
  const [slide, setSlide] = useState(0);
  const rail = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const c = colors[n];
  const spin = model && model.variantId === c.id ? model : null; // nunca se muestra el 3D de otro color
  const spinAt = model ? colors.findIndex((k) => k.id === model.variantId) : -1;
  const total = lenses.find((l) => l.id === lens)?.totalClp ?? priceClp;
  const buy = `/comprar/${slug}?${new URLSearchParams({ ...(c.id ? { color: c.id } : {}), ...(lens ? { cristal: lens } : {}) })}`;
  // Los de sol no tienen nada más que elegir: van directo al carrito.
  const add = () => { if (addToCart({ productId: id, variantId: c.id, lens: { kind: "sol" }, quantity: 1 })) router.push("/carrito"); else router.push(buy); };
  const button = total == null ? null : solar
    ? <button type="button" className="btn-buy" onClick={add}><span>Agregar al carrito</span><b>{clp(total)}</b></button>
    : <Link href={buy} className="btn-buy" aria-label={`Comprar ${name}, ${clp(total)}`}><span>Comprar</span><b>{clp(total)}</b></Link>;
  const slides = 1 + (c.back ? 1 : 0) + scenes.length;

  const pick = (k: number) => {
    setN(k); setMode("foto");
    rail.current?.scrollTo({ left: 0 });
    const u = new URL(window.location.href);
    if (colors[k].id) u.searchParams.set("color", colors[k].id);
    window.history.replaceState(null, "", u.pathname + u.search);
  };

  return (
    <div className="pv" style={{ "--tone": c.tone } as CSSProperties}>
      <div className="pv-media">
        <div className="pv-rail" ref={rail} onScroll={(e) => setSlide(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))} tabIndex={0} role="group" aria-label={`Fotos de ${name}`}>
          <div className="pv-main">
            {mode === "3d" && spin
              ? <div className="pv-spin">{spin.spin ? <FrameSpin spin={spin.spin} name={name} start={4} className="pv-turn" /> : <Viewer3D url={spin.url} onError={() => setMode("foto")} />}<small><strong>Arrastra para girarlo.</strong> {spin.note}</small></div>
              : <FramePhoto key={c.front.url} src={c.front.url} alt={c.front.alt} sizes="(max-width: 960px) 100vw, 64vw" priority zoom className="pv-in" />}
          </div>
          {c.back && <div className="pv-back"><FramePhoto key={c.back.url} src={c.back.url} alt={c.back.alt} sizes="(max-width: 960px) 100vw, 40vw" className="pv-in" /></div>}
          {scenes.map((s) => (
            <figure key={s.url} className="pv-scene"><Image src={s.url} alt={s.alt} fill sizes="(max-width: 960px) 100vw, 42vw" /><figcaption>Imagen ambientada</figcaption></figure>
          ))}
        </div>
        {slides > 1 && mode === "foto" && <p className="pv-count" aria-hidden="true">{Math.min(slide + 1, slides)} de {slides}</p>}
        {spin && <button type="button" className="btn-line pv-3d" aria-pressed={mode === "3d"} onClick={() => { setMode(mode === "3d" ? "foto" : "3d"); rail.current?.scrollTo({ left: 0 }); }}>{mode === "3d" ? "Ver la foto" : "Girar en 3D"}</button>}
        {!spin && spinAt >= 0 && <button type="button" className="btn-line pv-3d" onClick={() => { pick(spinAt); setMode("3d"); }}>Girar el {colors[spinAt].name.toLowerCase()}</button>}
      </div>

      <div className="pv-panel">
        <nav aria-label="Ruta" className="pv-path"><Link href="/marcos">Marcos</Link><span aria-hidden="true">/</span><Link href={kind.href}>{kind.label}</Link></nav>
        <div className="pv-title">
          <h1>{name}</h1>
          <FavButton id={id} name={name} />
        </div>

        {colors.length > 1 ? (
          <fieldset className="pv-colors">
            <legend>{c.name}<span>{colors.length} colores</span></legend>
            <div>
              {colors.map((k, idx) => (
                <label key={k.id ?? idx} title={k.name} className={idx === n ? "is-on" : ""}>
                  <input type="radio" name={`${group}color`} ref={(el) => { if (el) el.checked = idx === n; }} checked={idx === n} onChange={() => pick(idx)} />
                  <span style={{ "--tone": k.tone } as CSSProperties}><FramePhoto src={k.front.url} alt={k.name} sizes="120px" /></span>
                </label>
              ))}
            </div>
          </fieldset>
        ) : <p className="pv-one">{c.name}</p>}

        {lenses.length > 0 && (
          <fieldset className="pv-lenses">
            <legend>Cristales con tu receta</legend>
            {lenses.map((l) => (
              <label key={l.id} className={l.id === lens ? "is-on" : ""}>
                <input type="radio" name={`${group}cristal`} ref={(el) => { if (el) el.checked = l.id === lens; }} checked={l.id === lens} onChange={() => setLens(l.id)} />
                <span><strong>{l.name}</strong><small>{l.note}</small></span>
                <b>{clp(l.totalClp)}</b>
              </label>
            ))}
          </fieldset>
        )}
        {solar && <p className="pv-note">El par completo, con sus cristales de color y sin aumento.</p>}

        {button ?? <a href="https://wa.me/56975512281" className="btn-buy"><span>Preguntar el precio</span></a>}
        <Link href={`/probador?marco=${slug}${c.id ? `&color=${c.id}` : ""}`} className="btn-line pv-try">Probármelos</Link>
        <p className="cf-law">{solar ? <><strong>Con derecho a retracto:</strong> 10 días desde que los recibes, sin uso.</> : <><strong>Con receta, sin derecho a retracto:</strong> se fabrican con tu graduación. Si no salen como dice tu receta, los rehacemos o te devolvemos la plata. La garantía legal de 6 meses corre igual.</>}</p>
        <ul className="pv-facts">
          <li>Confirmamos que haya stock de tu color antes de que pagues.</li>
          <li>El envío se cobra aparte y lo ves antes de pagar.</li>
          {!solar && <li>Mandas tu receta antes de pagar y la revisa un profesional.</li>}
        </ul>
        <CompareButton id={id} />
        {children}
      </div>

      {button && <div className="pv-bar"><span><strong>{name}</strong>{c.name}</span>{button}</div>}
    </div>
  );
}
