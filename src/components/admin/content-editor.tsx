"use client";
import { useEffect, useMemo, useRef, useState, useTransition, type ReactNode } from "react";
import { publishContent, saveContentDraft } from "@/app/admin/panel-actions";
import { checkContent, contentDiff, LIMITS, moveItem, SECTIONS, slugify, SLOW, TONES, type Media, type Pickable, type SiteContent, type Tone } from "@/lib/admin/content";
import type { Result } from "@/lib/admin/types";
import { ContentPreview } from "./content-preview";
import { PhotoPicker, type LibraryPhoto } from "./photo-picker";

type Set = (f: (c: SiteContent) => SiteContent) => void;
const TONE_NAME: Record<Tone, string> = { salvia: "Salvia", rosado: "Rosado", menta: "Menta", miel: "Miel", piedra: "Piedra", musgo: "Musgo", cielo: "Cielo", durazno: "Durazno", lago: "Lago" };

function Text({ label, value, max, onChange, area, hint }: { label: string; value: string; max: number; onChange: (v: string) => void; area?: boolean; hint?: string }) {
  const over = value.trim().length > max, p = { value, onChange: (e: { target: { value: string } }) => onChange(e.target.value), "aria-invalid": over || undefined };
  return <label className="pn-field"><span className="pn-count">{label}<em className={over ? "pn-bad" : ""}>{value.trim().length}/{max}</em></span>{area ? <textarea {...p} rows={2} /> : <input {...p} />}{hint && <small>{hint}</small>}</label>;
}
function Href({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return <label className="pn-field"><span>{label}</span><input value={value} onChange={(e) => onChange(e.target.value)} list="pn-paginas" placeholder="/marcos" autoCapitalize="none" spellCheck={false} /></label>;
}
function FramePick({ frames, slug, color, onChange, all = "Primer color" }: { frames: Pickable[]; slug: string; color: string | null; onChange: (slug: string, color: string | null) => void; all?: string }) {
  const f = frames.find((x) => x.slug === slug);
  return <div className="pn-fields">
    <label className="pn-field"><span>Marco</span><select value={f ? slug : ""} onChange={(e) => onChange(e.target.value, null)}>{!f && <option value="">Elegir</option>}{frames.map((x) => <option key={x.slug} value={x.slug}>{x.name}</option>)}</select></label>
    {f && f.colors.length > 0 && <label className="pn-field"><span>Color</span><select value={color ?? ""} onChange={(e) => onChange(slug, e.target.value || null)}><option value="">{all}</option>{f.colors.map((x) => <option key={x.name}>{x.name}</option>)}</select></label>}
  </div>;
}
function Row({ title, i, n, visible, onMove, onRemove, onVisible, children, thumb }: { title: string; i: number; n: number; visible?: boolean; onMove: (by: -1 | 1) => void; onRemove?: () => void; onVisible?: (v: boolean) => void; children?: ReactNode; thumb?: string | null }) {
  // eslint-disable-next-line @next/next/no-img-element -- miniatura del editor
  const pic = thumb ? <img src={thumb} alt="" /> : null;
  const head = <><span className="pn-row-thumb">{pic}</span><strong className={visible === false ? "pn-soft" : ""}>{title}</strong></>;
  return (
    <li className="pn-row" data-off={visible === false || undefined}>
      <div className="pn-row-tools">
        <button type="button" onClick={() => onMove(-1)} disabled={i === 0} aria-label={`Subir ${title}`}>↑</button><button type="button" onClick={() => onMove(1)} disabled={i === n - 1} aria-label={`Bajar ${title}`}>↓</button>
        {onVisible && <label className="pn-check"><input type="checkbox" checked={visible} onChange={(e) => onVisible(e.target.checked)} />Visible</label>}
        {onRemove && <button type="button" className="pn-bad" onClick={onRemove}>Quitar</button>}
      </div>
      {children ? <details><summary>{head}</summary><div className="pn-row-body">{children}</div></details> : <div className="pn-row-head">{head}</div>}
    </li>
  );
}
const Group = ({ title, note, open, children }: { title: string; note?: string; open?: boolean; children: ReactNode }) => <details className="pn-panel pn-group" open={open}><summary><h2>{title}</h2>{note && <span>{note}</span>}</summary><div className="pn-form">{children}</div></details>;

export function ContentEditor({ initial, published, frames, photos, demo, savedAt, live }: { initial: SiteContent; published: SiteContent | null; frames: Pickable[]; photos: LibraryPhoto[]; demo: boolean; savedAt: string | null; live: string | null }) {
  const [c, setC] = useState(initial), [saved, setSaved] = useState(initial), [r, setR] = useState<Result>({}), [confirm, setConfirm] = useState(false), [pending, start] = useTransition();
  const [picking, setPicking] = useState<{ title: string; set: (m: Media) => void } | null>(null), dialog = useRef<HTMLDialogElement>(null);
  const [hadDraft, setHadDraft] = useState(savedAt !== null);
  // Al descartar el borrador, el editor vuelve a lo publicado.
  if (hadDraft !== (savedAt !== null)) { setHadDraft(savedAt !== null); if (savedAt === null) { setC(initial); setSaved(initial); setR({}); } }
  const dirty = c !== saved, problems = useMemo(() => checkContent(c, frames), [c, frames]), changes = useMemo(() => contentDiff(published, c), [published, c]);
  const set: Set = (f) => { setR({}); setC((x) => f(x)); };
  const hero = (v: Partial<SiteContent["hero"]>) => set((x) => ({ ...x, hero: { ...x.hero, ...v } }));
  const image = (slug: string, color: string | null) => { const f = frames.find((x) => x.slug === slug); return (color ? f?.colors.find((x) => x.name === color)?.image : null) ?? f?.image ?? null; };
  const name = (slug: string) => frames.find((x) => x.slug === slug)?.name ?? "Sin marco";
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  useEffect(() => { if (confirm) dialog.current?.showModal(); else dialog.current?.close(); }, [confirm]);
  const run = (publish: boolean) => start(async () => {
    const body = c;
    try {
      let out = await saveContentDraft(JSON.stringify(body));
      if (!out.error) { setSaved(body); if (publish) out = await publishContent(); }
      setR(out);
    } catch { setR({ error: "No hubo respuesta. Revisa tu conexión y prueba otra vez." }); }
    setConfirm(false);
  });
  const at = <T,>(list: T[], i: number, v: Partial<T>) => list.map((x, k) => (k === i ? { ...x, ...v } : x));
  const photo = (title: string, m: Media | null, onChange: (m: Media) => void) => (
    <div className="pn-photo">
      {/* eslint-disable-next-line @next/next/no-img-element -- foto elegida */}
      {m ? <img src={m.src} alt="" style={{ objectPosition: `${m.focal[0]}% ${m.focal[1]}%` }} /> : <span>Sin foto</span>}
      <div><button type="button" className="pn-btn pn-btn-quiet" onClick={() => setPicking({ title, set: onChange })}>{m ? "Cambiar foto" : "Elegir foto"}</button>
        {m && <><Text label="Qué se ve en la foto" value={m.alt} max={LIMITS.alt} onChange={(alt) => onChange({ ...m, alt })} />
          <div className="pn-fields">{(["Encuadre horizontal", "Encuadre vertical"] as const).map((t, k) => <label key={t} className="pn-field"><span>{t}</span><input type="range" min={0} max={100} value={m.focal[k]} onChange={(e) => onChange({ ...m, focal: k ? [m.focal[0], +e.target.value] : [+e.target.value, m.focal[1]] })} /></label>)}</div>
          <label className="pn-check"><input type="checkbox" checked={m.staged} onChange={(e) => onChange({ ...m, staged: e.target.checked })} />Es una imagen ambientada (se avisa en la tienda)</label></>}</div>
    </div>);

  return (
    <div className="pn-edit">
      <datalist id="pn-paginas">{["/marcos", "/colecciones", "/probador", "/sin-aumento", "/cotizar-receta", "/cristales", "/como-funciona", "/ayuda", "/contacto", ...c.collections.map((x) => `/colecciones/${x.slug}`)].map((p) => <option key={p} value={p} />)}</datalist>
      <div className="pn-edit-form">
        <Group title="Portada" note={`${c.hero.slides.filter((s) => s.visible).length} marcos a la vista`} open>
          <Text label="Título" value={c.hero.title} max={LIMITS.title} onChange={(title) => hero({ title })} />
          <Text label="Texto" value={c.hero.text} max={LIMITS.text} onChange={(text) => hero({ text })} area hint="Escribe {precio} donde quieras el precio base: se actualiza solo." />
          <div className="pn-fields"><Text label="Botón principal" value={c.hero.cta.label} max={LIMITS.button} onChange={(label) => hero({ cta: { ...c.hero.cta, label } })} /><Href label="Lleva a" value={c.hero.cta.href} onChange={(href) => hero({ cta: { ...c.hero.cta, href } })} /></div>
          <label className="pn-check"><input type="checkbox" checked={!!c.hero.secondary} onChange={(e) => hero({ secondary: e.target.checked ? { label: "Probármelos", href: "/probador" } : null })} />Mostrar un segundo botón</label>
          {c.hero.secondary && <div className="pn-fields"><Text label="Segundo botón" value={c.hero.secondary.label} max={LIMITS.button} onChange={(label) => hero({ secondary: { ...c.hero.secondary!, label } })} /><Href label="Lleva a" value={c.hero.secondary.href} onChange={(href) => hero({ secondary: { ...c.hero.secondary!, href } })} /></div>}
          <h3>Marcos de la portada</h3>
          <ol className="pn-rows">{c.hero.slides.map((s, i) => <Row key={s.id} title={name(s.productSlug)} thumb={image(s.productSlug, s.color)} i={i} n={c.hero.slides.length} visible={s.visible} onMove={(by) => hero({ slides: moveItem(c.hero.slides, i, by) })} onVisible={(visible) => hero({ slides: at(c.hero.slides, i, { visible }) })} onRemove={c.hero.slides.length > 1 ? () => hero({ slides: c.hero.slides.filter((_, k) => k !== i) }) : undefined}>
            <FramePick frames={frames} slug={s.productSlug} color={s.color} onChange={(productSlug, color) => hero({ slides: at(c.hero.slides, i, { productSlug, color, word: productSlug === s.productSlug ? s.word : name(productSlug) }) })} />
            <Text label="Palabra grande" value={s.word} max={LIMITS.word} onChange={(word) => hero({ slides: at(c.hero.slides, i, { word }) })} />
            <fieldset className="pn-tones"><legend>Fondo</legend>{(Object.keys(TONES) as Tone[]).map((t) => <label key={t} title={TONE_NAME[t]}><input type="radio" name={`tono-${s.id}`} checked={s.tone === t} onChange={() => hero({ slides: at(c.hero.slides, i, { tone: t }) })} /><i style={{ background: TONES[t] }} /><span className="sr-only">{TONE_NAME[t]}</span></label>)}</fieldset>
          </Row>)}</ol>
          {c.hero.slides.length < LIMITS.slides && <button type="button" className="pn-btn pn-btn-quiet" onClick={() => { const f = frames.find((x) => !c.hero.slides.some((s) => s.productSlug === x.slug)) ?? frames[0]; if (f) hero({ slides: [...c.hero.slides, { id: `${f.slug}-${Date.now().toString(36)}`, productSlug: f.slug, color: null, word: f.name.slice(0, LIMITS.word), tone: "salvia", visible: true }] }); }}>Agregar marco</button>}
          <label className="pn-check"><input type="checkbox" checked={c.hero.autoplayMs !== null} onChange={(e) => hero({ autoplayMs: e.target.checked ? 6500 : null })} />Cambiar solo cada cierto tiempo (siempre con botón de pausa)</label>
          {c.hero.autoplayMs !== null && <label className="pn-field"><span>Cada {(c.hero.autoplayMs / 1000).toLocaleString("es-CL")} segundos</span><input type="range" min={SLOW[0]} max={SLOW[1]} step={500} value={c.hero.autoplayMs} onChange={(e) => hero({ autoplayMs: +e.target.value })} /></label>}
        </Group>

        <Group title="Aviso superior" note={c.announcement ? "Encendido" : "Apagado"}>
          <label className="pn-check"><input type="checkbox" checked={!!c.announcement} onChange={(e) => set((x) => ({ ...x, announcement: e.target.checked ? { text: "", href: null } : null }))} />Mostrar una franja sobre el menú</label>
          {c.announcement && <><Text label="Texto" value={c.announcement.text} max={LIMITS.notice} onChange={(text) => set((x) => ({ ...x, announcement: { ...x.announcement!, text } }))} hint="Si nombras una promoción, el precio debe estar vigente en Precios y costos." /><Href label="Lleva a (opcional)" value={c.announcement.href ?? ""} onChange={(v) => set((x) => ({ ...x, announcement: { ...x.announcement!, href: v || null } }))} /></>}
        </Group>

        <Group title="Orden de la página" note={`${c.sections.filter((s) => s.visible).length} de ${c.sections.length} secciones a la vista`}>
          <ol className="pn-rows">{c.sections.map((s, i) => <Row key={s.id} title={SECTIONS[s.id]} i={i} n={c.sections.length} visible={s.visible} onMove={(by) => set((x) => ({ ...x, sections: moveItem(x.sections, i, by) }))} onVisible={(visible) => set((x) => ({ ...x, sections: at(x.sections, i, { visible }) }))} />)}</ol>
        </Group>

        <Group title="Vitrina de marcos" note={`${c.showcase.tiles.length} marcos`}>
          <Text label="Título" value={c.showcase.title} max={LIMITS.title} onChange={(title) => set((x) => ({ ...x, showcase: { ...x.showcase, title } }))} />
          <ol className="pn-rows">{c.showcase.tiles.map((t, i) => { const tile = (v: Partial<typeof t>) => set((x) => ({ ...x, showcase: { ...x.showcase, tiles: at(x.showcase.tiles, i, v) } })); return <Row key={i} title={name(t.productSlug)} thumb={t.media?.src ?? image(t.productSlug, t.color)} i={i} n={c.showcase.tiles.length} onMove={(by) => set((x) => ({ ...x, showcase: { ...x.showcase, tiles: moveItem(x.showcase.tiles, i, by) } }))} onRemove={() => set((x) => ({ ...x, showcase: { ...x.showcase, tiles: x.showcase.tiles.filter((_, k) => k !== i) } }))}>
            <FramePick frames={frames} slug={t.productSlug} color={t.color} onChange={(productSlug, color) => tile({ productSlug, color })} />
            <div className="pn-radio" role="group" aria-label="Tamaño">{([["marco", "Solo el marco"], ["escena", "Foto grande"]] as const).map(([k, l]) => <label key={k}><input type="radio" name={`tam-${i}`} checked={t.size === k} onChange={() => tile({ size: k, media: k === "marco" ? null : t.media })} />{l}</label>)}</div>
            {t.size === "escena" && photo(`Foto de ${name(t.productSlug)}`, t.media, (media) => tile({ media }))}
          </Row>; })}</ol>
          {c.showcase.tiles.length < LIMITS.tiles && frames[0] && <button type="button" className="pn-btn pn-btn-quiet" onClick={() => set((x) => ({ ...x, showcase: { ...x.showcase, tiles: [...x.showcase.tiles, { productSlug: frames[0].slug, color: null, size: "marco", media: null }] } }))}>Agregar marco</button>}
        </Group>

        <Group title="Un marco en sus colores" note={name(c.closeup.productSlug)}>
          <Text label="Título" value={c.closeup.title} max={LIMITS.title} onChange={(title) => set((x) => ({ ...x, closeup: { ...x.closeup, title } }))} /><Text label="Texto" value={c.closeup.text} max={LIMITS.text} area onChange={(text) => set((x) => ({ ...x, closeup: { ...x.closeup, text } }))} />
          <label className="pn-field"><span>Marco</span><select value={c.closeup.productSlug} onChange={(e) => set((x) => ({ ...x, closeup: { ...x.closeup, productSlug: e.target.value } }))}>{frames.filter((f) => f.colors.length > 1 || f.slug === c.closeup.productSlug).map((f) => <option key={f.slug} value={f.slug}>{f.name} ({f.colors.length} colores)</option>)}</select></label>
        </Group>

        <Group title="Colecciones" note={`${c.collections.filter((x) => x.visible).length} a la vista`}>
          <ol className="pn-rows">{c.collections.map((k, i) => { const col = (v: Partial<typeof k>) => set((x) => ({ ...x, collections: at(x.collections, i, v) })), rest = frames.filter((f) => !k.productSlugs.includes(f.slug)); return <Row key={i} title={k.title || "Colección nueva"} thumb={k.cover.src || null} i={i} n={c.collections.length} visible={k.visible} onMove={(by) => set((x) => ({ ...x, collections: moveItem(x.collections, i, by) }))} onVisible={(visible) => col({ visible })} onRemove={() => set((x) => ({ ...x, collections: x.collections.filter((_, j) => j !== i) }))}>
            <Text label="Nombre" value={k.title} max={LIMITS.collection} onChange={(title) => { const auto = !k.slug || k.slug === slugify(k.title), slug = auto ? slugify(title) : k.slug; col({ title, slug, href: k.href === `/colecciones/${k.slug}` ? `/colecciones/${slug}` : k.href }); }} />
            <Text label="Texto" value={k.text} max={LIMITS.text} area onChange={(text) => col({ text })} /><Href label="Lleva a" value={k.href} onChange={(href) => col({ href })} />
            {photo(`Foto de ${k.title || "la colección"}`, k.cover.src ? k.cover : null, (cover) => col({ cover }))}
            <div><h3>Marcos, en orden</h3><ul className="pn-chips">{k.productSlugs.map((s, j) => <li key={s}><button type="button" onClick={() => col({ productSlugs: moveItem(k.productSlugs, j, -1) })} disabled={!j} aria-label={`Adelantar ${name(s)}`}>←</button>{name(s)}<button type="button" onClick={() => col({ productSlugs: k.productSlugs.filter((x) => x !== s) })} aria-label={`Quitar ${name(s)}`}>×</button></li>)}</ul>
              {rest.length > 0 && <label className="pn-field"><span>Agregar un marco</span><select value="" onChange={(e) => col({ productSlugs: [...k.productSlugs, e.target.value] })}><option value="" disabled>Elegir</option>{rest.map((f) => <option key={f.slug} value={f.slug}>{f.name}</option>)}</select></label>}</div>
          </Row>; })}</ol>
          {c.collections.length < LIMITS.collections && <button type="button" className="pn-btn pn-btn-quiet" onClick={() => set((x) => ({ ...x, collections: [...x.collections, { slug: "", title: "", text: "", href: "/colecciones/", cover: { src: "", alt: "", focal: [50, 50], staged: false }, productSlugs: [], visible: false }] }))}>Crear colección</button>}
        </Group>
      </div>

      <aside className="pn-edit-side"><ContentPreview c={c} frames={frames} /></aside>

      <div className="pn-savebar" role="region" aria-label="Guardar y publicar">
        <p aria-live="polite" className={r.error ? "pn-bad" : r.ok ? "pn-good" : "pn-soft"}>{r.error ?? r.ok ?? (dirty ? "Hay cambios sin guardar" : savedAt ? `Borrador del ${savedAt}` : live ?? "Sin cambios")}</p>
        {problems.length > 0 && <details className="pn-problems"><summary>{problems.length === 1 ? "1 cosa por corregir" : `${problems.length} cosas por corregir`}</summary><ul>{problems.map((p) => <li key={p}>{p}</li>)}</ul></details>}
        <div><button type="button" className="pn-btn pn-btn-quiet" disabled={pending || !dirty} onClick={() => run(false)}>{pending ? "Guardando…" : "Guardar borrador"}</button><button type="button" className="pn-btn" disabled={pending || problems.length > 0 || !changes.length} onClick={() => setConfirm(true)}>Publicar</button></div>
      </div>

      <dialog ref={dialog} className="pn-dialog" onClose={() => setConfirm(false)} aria-labelledby="pn-publicar">
        <h2 id="pn-publicar">{demo ? "Publicar en esta prueba" : "Publicar en la tienda"}</h2><p>Esto es lo que cambia:</p><ul className="pn-list">{changes.map((x) => <li key={x}>{x}</li>)}</ul><p className="pn-soft pn-small">{demo ? "Solo cambia tu versión de prueba. La tienda real sigue igual." : "Se ve de inmediato. Puedes volver a una versión anterior cuando quieras."}</p>
        <div className="pn-form-end"><button type="button" className="pn-btn" disabled={pending} onClick={() => run(true)}>{pending ? "Publicando…" : "Publicar"}</button><button type="button" className="pn-btn pn-btn-quiet" onClick={() => setConfirm(false)}>Volver</button></div>
      </dialog>
      {picking && <PhotoPicker title={picking.title} photos={photos} demo={demo} onClose={() => setPicking(null)} onPick={(m) => { picking.set(m); setPicking(null); }} />}
    </div>
  );
}
