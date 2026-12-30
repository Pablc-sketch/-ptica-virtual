"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { createModelJob } from "@/app/admin/panel-actions";
import { ANALYSIS_SIDE, checkPhoto, type PhotoReport } from "@/lib/admin/photo-check";
import { GLB_HEAVY_BYTES, GLB_MAX_BYTES, inspectGlb, megabytes, type GlbInfo } from "@/lib/admin/glb";
import { creditsToClp, DEFAULT_OPTIONS, estimateCredits, PHOTO_SLOTS, type ModelOptions } from "@/lib/admin/model-options";
import { clp } from "@/lib/format";
import { checkMm, MM_LABEL, type FrameMm } from "@/lib/model3d/frame-model";
import { ANCHORS_GUESSED, guessAnchors, lighten, MM_UNCHECKED, parseSheet, readGlb, toRealSize, WIDTH_TOLERANCE, widthGap, writeGlb, type FrameSheet } from "@/lib/model3d/glb-tools";
import { textureEncoder } from "@/lib/admin/texture-encode";

export type FormFrame = { id: string; name: string; colors: { id: string; name: string }[]; mm: { lensWidth: number | null; bridge: number | null; temple: number | null } };
type Origin = "blender" | "archivo" | "fotos";
type Loaded = { data: Uint8Array<ArrayBuffer>; info: GlbInfo; name: string; before: number };
const MM_KEYS = Object.keys(MM_LABEL) as (keyof FrameMm)[];
const MM_HELP: Record<keyof FrameMm, string> = { frameWidth: "De extremo a extremo, por delante", lensWidth: "Primer número de la varilla: 53-16-144", lensHeight: "En la parte más alta del cristal", bridge: "Segundo número de la varilla", temple: "Tercer número de la varilla" };
const number = (v: string) => (v.trim() ? Number(v.replace(",", ".")) : NaN);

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

export function ModelForm({ frames, demo, connected, creditClp, initial }: { frames: FormFrame[]; demo: boolean; connected: boolean; creditClp: number | null; initial?: string }) {
  const [origin, setOrigin] = useState<Origin>("blender"), [product, setProduct] = useState(initial ?? ""), [shots, setShots] = useState<Partial<Record<Key, Shot>>>({}), [reading, setReading] = useState<Key | null>(null);
  const [glb, setGlb] = useState<Loaded | null>(null), [mm, setMm] = useState<Partial<Record<keyof FrameMm, string>>>({}), [color, setColor] = useState(""), [measured, setMeasured] = useState(false), [sheet, setSheet] = useState<FrameSheet | null>(null), [working, setWorking] = useState(""), [options, setOptions] = useState<ModelOptions>(DEFAULT_OPTIONS), [license, setLicense] = useState("cc-by-meshy"), [error, setError] = useState("");
  const [busy, start] = useTransition(), urls = useRef<string[]>([]);
  useEffect(() => { const list = urls.current; return () => list.forEach((u) => URL.revokeObjectURL(u)); }, []);
  const frame = frames.find((x) => x.id === product), known: Partial<Record<keyof FrameMm, number | null>> = frame?.mm ?? {};
  const shown = (k: keyof FrameMm) => mm[k] ?? (sheet ? String(sheet.mm[k]).replace(".", ",") : known[k] ? String(known[k]).replace(".", ",") : "");
  const size = Object.fromEntries(MM_KEYS.map((k) => [k, number(shown(k))])) as FrameMm, sizeProblems = checkMm(size), gap = glb && !sizeProblems.length ? widthGap(readGlb(glb.data).json, size) : null;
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
    try { const data = new Uint8Array(await file.arrayBuffer()), info = inspectGlb(data); setGlb({ data, info, name: file.name, before: data.length }); } catch (e) { setError(e instanceof Error ? e.message : "El modelo está dañado."); }
  }
  async function pickSheet(file: File | undefined) {
    setSheet(null); setError("");
    if (!file) return;
    try { if (file.size > 40_000) throw new Error("Esa no es la ficha del modelo."); setSheet(parseSheet(JSON.parse(await file.text()))); setMm({}); } catch (e) { setError(e instanceof SyntaxError ? "La ficha no se pudo leer. Es el archivo .json que deja Blender." : e instanceof Error ? e.message : "La ficha no se pudo leer."); }
  }
  /** Cambia el archivo en el equipo de quien lo sube; el original no se toca. */
  async function rework(label: string, f: (d: Uint8Array) => Promise<Uint8Array<ArrayBuffer>>) {
    if (!glb) return;
    setWorking(label); setError("");
    try { const data = await f(glb.data); setGlb({ ...glb, data, info: inspectGlb(data) }); } catch (e) { setError(e instanceof Error ? e.message : "No se pudo preparar el modelo."); } finally { setWorking(""); }
  }
  function submit() {
    if (!product) return setError("Elige el marco.");
    if (origin === "fotos" && missing.length) return setError(`Falta la foto: ${missing.map((m) => m.label.toLowerCase()).join(", ")}.`);
    let card: FrameSheet | null = null;
    if (origin !== "fotos") {
      if (!glb) return setError("Elige el archivo GLB.");
      if (frame && frame.colors.length > 1 && !color) return setError("Elige de qué color es este modelo.");
      if (sizeProblems.length) return setError(sizeProblems[0]);
      if (gap !== null && Math.abs(gap) > WIDTH_TOLERANCE) return setError("El tamaño del archivo no calza con el ancho total. Ajústalo antes de subirlo.");
      const kept = sheet && MM_KEYS.every((k) => sheet.mm[k] === size[k]) ? sheet : null;
      try { card = parseSheet({ variantId: color || (frame?.colors.length === 1 ? frame.colors[0].id : null), origin, credit: license === "cc-by-meshy" && origin === "archivo" ? "Meshy" : null, mm: size, anchors: kept?.anchors ?? guessAnchors(size), assumed: [...(measured ? [] : [MM_UNCHECKED]), ...(kept ? (measured ? [] : kept.assumed) : [ANCHORS_GUESSED])] }); } catch (e) { return setError(e instanceof Error ? e.message : "Revisa las medidas."); }
    }
    setError("");
    start(async () => {
      const id = crypto.randomUUID(), f = new FormData();
      const files: [string, Blob, string][] = origin !== "fotos" ? [[`${product}/${id}/modelo.glb`, new Blob([glb!.data], { type: "model/gltf-binary" }), "model/gltf-binary"]] : PHOTO_SLOTS.flatMap((s) => (shots[s.key] ? [[`${product}/${id}/${s.key}.jpg`, shots[s.key]!.blob, "image/jpeg"] as [string, Blob, string]] : []));
      if (!demo) {
        const { createClient } = await import("@/lib/supabase/client"), box = createClient().storage.from("modelos-trabajo");
        const sent = await Promise.all(files.map(([path, body, contentType]) => box.upload(path, body, { contentType, upsert: false })));
        if (sent.some((r) => r.error)) { await box.remove(files.map(([p]) => p)); return setError("No se pudieron subir los archivos. Prueba otra vez."); }
      }
      f.set("product", product); f.set("origin", origin); f.set("license", origin === "archivo" ? license : "propia"); f.set("texture", options.texture);
      if (options.ultra) f.set("ultra", "on");
      if (card) { f.set("size", String(glb!.data.length)); f.set("sheet", JSON.stringify(card)); }
      for (const [path] of files) f.append("path", path);
      const r = await createModelJob(id, f);
      if (r?.error) setError(r.error);
    });
  }
  return (
    <form className="pn-form pn-model" onSubmit={(e) => { e.preventDefault(); submit(); }}>
      <div className="pn-fields">
        <label className="pn-field"><span>Marco</span><select value={product} onChange={(e) => { setProduct(e.target.value); setColor(""); setMm({}); }}><option value="" disabled>Elegir</option>{frames.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</select></label>
        <div className="pn-field pn-wide-field"><span id="origen">Desde</span><div className="pn-seg" role="group" aria-labelledby="origen">{([["blender", "Blender"], ["archivo", "Otro archivo 3D"], ["fotos", "Fotos con Meshy"]] as const).map(([k, t]) => <button key={k} type="button" aria-pressed={origin === k} onClick={() => { setOrigin(k); setError(""); }}>{t}</button>)}</div></div>
        {origin !== "fotos" && frame && frame.colors.length > 1 && <label className="pn-field"><span>Color de este modelo</span><select value={color} onChange={(e) => setColor(e.target.value)}><option value="" disabled>Elegir</option>{frame.colors.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select><small>Cada color lleva su propio modelo.</small></label>}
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
        {origin === "blender" && <p className="pn-soft">El modelo se hace en un computador con Blender, con la foto de frente y las medidas. Ese programa deja dos archivos: el modelo (.glb) y su ficha (.json). Sube los dos.</p>}
        <div className="pn-fields"><label className="pn-field"><span>Archivo GLB, hasta 30 MB</span><input type="file" accept=".glb" onChange={(e) => void pickGlb(e.target.files?.[0])} /></label>
          {origin === "blender" && <label className="pn-field"><span>Ficha del modelo (.json)</span><input type="file" accept=".json,application/json" onChange={(e) => void pickSheet(e.target.files?.[0])} /><small>Trae medidas y puntos de apoyo ya calculados.</small></label>}</div>
        {glb && <div className="pn-check-file"><p className="pn-good">Archivo correcto: {megabytes(glb.info.bytes)}, {glb.info.triangles.toLocaleString("es-CL")} triángulos.{glb.data.length < glb.before ? ` Pesaba ${megabytes(glb.before)}.` : ""}</p>
          {glb.info.textures > 0 && glb.info.bytes > GLB_HEAVY_BYTES / 4 && <p><button type="button" className="pn-btn pn-btn-quiet" disabled={!!working} onClick={() => void rework("Aligerando…", async (d) => { const r = await lighten(d, textureEncoder(2048)); if (!r.changed) throw new Error("Este archivo ya no se puede aligerar más aquí."); return r.data; })}>Aligerar texturas</button><span className="pn-soft pn-small">{glb.info.bytes > GLB_HEAVY_BYTES ? "Es pesado para un celular con datos." : "Abre más rápido y casi no cambia a la vista."}</span></p>}
          {gap !== null && (Math.abs(gap) <= WIDTH_TOLERANCE ? <p className="pn-good">El tamaño calza con el ancho total.</p> : <p><button type="button" className="pn-btn pn-btn-quiet" disabled={!!working} onClick={() => void rework("Ajustando…", async (d) => { const { json, bin } = readGlb(d); return writeGlb(toRealSize(json, size), bin); })}>Ajustar al tamaño real</button><span className="pn-warn pn-small">El archivo mide {((1 + gap) * size.frameWidth).toLocaleString("es-CL", { maximumFractionDigits: 0 })} mm de ancho y el marco {size.frameWidth.toLocaleString("es-CL")} mm.</span></p>)}
          {working && <p role="status" className="pn-soft">{working}</p>}</div>}
        <fieldset className="pn-mmset"><legend className="pn-legend">Medidas del marco, en milímetros</legend><div className="pn-fields">{MM_KEYS.map((k) => <label key={k} className="pn-field"><span>{MM_LABEL[k]}</span><input inputMode="decimal" value={shown(k)} onChange={(e) => setMm({ ...mm, [k]: e.target.value })} /><small>{MM_HELP[k]}</small></label>)}</div></fieldset>
        <label className="pn-check"><input type="checkbox" checked={measured} onChange={(e) => setMeasured(e.target.checked)} />Medí este marco con la mano y todas las medidas son reales</label>
        {!measured && <p className="pn-soft pn-small">Sin medirlo, el modelo queda como referencial: se ve en la ficha, pero no entra al probador.</p>}
        {origin === "archivo" && <fieldset className="pn-radio"><legend className="pn-legend">Con qué se hizo</legend><label><input type="radio" name="license" checked={license === "cc-by-meshy"} onChange={() => setLicense("cc-by-meshy")} />Meshy, cuenta gratis</label><label><input type="radio" name="license" checked={license === "propia"} onChange={() => setLicense("propia")} />Plan pagado o hecho por ti</label></fieldset>}
        {origin === "archivo" && license === "cc-by-meshy" && <p className="pn-soft">La cuenta gratis obliga a nombrar a Meshy junto al modelo en la tienda.</p>}
      </>}
      <div className="pn-form-end"><button className="pn-btn" disabled={busy || reading !== null || !!working}>{busy ? "Subiendo…" : origin === "fotos" ? "Guardar fotos y ver costo" : "Subir y revisar"}</button><span role="alert" className="pn-bad">{error}</span></div>
    </form>
  );
}
