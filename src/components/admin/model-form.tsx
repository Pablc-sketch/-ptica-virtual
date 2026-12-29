"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { createModelJob } from "@/app/admin/panel-actions";
import { ANALYSIS_SIDE, checkPhoto, type PhotoReport } from "@/lib/admin/photo-check";
import { GLB_HEAVY_BYTES, GLB_MAX_BYTES, inspectGlb, megabytes, type GlbInfo } from "@/lib/admin/glb";
import { creditsToClp, DEFAULT_OPTIONS, estimateCredits, PHOTO_SLOTS, type ModelOptions } from "@/lib/admin/model-options";
import { clp } from "@/lib/format";

type Shot = { blob: Blob; url: string; report: PhotoReport };
type Key = (typeof PHOTO_SLOTS)[number]["key"];

/** Reduce a 2.048 px y vuelve a codificar: sube más rápido y borra ubicación y datos del celular. */
async function prepare(file: File): Promise<Shot> {
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
  const draw = (side: number) => {
    const k = Math.min(1, side / Math.max(bmp.width, bmp.height)), c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k));
    const x = c.getContext("2d", { willReadFrequently: side === ANALYSIS_SIDE })!;
    x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = "high"; x.drawImage(bmp, 0, 0, c.width, c.height);
    return { c, x };
  };
  const small = draw(ANALYSIS_SIDE), px = small.x.getImageData(0, 0, small.c.width, small.c.height), big = draw(2048);
  const report = checkPhoto({ width: bmp.width, height: bmp.height }, { width: px.width, height: px.height, data: px.data });
  bmp.close();
  const blob = await new Promise<Blob>((ok, no) => big.c.toBlob((b) => (b ? ok(b) : no(new Error("encode"))), "image/jpeg", 0.93));
  return { blob, url: URL.createObjectURL(blob), report };
}

export function ModelForm({ frames, demo, connected, creditClp, initial }: { frames: { id: string; name: string }[]; demo: boolean; connected: boolean; creditClp: number | null; initial?: string }) {
  const [origin, setOrigin] = useState<"fotos" | "archivo">("fotos"), [product, setProduct] = useState(initial ?? ""), [shots, setShots] = useState<Partial<Record<Key, Shot>>>({}), [reading, setReading] = useState<Key | null>(null);
  const [glb, setGlb] = useState<{ file: File; info: GlbInfo } | null>(null), [options, setOptions] = useState<ModelOptions>(DEFAULT_OPTIONS), [license, setLicense] = useState("cc-by-meshy"), [error, setError] = useState("");
  const [busy, start] = useTransition(), urls = useRef<string[]>([]);
  useEffect(() => { const list = urls.current; return () => list.forEach((u) => URL.revokeObjectURL(u)); }, []);
  const credits = estimateCredits(options), pesos = creditsToClp(credits, creditClp), missing = PHOTO_SLOTS.filter((s) => s.required && !shots[s.key]), warned = PHOTO_SLOTS.filter((s) => shots[s.key] && !shots[s.key]!.report.ok).length;

  async function pick(key: Key, file: File | undefined) {
    if (!file) return;
    setError("");
    if (file.size > 30 * 1024 * 1024) return setError("Esa foto supera 30 MB.");
    setReading(key);
    try { const s = await prepare(file); urls.current.push(s.url); setShots((p) => ({ ...p, [key]: s })); }
    catch { setError("No se pudo leer esa foto. Si es HEIC de iPhone, guárdala como JPG."); }
    finally { setReading(null); }
  }
  async function pickGlb(file: File | undefined) {
    setGlb(null); setError("");
    if (!file) return;
    if (file.size > GLB_MAX_BYTES) return setError("El modelo supera 30 MB.");
    try { setGlb({ file, info: inspectGlb(new Uint8Array(await file.arrayBuffer())) }); } catch (e) { setError(e instanceof Error ? e.message : "El modelo está dañado."); }
  }
  function submit() {
    if (!product) return setError("Elige el marco.");
    if (origin === "fotos" && missing.length) return setError(`Falta la foto: ${missing.map((m) => m.label.toLowerCase()).join(", ")}.`);
    if (origin === "archivo" && !glb) return setError("Elige el archivo GLB.");
    setError("");
    start(async () => {
      const id = crypto.randomUUID(), f = new FormData();
      const files: [string, Blob, string][] = origin === "archivo" ? [[`${product}/${id}/modelo.glb`, glb!.file, "model/gltf-binary"]] : PHOTO_SLOTS.flatMap((s) => (shots[s.key] ? [[`${product}/${id}/${s.key}.jpg`, shots[s.key]!.blob, "image/jpeg"] as [string, Blob, string]] : []));
      if (!demo) {
        const { createClient } = await import("@/lib/supabase/client"), box = createClient().storage.from("modelos-trabajo");
        const sent = await Promise.all(files.map(([path, body, contentType]) => box.upload(path, body, { contentType, upsert: false })));
        if (sent.some((r) => r.error)) { await box.remove(files.map(([p]) => p)); return setError("No se pudieron subir los archivos. Prueba otra vez."); }
      }
      f.set("product", product); f.set("origin", origin); f.set("license", license); f.set("texture", options.texture);
      if (options.ultra) f.set("ultra", "on");
      if (glb) f.set("size", String(glb.file.size));
      for (const [path] of files) f.append("path", path);
      const r = await createModelJob(id, f);
      if (r?.error) setError(r.error);
    });
  }
  return (
    <form className="pn-form pn-model" onSubmit={(e) => { e.preventDefault(); submit(); }}>
      <div className="pn-fields">
        <label className="pn-field"><span>Marco</span><select value={product} onChange={(e) => setProduct(e.target.value)}><option value="" disabled>Elegir</option>{frames.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</select></label>
        <div className="pn-field"><span id="origen">Desde</span><div className="pn-seg" role="group" aria-labelledby="origen"><button type="button" aria-pressed={origin === "fotos"} onClick={() => setOrigin("fotos")}>Fotos</button><button type="button" aria-pressed={origin === "archivo"} onClick={() => setOrigin("archivo")}>Archivo 3D (GLB)</button></div></div>
      </div>
      {origin === "fotos" ? <>
        <p className="pn-soft">Todas del mismo marco y color, sobre una hoja blanca, con luz de ventana y sin flash. Limpia los cristales: los reflejos confunden al generador.</p>
        <div className="pn-shots">{PHOTO_SLOTS.map((s) => { const shot = shots[s.key]; return (
          <div key={s.key} className="pn-shot"><label className="pn-drop"><input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => { void pick(s.key, e.target.files?.[0]); e.target.value = ""; }} aria-label={`Foto: ${s.label}`} />
            {/* eslint-disable-next-line @next/next/no-img-element -- vista previa local antes de subir */}
            {shot ? <img src={shot.url} alt={`Tu foto: ${s.label.toLowerCase()}`} /> : <span><strong>{s.label}{s.required ? "" : " (opcional)"}</strong>{reading === s.key ? "Revisando…" : s.hint}</span>}</label>
            {shot && <strong>{s.label}</strong>}{shot && (shot.report.ok ? <span className="pn-good">Se ve bien</span> : <ul>{shot.report.problems.map((p) => <li key={p}>{p}</li>)}</ul>)}</div>); })}</div>
        <fieldset className="pn-radio"><legend className="pn-legend">Nitidez de la textura</legend>{(["2k", "4k", "8k"] as const).map((t) => <label key={t}><input type="radio" name="texture" checked={options.texture === t} onChange={() => setOptions({ ...options, texture: t })} />{t === "2k" ? "Normal" : t === "4k" ? "Alta" : "Máxima, archivo pesado"}</label>)}</fieldset>
        <label className="pn-check"><input type="checkbox" checked={options.ultra} onChange={(e) => setOptions({ ...options, ultra: e.target.checked })} />Más detalle en la forma, útil para varillas delgadas</label>
        <p><strong>Costo si lo generas: {credits} créditos{pesos !== null ? `, unos ${clp(pesos)}` : ""}.</strong> <span className="pn-soft">Este paso solo guarda las fotos. El gasto se confirma en el siguiente.</span></p>
        {!connected && <p className="pn-callout">Meshy no está conectado: puedes guardar las fotos, pero no generar. Con la cuenta gratis de Meshy haces el modelo en su página y lo subes aquí como archivo 3D.</p>}
        {warned > 0 && <p className="pn-callout">{warned === 1 ? "Una foto tiene" : `${warned} fotos tienen`} problemas. Puedes seguir, pero el modelo saldrá peor y los créditos se gastan igual.</p>}
      </> : <>
        <label className="pn-field"><span>Archivo GLB, hasta 30 MB</span><input type="file" accept=".glb" onChange={(e) => void pickGlb(e.target.files?.[0])} /></label>
        {glb && <p className="pn-good">Archivo correcto: {megabytes(glb.info.bytes)}, {glb.info.triangles.toLocaleString("es-CL")} triángulos.{glb.info.bytes > GLB_HEAVY_BYTES ? " Es pesado para un celular." : ""}</p>}
        <fieldset className="pn-radio"><legend className="pn-legend">Con qué se hizo</legend><label><input type="radio" name="license" checked={license === "cc-by-meshy"} onChange={() => setLicense("cc-by-meshy")} />Meshy, cuenta gratis</label><label><input type="radio" name="license" checked={license === "propia"} onChange={() => setLicense("propia")} />Plan pagado o hecho por ti</label></fieldset>
        {license === "cc-by-meshy" && <p className="pn-soft">La cuenta gratis obliga a nombrar a Meshy junto al modelo en la tienda.</p>}
      </>}
      <div className="pn-form-end"><button className="pn-btn" disabled={busy || reading !== null}>{busy ? "Subiendo…" : origin === "fotos" ? "Guardar fotos y ver costo" : "Subir y revisar"}</button><span role="alert" className="pn-bad">{error}</span></div>
    </form>
  );
}
