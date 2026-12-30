"use client";
import { useState } from "react";
import { clp } from "@/lib/format";
import { SECTIONS, TONES, type Pickable, type SiteContent } from "@/lib/admin/content";

/** Esquema de la portada con las fotos y textos del borrador. La vista exacta la da la tienda; aquí se revisan orden, largo y contraste. */
export function ContentPreview({ c, frames }: { c: SiteContent; frames: Pickable[] }) {
  const [wide, setWide] = useState(false), [i, setI] = useState(0);
  const slides = c.hero.slides.filter((s) => s.visible), s = slides[Math.min(i, slides.length - 1)], f = s && frames.find((x) => x.slug === s.productSlug);
  const pic = (slug: string, color: string | null) => { const p = frames.find((x) => x.slug === slug); return (color ? p?.colors.find((x) => x.name === color)?.image : null) ?? p?.image ?? ""; };
  const prices = frames.flatMap((x) => (x.priceClp ? [x.priceClp] : [])), from = prices.length ? clp(Math.min(...prices)) : "(falta el precio)";
  const src = s ? pic(s.productSlug, s.color) : "";
  return (
    <section aria-label="Vista previa">
      <div className="pn-pv-head"><h2>Vista previa</h2><div className="pn-seg" role="group" aria-label="Tamaño"><button type="button" aria-pressed={!wide} onClick={() => setWide(false)}>Celular</button><button type="button" aria-pressed={wide} onClick={() => setWide(true)}>Computador</button></div></div>
      <div className="pn-pv" data-wide={wide || undefined}>
        {c.announcement?.text && <p className="pn-pv-note">{c.announcement.text}</p>}
        {c.sections.filter((x) => x.visible).map((x) => x.id === "hero" ? (
          <div key={x.id} className="pn-pv-hero" style={{ background: s ? TONES[s.tone] : undefined }}>
            {s && <b aria-hidden="true">{s.word}</b>}
            {/* eslint-disable-next-line @next/next/no-img-element -- esquema del editor */}
            {src && <img src={src} alt={f ? `Marco ${f.name}` : ""} />}
            <div><h3>{c.hero.title}</h3><p>{c.hero.text.replace("{precio}", from)}</p><span className="pn-pv-btn">{c.hero.cta.label}</span>{c.hero.secondary && <span className="pn-pv-link">{c.hero.secondary.label}</span>}</div>
            {slides.length > 1 && <div className="pn-pv-dots">{slides.map((q, k) => <button key={q.id} type="button" aria-label={`Ver ${q.word}`} aria-pressed={q === s} onClick={() => setI(k)} />)}</div>}
          </div>
        ) : x.id === "novedades" ? (
          <div key={x.id} className="pn-pv-sec"><h4>{c.showcase.title}</h4><div className="pn-pv-tiles">{c.showcase.tiles.map((t, k) => <div key={k} data-big={t.size === "escena" || undefined}>
            {/* eslint-disable-next-line @next/next/no-img-element -- esquema del editor */}
            <img src={t.media?.src || pic(t.productSlug, t.color)} alt="" style={t.media ? { objectFit: "cover", objectPosition: `${t.media.focal[0]}% ${t.media.focal[1]}%` } : undefined} /></div>)}</div></div>
        ) : x.id === "colecciones" ? (
          <div key={x.id} className="pn-pv-sec"><h4>Colecciones</h4><div className="pn-pv-cols">{c.collections.filter((k) => k.visible).map((k, n) => <div key={n}>
            {/* eslint-disable-next-line @next/next/no-img-element -- esquema del editor */}
            {k.cover.src && <img src={k.cover.src} alt="" style={{ objectPosition: `${k.cover.focal[0]}% ${k.cover.focal[1]}%` }} />}<strong>{k.title}</strong></div>)}</div></div>
        ) : x.id === "materiales" ? <div key={x.id} className="pn-pv-sec"><h4>{c.closeup.title}</h4><p>{c.closeup.text}</p></div>
          : <div key={x.id} className="pn-pv-sec pn-pv-fixed">{SECTIONS[x.id]}</div>)}
      </div>
      <p className="pn-soft pn-small">Es un esquema para revisar orden y textos. El diseño final es el de la tienda.</p>
    </section>
  );
}
