"use client";
import { useState } from "react";
import { saveSeo } from "@/app/admin/panel-actions";
import type { ProductSeo } from "@/lib/admin/types";
import { ActionForm } from "./action-form";

/** Título y descripción con su largo a la vista y cómo se vería el resultado en Google. Vacío = la tienda arma uno solo. */
export function SeoForm({ id, name, path, auto, seo }: { id: string; name: string; path: string; auto: { title: string; description: string }; seo: ProductSeo | undefined }) {
  const [title, setTitle] = useState(seo?.title ?? ""), [desc, setDesc] = useState(seo?.description ?? "");
  const count = (n: number, max: number) => <em className={n > max ? "pn-bad" : ""}>{n}/{max}</em>;
  return (
    <div className="pn-stock-body pn-seo">
      <ActionForm action={saveSeo.bind(null, id)} label={`Guardar ${name}`}>
        <div className="pn-fields"><label className="pn-field"><span>Lugar en el catálogo</span><input name="order" type="number" inputMode="numeric" min={1} max={10000} defaultValue={seo?.sortOrder ?? ""} /><small>El 1 va primero. Sin número, va al final.</small></label>
          <label className="pn-field"><span>Etiquetas</span><input name="tags" defaultValue={seo?.tags.join(", ") ?? ""} maxLength={300} autoCapitalize="none" /><small>Separadas por coma: metal, redondo, liviano</small></label></div>
        <label className="pn-field"><span className="pn-count">Título en Google{count(title.trim().length, 60)}</span><input name="title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={auto.title} /></label>
        <label className="pn-field"><span className="pn-count">Descripción en Google{count(desc.trim().length, 160)}</span><textarea name="description" rows={3} value={desc} onChange={(e) => setDesc(e.target.value)} placeholder={auto.description} /></label>
      </ActionForm>
      <div><p className="pn-legend">Así se vería</p><div className="pn-google"><small>opticaglobal.cl › {path}</small><strong>{title.trim() || auto.title}</strong><p>{desc.trim() || auto.description}</p></div><p className="pn-soft pn-small">Google a veces elige otro texto. {!title.trim() && !desc.trim() ? "Este es el automático." : ""}</p></div>
    </div>
  );
}
