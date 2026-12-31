"use client";
import { shapeText } from "@/lib/frame-copy";
import Link from "next/link";
import { useEffect, useState, type CSSProperties } from "react";
import { FramePhoto } from "@/components/estudio/frame-photo";
import type { CatalogProduct } from "@/lib/catalog-types";
import { clearComparison, COMPARE_LIMIT, toggleComparison, useComparison } from "@/lib/compare-store";
import { productPrice } from "@/lib/product-price";
import { TONES, toneFor } from "@/lib/studio";

const mm = (v: number | null) => (v == null ? "Sin medir" : `${v} mm`);
const ROWS: [string, (p: CatalogProduct) => string][] = [
  ["Precio", (p) => productPrice(p).text], ["Incluye", (p) => (p.use === "solar" ? "Marco y cristales de color" : "Marco y cristales con antirreflejo")],
  ["Forma", (p) => shapeText(p.frameShape) ?? "Sin dato"], ["Material", (p) => p.material ?? "Sin dato"],
  ["Colores", (p) => (p.variants?.length ? p.variants.map((v) => v.name).join(", ") : p.color ?? "Sin dato")],
  ["Ancho del cristal", (p) => mm(p.lensWidthMm)], ["Puente", (p) => mm(p.bridgeMm)], ["Varilla", (p) => mm(p.templeMm)],
];

export function CompareWorkspace() {
  const ids = useComparison(), key = ids.join(","), [retry, setRetry] = useState(0), requestKey = `${key}:${retry}`;
  const [res, setRes] = useState<{ key: string; products: CatalogProduct[]; error: boolean }>({ key: "", products: [], error: false });
  useEffect(() => {
    if (!key) return;
    const c = new AbortController();
    fetch(`/api/comparar?ids=${encodeURIComponent(key)}`, { cache: "no-store", signal: c.signal })
      .then(async (r) => { if (!r.ok) throw new Error("comparison_unavailable"); return r.json() as Promise<CatalogProduct[]>; })
      .then((products) => { if (!c.signal.aborted) setRes({ key: requestKey, products, error: false }); })
      .catch(() => { if (!c.signal.aborted) setRes({ key: requestKey, products: [], error: true }); });
    return () => c.abort();
  }, [key, requestKey]);
  if (ids.length && res.key !== requestKey) return <p role="status">Cargando los marcos…</p>;
  if (ids.length && res.error) return <div role="alert" className="ct-none"><h2>No pudimos cargar la comparación</h2><p>Tu lista sigue guardada.</p><button type="button" className="btn-solid" onClick={() => setRetry((v) => v + 1)}>Reintentar</button></div>;
  const list = ids.flatMap((id) => res.products.find((p) => p.id === id) ?? []);
  if (!list.length) return <div className="ct-none"><h2>Todavía no eliges ninguno</h2><p>Entra a un marco y toca “Comparar con otros”. Caben hasta {COMPARE_LIMIT}.</p><Link href="/marcos" className="btn-solid">Ver los marcos</Link></div>;
  return (
    <>
      {list.length < ids.length && <p role="status" className="fine">Uno de los marcos que guardaste ya no está a la venta. <button type="button" className="lnk" onClick={clearComparison}>Empezar de nuevo</button></p>}
      <div className="cm-scroll" role="region" aria-label="Comparación de marcos" tabIndex={0}>
        <table className="cm">
          <caption className="sr-only">Precio, material y medidas de los marcos elegidos</caption>
          <thead><tr><td />{list.map((p) => { const v = p.variants?.find((x) => x.front), img = v?.front ?? p.images[0]; return (
            <th key={p.id} scope="col"><Link href={`/marcos/${p.slug}`}><span className="tl-stage" style={{ "--tone": TONES[toneFor(v?.name ?? p.color)] } as CSSProperties}><FramePhoto src={img.url} alt={img.alt} sizes="340px" /></span>{p.name.split(" · ")[0]}</Link><button type="button" className="lnk" onClick={() => toggleComparison(p.id)} aria-label={`Quitar ${p.name}`}>Quitar</button></th>); })}</tr></thead>
          <tbody>{ROWS.map(([label, get]) => <tr key={label}><th scope="row">{label}</th>{list.map((p) => <td key={p.id}>{get(p)}</td>)}</tr>)}</tbody>
        </table>
      </div>
      {list.length < COMPARE_LIMIT && <p><Link href="/marcos" className="btn-line">Agregar otro marco</Link></p>}
    </>
  );
}
