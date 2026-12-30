import { GLB_MAX_BYTES, inspectGlb } from "./glb";
import type { ModelOptions } from "./model-options";

// Cliente de Meshy, solo en el servidor. La clave vive en la variable de entorno MESHY_API_KEY: nunca llega al navegador,
// a la base ni a los registros. Documentación: https://docs.meshy.ai/en/api/multi-image-to-3d
const API = "https://api.meshy.ai/openapi/v1";
type Fetch = typeof fetch;

export const meshyConnected = (env: Record<string, string | undefined> = process.env) => Boolean(env.MESHY_API_KEY?.trim());
const headers = () => ({ Authorization: `Bearer ${process.env.MESHY_API_KEY?.trim()}`, "Content-Type": "application/json" });

export function taskBody(photoUrls: string[], o: ModelOptions) {
  if (photoUrls.length < 3 || photoUrls.length > 4) throw new Error("photos_count");
  return {
    image_urls: photoUrls, // la primera es el frente
    ai_model: "meshy-7.1",
    geometry_resolution: o.ultra ? "2k" : "standard",
    should_remesh: true, topology: "triangle", target_polycount: 100_000, // nítido y todavía liviano para un celular
    should_texture: true, enable_pbr: true, texture_resolution: o.texture,
    image_enhancement: false, // respeta las fotos tal cual, sin "mejorar" el marco
    remove_lighting: true,
    target_formats: ["glb"],
  };
}

export type CreateResult =
  | { kind: "created"; taskId: string }
  | { kind: "refused"; message: string } // seguro que no se creó: no cobra
  | { kind: "unknown" }; // puede haberse creado: no se reintenta solo
const REFUSED: Record<number, string> = {
  400: "Meshy no aceptó las fotos o las opciones.", 401: "La clave de Meshy no es válida.", 402: "No quedan créditos en Meshy, o el plan no permite usar la clave.",
  403: "La clave de Meshy no tiene permiso.", 404: "Meshy no encontró el servicio.", 422: "Meshy no aceptó las fotos o las opciones.", 429: "Meshy está recibiendo demasiados pedidos. Prueba en unos minutos.",
};

export async function createTask(photoUrls: string[], o: ModelOptions, f: Fetch = fetch): Promise<CreateResult> {
  const body = JSON.stringify(taskBody(photoUrls, o));
  try {
    const res = await f(`${API}/multi-image-to-3d`, { method: "POST", headers: headers(), body, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(30_000) });
    if (REFUSED[res.status]) return { kind: "refused", message: REFUSED[res.status] };
    if (!res.ok) return { kind: "unknown" };
    const j = (await res.json()) as { result?: unknown };
    return typeof j.result === "string" && /^[A-Za-z0-9_-]{8,80}$/.test(j.result) ? { kind: "created", taskId: j.result } : { kind: "unknown" };
  } catch { return { kind: "unknown" }; }
}

export type TaskState =
  | { kind: "working"; progress: number }
  | { kind: "done"; glbUrl: string; credits: number | null }
  | { kind: "failed"; message: string }
  | { kind: "retry" };
export async function getTask(id: string, f: Fetch = fetch): Promise<TaskState> {
  if (!/^[A-Za-z0-9_-]{8,80}$/.test(id)) return { kind: "failed", message: "Trabajo sin identificar." };
  try {
    const res = await f(`${API}/multi-image-to-3d/${id}`, { headers: headers(), cache: "no-store", redirect: "error", signal: AbortSignal.timeout(12_000) });
    if (res.status === 404) return { kind: "failed", message: "Meshy ya no tiene este trabajo. Guarda los modelos solo 3 días." };
    if (!res.ok) return { kind: "retry" };
    const t = (await res.json()) as { status?: unknown; progress?: unknown; model_urls?: { glb?: unknown }; consumed_credits?: unknown };
    if (t.status === "PENDING" || t.status === "IN_PROGRESS") return { kind: "working", progress: typeof t.progress === "number" ? Math.min(99, Math.max(0, Math.round(t.progress))) : 0 };
    if (t.status === "FAILED" || t.status === "CANCELED") return { kind: "failed", message: "Meshy no pudo generar el modelo. No cobra los trabajos fallidos." };
    if (t.status === "SUCCEEDED" && typeof t.model_urls?.glb === "string") return { kind: "done", glbUrl: t.model_urls.glb, credits: Number.isSafeInteger(t.consumed_credits) ? (t.consumed_credits as number) : null };
    return { kind: "retry" };
  } catch { return { kind: "retry" }; }
}

export function trustedAsset(url: string): boolean {
  try { const u = new URL(url); return u.protocol === "https:" && (u.hostname === "meshy.ai" || u.hostname.endsWith(".meshy.ai")) && !u.username && !u.port; } catch { return false; }
}
/** Descarga el modelo solo desde Meshy, con tope de tamaño, y lo valida antes de guardarlo. */
export async function downloadGlb(url: string, f: Fetch = fetch): Promise<Uint8Array> {
  if (!trustedAsset(url)) throw new Error("La dirección del modelo no es de Meshy.");
  const res = await f(url, { cache: "no-store", redirect: "error", signal: AbortSignal.timeout(60_000) });
  if (!res.ok || !res.body) throw new Error("No se pudo descargar el modelo.");
  if (Number(res.headers.get("content-length") ?? 0) > GLB_MAX_BYTES) throw new Error("El modelo supera 30 MB.");
  const parts: Uint8Array[] = [];
  let size = 0;
  const reader = res.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > GLB_MAX_BYTES) { await reader.cancel(); throw new Error("El modelo supera 30 MB."); }
    parts.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.byteLength; }
  inspectGlb(out);
  return out;
}

export async function getBalance(f: Fetch = fetch): Promise<number | null> {
  try {
    const res = await f(`${API}/balance`, { headers: headers(), cache: "no-store", redirect: "error", signal: AbortSignal.timeout(6_000) });
    if (!res.ok) return null;
    const j = (await res.json()) as { balance?: unknown };
    return typeof j.balance === "number" ? j.balance : null;
  } catch { return null; }
}
