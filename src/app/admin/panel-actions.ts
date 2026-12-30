"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getAdmin } from "@/lib/admin";
import { demoMode } from "@/lib/admin/demo-mode";
import { GLB_MAX_BYTES } from "@/lib/admin/glb";
import { parseOptions, REVIEW_CHECKS } from "@/lib/admin/model-options";
import { CARRIERS, isOrderStatus } from "@/lib/admin/order-status";
import { parseVariantKey } from "@/lib/admin/stock";
import type { ModelLicense, Result } from "@/lib/admin/types";
import { createClient } from "@/lib/supabase/server";

// Cada acción pasa por getAdmin(), que exige administración antes de leer o escribir.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const text = (f: FormData, k: string, max: number) => { const v = f.get(k); return typeof v === "string" && v.trim() ? v.trim().slice(0, max + 1) : null; };
/** Entero de pesos o unidades. undefined: inválido. null: vacío. */
const whole = (f: FormData, k: string, max: number): number | null | undefined => {
  const v = text(f, k, 20);
  if (v === null) return null;
  const n = Number(v.replace(/[.$\s]/g, ""));
  return Number.isSafeInteger(n) && n >= 0 && n <= max ? n : undefined;
};
const saved = (r: Result): Result => { if (!r.error) revalidatePath("/admin", "layout"); return r; };

export async function moveOrder(id: string, expected: string, to: string, f: FormData): Promise<Result> {
  const admin = await getAdmin();
  if (!UUID.test(id) || !isOrderStatus(expected) || !isOrderStatus(to)) return { error: "Pedido no válido." };
  const note = text(f, "note", 300), carrier = text(f, "carrier", 60), tracking = text(f, "tracking", 40);
  if (note && note.length > 300) return { error: "La nota puede tener hasta 300 caracteres." };
  if (carrier && !(CARRIERS as readonly string[]).includes(carrier)) return { error: "Elige con quién se despacha." };
  if (tracking && !/^[A-Za-z0-9-]{4,40}$/.test(tracking)) return { error: "El número de seguimiento lleva solo letras, números y guiones." };
  return saved(await admin.moveOrder({ id, expected, to, note, carrier, tracking }));
}

export async function saveOrderPrivate(id: string, f: FormData): Promise<Result> {
  const admin = await getAdmin();
  if (!UUID.test(id)) return { error: "Pedido no válido." };
  const note = text(f, "note", 1000);
  const [frame, lens, packaging, shipping, fee] = ["frame", "lens", "packaging", "shipping", "fee"].map((k) => whole(f, k, 10_000_000));
  if (frame === undefined || lens === undefined || packaging === undefined || shipping === undefined || fee === undefined) return { error: "Los costos van en pesos, sin decimales." };
  if (note && note.length > 1000) return { error: "La nota puede tener hasta 1.000 caracteres." };
  return saved(await admin.saveOrderPrivate(id, { note, costs: { frame, lens, packaging, shipping, fee } }));
}

export async function moveStock(key: string, f: FormData): Promise<Result> {
  const admin = await getAdmin();
  const target = parseVariantKey(key), kind = text(f, "kind", 10), quantity = whole(f, "quantity", 10_000), reason = text(f, "reason", 200), requestId = text(f, "request_id", 36);
  if (!target || !requestId || !UUID.test(requestId)) return { error: "Actualiza la página y prueba otra vez." };
  if (kind !== "entrada" && kind !== "salida" && kind !== "ajuste") return { error: "Elige entrada, salida o conteo." };
  if (quantity === null || quantity === undefined || (kind !== "ajuste" && quantity < 1)) return { error: "Escribe cuántas unidades." };
  if (kind === "salida" && !reason) return { error: "Anota el motivo de la salida." };
  if (reason && reason.length > 200) return { error: "El motivo puede tener hasta 200 caracteres." };
  return saved(await admin.moveStock({ ...target, kind, quantity, reason, requestId }));
}

export async function setMinStock(itemId: string, f: FormData): Promise<Result> {
  const admin = await getAdmin();
  const min = whole(f, "min", 1000);
  if (!UUID.test(itemId) || min === null || min === undefined) return { error: "Escribe un número de unidades." };
  return saved(await admin.setMinStock(itemId, min));
}

export async function saveSettings(f: FormData): Promise<Result> {
  const admin = await getAdmin();
  const n = Object.fromEntries(["lensBasico", "lensAntirreflejo", "lensFiltroAzul", "packaging", "shipping", "creditClp"].map((k) => [k, whole(f, k, 1_000_000)]));
  if (Object.values(n).some((v) => v === undefined)) return { error: "Los costos van en pesos, sin decimales." };
  const raw = text(f, "fee", 8), fee = raw === null ? null : Number(raw.replace("%", "").replace(",", "."));
  if (fee !== null && !(fee >= 0 && fee <= 30)) return { error: "La comisión va en porcentaje, por ejemplo 3,8." };
  const cap = whole(f, "creditCap", 100_000);
  if (cap === null || cap === undefined) return { error: "Escribe el tope mensual de créditos." };
  const v = n as Record<string, number | null>;
  return saved(await admin.saveSettings({ lensBasico: v.lensBasico, lensAntirreflejo: v.lensAntirreflejo, lensFiltroAzul: v.lensFiltroAzul, packaging: v.packaging, shipping: v.shipping, creditClp: v.creditClp, creditCap: cap, feeBp: fee === null ? null : Math.round(fee * 100) }));
}

export async function savePrice(productId: string, f: FormData): Promise<Result> {
  const admin = await getAdmin();
  const price = whole(f, "price", 10_000_000), cost = whole(f, "cost", 10_000_000);
  if (!UUID.test(productId) || price === undefined || cost === undefined || price === 0) return { error: "Los montos van en pesos, sin decimales." };
  const r = saved(await admin.savePrice(productId, { pairPriceClp: price, frameCostClp: cost }));
  if (!r.error) revalidatePath("/marcos");
  return r;
}

export async function createModelJob(jobId: string, f: FormData): Promise<Result> {
  const admin = await getAdmin();
  const productId = text(f, "product", 36), origin = text(f, "origin", 10), license: ModelLicense = text(f, "license", 20) === "cc-by-meshy" ? "cc-by-meshy" : "propia";
  if (!UUID.test(jobId) || !productId || !UUID.test(productId)) return { error: "Elige el marco." };
  if (!(await admin.products()).some((p) => p.id === productId)) return { error: "Ese marco no existe." };
  const paths = f.getAll("path").filter((x): x is string => typeof x === "string");
  const safe = (p: string, ext: string) => p.startsWith(`${productId}/${jobId}/`) && new RegExp(`^[0-9a-f/-]+/[a-z]+\\.${ext}$`, "i").test(p);
  let r: Result & { id?: string };
  if (origin === "archivo") {
    const size = whole(f, "size", GLB_MAX_BYTES);
    if (paths.length !== 1 || !safe(paths[0], "glb") || !size) return { error: "Sube un archivo GLB de hasta 30 MB." };
    r = await admin.createJob({ id: jobId, productId, origin, license, options: parseOptions(null), photos: [], draftPath: paths[0], sizeBytes: size });
  } else {
    if (paths.length < 3 || paths.length > 4 || !paths.every((p) => safe(p, "jpg")) || new Set(paths).size !== paths.length) return { error: "Faltan fotos: frente y los dos lados." };
    r = await admin.createJob({ id: jobId, productId, origin: "fotos", license: "propia", options: parseOptions({ texture: text(f, "texture", 2), ultra: f.get("ultra") === "on" }), photos: paths, draftPath: null, sizeBytes: null });
  }
  if (r.error) return r;
  revalidatePath("/admin/modelos");
  redirect(`/admin/modelos/${jobId}`);
}

export async function submitModelJob(id: string, credits: number, f: FormData): Promise<Result> {
  const admin = await getAdmin();
  if (!UUID.test(id)) return { error: "Trabajo no válido." };
  if (f.get("confirm") !== "on") return { error: "Marca que aceptas el gasto de créditos." };
  return saved(await admin.submitJob(id, credits));
}

export async function reviewModelJob(id: string, approve: boolean, f: FormData): Promise<Result> {
  const admin = await getAdmin();
  if (!UUID.test(id)) return { error: "Trabajo no válido." };
  if (approve && REVIEW_CHECKS.some((c) => f.get(c.key) !== "on")) return { error: "Revisa los cuatro puntos antes de aprobar." };
  const r = saved(await admin.reviewJob(id, approve));
  if (!r.error && approve) revalidatePath("/marcos", "layout");
  return r;
}

export async function signOut() {
  if (demoMode()) redirect("/admin");
  const { error } = await (await createClient()).auth.signOut();
  if (error) throw new Error("No se pudo cerrar la sesión");
  redirect("/admin/login");
}
