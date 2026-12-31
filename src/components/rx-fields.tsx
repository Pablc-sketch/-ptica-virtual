"use client";
import Link from "next/link";
import { useId, useState } from "react";
import { PowerField } from "@/components/power-field";
import { parsePowers, RX_FILE_MAX, RX_REASON_TEXT, rxReason, type RxReason } from "@/lib/checkout/rx";
import type { LensTreatment, RxLimits, RxValue } from "@/lib/checkout/types";
import { emptyPower, readAxis, readMillimetres, readPower, type SignedPower } from "@/lib/prescription-input";

export type RxPair = { key: string; title: string; detail: string; treatment: LensTreatment; use: "lejos" | "cerca" };
export type SavedRx = { id: string; label: string };
type Eye = { sph: SignedPower; cyl: SignedPower; axis: string };
/** `same` null: aún no elige si este par lleva la receta del primero. */
type Draft = { same: boolean | null; mode: "escrita" | "foto" | "cuenta"; od: Eye; oi: Eye; add: SignedPower; pd: string; prism: boolean; file: File | null; note: string; busy: boolean; saved: string };
const eye = (): Eye => ({ sph: emptyPower(), cyl: emptyPower(), axis: "" });
const blank = (same: boolean | null): Draft => ({ same, mode: "escrita", od: eye(), oi: eye(), add: emptyPower(), pd: "", prism: false, file: null, note: "", busy: false, saved: "" });

/** La foto se achica en el equipo de quien la sube: pesa menos y pierde la ubicación y los datos del celular. */
async function prepare(file: File): Promise<File> {
  if (file.type === "application/pdf") { if (file.size > RX_FILE_MAX) throw new Error("El PDF pesa más de 3 MB. Sube una foto."); return file; }
  if (file.size > 30 * 1024 * 1024) throw new Error("Esa foto es demasiado pesada.");
  let bmp: ImageBitmap;
  try { bmp = await createImageBitmap(file, { imageOrientation: "from-image" }); } catch { throw new Error("No pudimos leer ese archivo. Usa una foto JPG o PNG, o un PDF."); }
  const k = Math.min(1, 2200 / Math.max(bmp.width, bmp.height)), c = document.createElement("canvas");
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height); bmp.close();
  const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/jpeg", 0.85));
  if (!blob || blob.size > RX_FILE_MAX) throw new Error("No pudimos preparar la foto. Prueba con otra.");
  return new File([blob], "receta.jpg", { type: "image/jpeg" });
}
function valueOf(d: Draft): RxValue | null {
  if (d.mode === "foto") return d.file ? { source: "foto" } : null;
  if (d.mode === "cuenta") return d.saved ? { source: "cuenta", prescription_id: d.saved } : null;
  const bad = (p: SignedPower) => p.magnitude !== "" && readPower(p) === null;
  if ([d.od.cyl, d.oi.cyl, d.add].some(bad) || (d.pd.trim() !== "" && readMillimetres(d.pd) === null)) return null;
  const add = readPower(d.add);
  return parsePowers({ od_sph: readPower(d.od.sph), od_cyl: readPower(d.od.cyl), od_axis: d.od.axis === "" ? null : readAxis(d.od.axis) ?? -1, od_add: add, oi_sph: readPower(d.oi.sph), oi_cyl: readPower(d.oi.cyl), oi_axis: d.oi.axis === "" ? null : readAxis(d.oi.axis) ?? -1, oi_add: add, pd: readMillimetres(d.pd), prism: d.prism });
}

/** Lo escrito vive solo en esta pantalla hasta enviarlo: no se guarda en el navegador ni en el carrito. */
export function useRx(pairs: RxPair[], limits: RxLimits, saved: SavedRx[]) {
  const [drafts, setDrafts] = useState<Record<string, Draft>>({}), uid = useId();
  const get = (key: string): Draft => drafts[key] ?? { ...blank(key === pairs[0]?.key ? false : null), saved: saved[0]?.id ?? "" };
  const set = (key: string, change: Partial<Draft>) => setDrafts((all) => ({ ...all, [key]: { ...(all[key] ?? get(key)), ...change } }));
  const source = (key: string) => (get(key).same && pairs[0] && key !== pairs[0].key ? pairs[0].key : key);
  // El primer par siempre escribe la suya. En los demás nada viene elegido: heredar una receta sin querer es fabricar mal un lente.
  const asked = (key: string) => key !== pairs[0]?.key && get(key).same === null, ready = (key: string) => (asked(key) ? null : valueOf(get(source(key))));
  const status = pairs.map((p) => { const value = ready(p.key); return { key: p.key, value, reason: value ? rxReason(p.treatment, p.use, value, limits) : null }; });
  return {
    uid, pairs, saved, get, set, source, asked, status, busy: Object.values(drafts).some((d) => d.busy),
    // Con foto o con la receta de la cuenta ya se sabe que hay que revisarla, aunque falte elegir el archivo.
    review: pairs.some((p, n) => status[n].reason !== null || (!asked(p.key) && get(source(p.key)).mode !== "escrita")),
    append(form: FormData) {
      form.set("receta", JSON.stringify(pairs.map((p) => { const from = source(p.key); return { key: p.key, from, value: from === p.key ? ready(from) : undefined }; })));
      for (const p of pairs) { const d = get(p.key); if (source(p.key) === p.key && d.mode === "foto" && d.file) form.set(`receta-archivo:${p.key}`, d.file); }
    },
    /** Cambia si cambia la receta, sin contener la graduación. */
    stamp: () => JSON.stringify(pairs.map((p) => { const d = get(source(p.key)); return [p.key, ready(p.key), d.file?.size, d.file?.lastModified]; })),
  };
}
export type Rx = ReturnType<typeof useRx>;
export type RxProblem = { key: string; why: "falta" | "archivo" | "permiso" };

function EyeFields({ id, name, short, value, onChange }: { id: string; name: string; short: string; value: Eye; onChange: (v: Eye) => void }) {
  const cyl = readPower(value.cyl), noAxis = !cyl;
  return (
    <fieldset className="rx-eye"><legend>{name}<span>{short}</span></legend>
      <div className="rx-eye-fields">
        <PowerField id={`${id}-sphere`} label="Esfera, ESF" value={value.sph} onChange={(sph) => onChange({ ...value, sph })} />
        <PowerField id={`${id}-cylinder`} label="Cilindro, CIL" value={value.cyl} onChange={(c) => onChange({ ...value, cyl: c, axis: readPower(c) ? value.axis : "" })} />
        <label className="rx-label">Eje<input className="field mt-1.5" inputMode="numeric" maxLength={3} placeholder={noAxis ? "No lleva" : "0 a 180"} disabled={noAxis} value={value.axis} aria-invalid={!noAxis && value.axis !== "" && readAxis(value.axis) === null} onChange={(e) => onChange({ ...value, axis: e.target.value.replace(/\D/g, "") })} /></label>
      </div>
    </fieldset>
  );
}

const WHY = { falta: "Falta tu receta. Completa los dos ojos, y el eje si hay cilindro, o sube una foto.", archivo: "Ese archivo no sirve. Sube una foto JPG o PNG, o un PDF, de hasta 3 MB.", permiso: "Marca la casilla para poder usar tu receta." };
const NEAR = "Para cerca necesitamos también la adición (ADD).";

function Pair({ rx, p, n, problem }: { rx: Rx; p: RxPair; n: number; problem: RxProblem | null }) {
  const d = rx.get(p.key), set = (c: Partial<Draft>) => rx.set(p.key, c), shared = rx.source(p.key) !== p.key, s = rx.status[n], id = `${rx.uid}receta-${n}`, asked = rx.asked(p.key);
  const near = rx.pairs.some((x) => x.use === "cerca" && rx.source(x.key) === p.key), bad = problem?.key === p.key && problem.why !== "permiso";
  async function pick(f: File | undefined) {
    if (!f) return;
    set({ busy: true, note: "", file: null });
    try { set({ file: await prepare(f), busy: false }); } catch (e) { set({ busy: false, note: e instanceof Error ? e.message : "No pudimos leer ese archivo." }); }
  }
  return (
    <div id={id} tabIndex={-1} className="border-t border-line pt-5 outline-none first:border-t-0 first:pt-0">
      {rx.pairs.length > 1 && <p className="mb-2"><strong>{p.title}</strong><span className="block text-sm text-muted">{p.detail}</span></p>}
      {n > 0 && <div className="rx-segment rx-method mb-3" role="group" aria-label={`Receta de ${p.title}`}>
        <button type="button" aria-pressed={d.same === true} onClick={() => set({ same: true })}>La misma receta<small>Misma persona, misma graduación</small></button>
        <button type="button" aria-pressed={d.same === false} onClick={() => set({ same: false })}>Otra receta<small>Para otra persona u otro uso</small></button>
      </div>}
      {shared && <p role="status" className="rx-help">Usamos la de {rx.pairs[0].title}.</p>}
      {!shared && !asked && <>
        <div className="rx-segment rx-method" role="group" aria-label="Cómo mandas tu receta" style={rx.saved.length ? { gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))" } : undefined}>
          <button type="button" aria-pressed={d.mode === "escrita"} onClick={() => set({ mode: "escrita" })}>Escribirla<small>Sabes el precio al tiro</small></button>
          <button type="button" aria-pressed={d.mode === "foto"} onClick={() => set({ mode: "foto" })}>Subir una foto<small>La revisamos primero</small></button>
          {rx.saved.length > 0 && <button type="button" aria-pressed={d.mode === "cuenta"} onClick={() => set({ mode: "cuenta" })}>La de mi cuenta<small>La revisamos primero</small></button>}
        </div>
        {d.mode === "escrita" && <>
          <p className="rx-instruction">Copia los números con su signo, <strong>+ o −</strong>. Si dice plano, neutro o N, elige 0.00. <Link href="/guia" target="_blank" className="underline">Cómo leer tu receta</Link></p>
          <div className="rx-eyes">
            <EyeFields id={`${id}-od`} name="Ojo derecho" short="OD" value={d.od} onChange={(od) => set({ od })} />
            <EyeFields id={`${id}-oi`} name="Ojo izquierdo" short="OI" value={d.oi} onChange={(oi) => set({ oi })} />
          </div>
          {near && <div className="rx-common-add"><PowerField id={`${id}-add`} label="Adición, ADD" value={d.add} onChange={(add) => set({ add })} help={`${NEAR} Si es distinta en cada ojo, sube una foto.`} addition /></div>}
          <label className="mt-4 block max-w-xs">Distancia pupilar, DP (opcional)<input className="field mt-1" inputMode="decimal" maxLength={5} placeholder="Ej.: 62" value={d.pd} onChange={(e) => set({ pd: e.target.value })} aria-describedby={`${id}-dp`} /></label>
          <p id={`${id}-dp`} className="rx-help">¿No sale en tu receta? Te ayudamos a medirla antes de fabricar.</p>
          <label className="mt-3 flex items-center gap-2"><input type="checkbox" className="h-5 w-5" checked={d.prism} onChange={(e) => set({ prism: e.target.checked })} />Mi receta indica prisma</label>
        </>}
        {d.mode === "foto" && <div>
          <label className="block">Foto o PDF de tu receta<input type="file" accept="image/*,application/pdf" className="rx-file" onChange={(e) => void pick(e.target.files?.[0])} /></label>
          <p className="rx-help">Completa, derecha y con luz, que se lean todos los números.</p>
          <p role="status" className="mt-2 text-sm font-medium">{d.busy ? "Preparando la foto…" : d.file ? "Archivo listo para enviar." : d.note}</p>
        </div>}
        {d.mode === "cuenta" && <label className="block max-w-sm">Receta guardada<select className="field mt-1" value={d.saved} onChange={(e) => set({ saved: e.target.value })}>{rx.saved.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select></label>}
      </>}
      {bad && <p role="alert" className="mt-3 text-sm font-medium text-olive">{asked ? "Elige si este par lleva la misma receta u otra." : WHY[problem.why]}</p>}
      <p role="status" className="mt-3 text-sm">{s.value && (s.reason === null ? <strong>Tu graduación entra en el precio.</strong> : <><strong>La revisamos antes de cobrarte.</strong> {RX_REASON_TEXT[s.reason as RxReason]}</>)}</p>
    </div>
  );
}

export function RxFields({ rx, problem, heading = "Tu receta" }: { rx: Rx; problem: RxProblem | null; heading?: string }) {
  if (!rx.pairs.length) return null;
  return (
    <fieldset><legend className="mb-3 text-2xl">{heading}</legend>
      <div className="grid gap-6">{rx.pairs.map((p, n) => <Pair key={p.key} rx={rx} p={p} n={n} problem={problem} />)}</div>
      <label className="mt-5 flex items-start gap-2 text-sm"><input type="checkbox" name="receta-acepto" required className="mt-1 h-5 w-5 flex-none" aria-invalid={problem?.why === "permiso" || undefined} /><span>Autorizo que usen mi receta para revisar y fabricar estos lentes. Es un dato de salud: solo la ve quien administra la óptica y la borramos si no terminas la compra.</span></label>
      {problem?.why === "permiso" && <p role="alert" className="mt-1 text-sm font-medium text-olive">{WHY.permiso}</p>}
    </fieldset>
  );
}
export const focusRx = (rx: Rx, p: RxProblem) => { const n = Math.max(0, rx.pairs.findIndex((x) => x.key === p.key)), el = document.getElementById(`${rx.uid}receta-${n}`); el?.scrollIntoView({ block: "center" }); el?.focus({ preventScroll: true }); };
