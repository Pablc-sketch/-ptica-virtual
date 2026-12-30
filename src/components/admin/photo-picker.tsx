"use client";
import { useEffect, useRef, useState } from "react";
import type { Media } from "@/lib/admin/content";
import { shrinkImage } from "@/lib/admin/shrink";
import { createClient } from "@/lib/supabase/client";

export type LibraryPhoto = { src: string; alt: string; staged: boolean; frame: string };
/** Elige una foto ya cargada o sube una nueva. Lo que se sube se achica a 2.000 px, pasa a WebP y pierde los datos de ubicación. */
export function PhotoPicker({ title, photos, demo, onPick, onClose }: { title: string; photos: LibraryPhoto[]; demo: boolean; onPick: (m: Media) => void; onClose: () => void }) {
  const d = useRef<HTMLDialogElement>(null), [busy, setBusy] = useState(false), [err, setErr] = useState(""), [q, setQ] = useState("");
  useEffect(() => { d.current?.showModal(); }, []);
  const list = photos.filter((p) => !q || p.frame.toLocaleLowerCase("es").includes(q.toLocaleLowerCase("es")));
  async function upload(file: File) {
    setErr(""); setBusy(true);
    try {
      const { blob } = await shrinkImage(file, 2000, 900);
      const path = `${new Date().toISOString().slice(0, 7)}/${crypto.randomUUID()}.webp`, bucket = createClient().storage.from("contenido-tienda");
      const { error } = await bucket.upload(path, blob, { contentType: "image/webp", cacheControl: "31536000" });
      if (error) throw new Error("No se pudo subir la foto. Prueba otra vez.");
      onPick({ src: bucket.getPublicUrl(path).data.publicUrl, alt: "", focal: [50, 50], staged: false });
    } catch (e) { setErr(e instanceof Error ? e.message : "No se pudo leer la foto."); } finally { setBusy(false); }
  }
  return (
    <dialog ref={d} className="pn-dialog pn-dialog-big" onClose={onClose} aria-labelledby="pn-foto">
      <div className="pn-panel-head"><h2 id="pn-foto">{title}</h2><button type="button" className="pn-btn pn-btn-quiet" onClick={onClose}>Cerrar</button></div>
      <div className="pn-fields"><label className="pn-field"><span>Buscar por marco</span><input value={q} onChange={(e) => setQ(e.target.value)} /></label>
        {demo ? <p className="pn-soft pn-small">En la versión de prueba eliges entre las fotos de la tienda. En el panel real aquí también puedes subir una nueva.</p>
          : <label className="pn-field"><span>Subir una foto nueva</span><input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(f); }} /><small>Mínimo 900 px de ancho.</small></label>}</div>
      <p aria-live="polite" className={err ? "pn-bad" : "pn-soft"}>{err || (busy ? "Subiendo…" : "")}</p>
      {list.length ? <ul className="pn-library">{list.map((p) => <li key={p.src}><button type="button" disabled={busy} onClick={() => onPick({ src: p.src, alt: p.alt, focal: [50, 50], staged: p.staged })}>
        {/* eslint-disable-next-line @next/next/no-img-element -- miniaturas de la biblioteca */}
        <img src={p.src} alt={p.alt} loading="lazy" /><span>{p.frame}</span></button></li>)}</ul> : <p className="pn-soft">No hay fotos de ese marco.</p>}
    </dialog>
  );
}
