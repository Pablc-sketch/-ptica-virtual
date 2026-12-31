"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getAdmin, getStaff } from "@/lib/admin";
import { checkContent, MAX_BODY, parseContent } from "@/lib/admin/content";
import { isRole } from "@/lib/admin/roles";
import { parseSheet, type FrameSheet } from "@/lib/model3d/glb-tools";
import { demoMode } from "@/lib/admin/demo-mode";
import { GLB_MAX_BYTES } from "@/lib/admin/glb";
import { parseOptions, REVIEW_CHECKS } from "@/lib/admin/model-options";
import { CARRIERS, isOrderStatus } from "@/lib/admin/order-status";
import { parseVariantKey } from "@/lib/admin/stock";
import type { ModelLicense, Result } from "@/lib/admin/types";
import { createClient } from "@/lib/supabase/server";

// Cada acción pasa por getAdmin() o, si ventas también puede, por getStaff(). La base vuelve a exigir el permiso.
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
  const admin = await getStaff();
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
  const admin = await getStaff();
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
  const product = (await admin.products()).find((p) => p.id === productId);
  if (!product) return { error: "Ese marco no existe." };
  const paths = f.getAll("path").filter((x): x is string => typeof x === "string");
  const safe = (p: string, ext: string) => p.startsWith(`${productId}/${jobId}/`) && new RegExp(`^[0-9a-f/-]+/[a-z]+\\.${ext}$`, "i").test(p);
  let r: Result & { id?: string };
  if (origin === "archivo" || origin === "blender") {
    let frame: FrameSheet;
    try { frame = { ...parseSheet(JSON.parse(text(f, "sheet", 8000) ?? "null")), origin }; } catch (e) { return { error: e instanceof Error && !(e instanceof SyntaxError) ? e.message : "Revisa las medidas del marco." }; }
    if (frame.variantId ? !product.variants.some((v) => v.id === frame.variantId) : product.variants.length > 1) return { error: "Elige de qué color es este modelo." };
    const size = whole(f, "size", GLB_MAX_BYTES);
    if (paths.length !== 1 || !safe(paths[0], "glb") || !size) return { error: "Sube un archivo GLB de hasta 30 MB." };
    r = await admin.createJob({ id: jobId, productId, origin, license, frame, options: parseOptions(null), photos: [], draftPath: paths[0], sizeBytes: size });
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
  const r = saved(await admin.reviewJob(id, approve, approve && f.get("checked") === "on"));
  if (!r.error && approve) revalidatePath("/marcos", "layout");
  return r;
}

export async function refundPayment(orderId: string, paymentId: string, f: FormData): Promise<Result> {
  const admin = await getAdmin();
  const amount = whole(f, "amount", 100_000_000), reason = text(f, "reason", 300), id = text(f, "request_id", 36);
  if (!UUID.test(orderId) || !id || !UUID.test(id) || !/^[A-Za-z0-9-]{1,40}$/.test(paymentId)) return { error: "Actualiza la página y prueba otra vez." };
  if (!amount) return { error: "Escribe cuánto vas a devolver, en pesos." };
  if (!reason || reason.length < 3 || reason.length > 300) return { error: "Escribe el motivo, entre 3 y 300 letras." };
  if (f.get("confirm") !== "on") return { error: "Marca que confirmas la devolución." };
  return saved(await admin.refund({ id, orderId, paymentId, amountClp: amount, reason }));
}

// ---------- Cuadre y avisos ----------
const row = (id: unknown): id is number => Number.isSafeInteger(id) && (id as number) > 0;
export async function resolveAlert(id: number): Promise<Result> { const admin = await getAdmin(); return row(id) ? saved(await admin.resolveAlert(id)) : { error: "Ese aviso no existe." }; }
export async function retryLentia(id: number): Promise<Result> { const admin = await getAdmin(); return row(id) ? saved(await admin.retryLentia(id)) : { error: "Ese envío no existe." }; }

// ---------- Receta de un pedido ----------
export async function confirmRx(orderId: string, expectedTotalClp: number, f: FormData): Promise<Result> {
  const admin = await getAdmin(), prices: Record<string, number> = {};
  if (!UUID.test(orderId) || !Number.isSafeInteger(expectedTotalClp)) return { error: "Actualiza la página y prueba otra vez." };
  for (const [k, v] of f.entries()) if (k.startsWith("precio:") && UUID.test(k.slice(7))) {
    const n = whole(f, k, 9_999_999);
    if (typeof v !== "string" || !n) return { error: "Escribe el precio de cada par, en pesos." };
    prices[k.slice(7)] = n;
  }
  if (f.get("confirm") !== "on") return { error: "Marca que revisaste la receta." };
  return saved(await admin.confirmRx({ orderId, expectedTotalClp, prices }));
}
export async function askRx(orderId: string, f: FormData): Promise<Result> {
  const admin = await getAdmin(), message = text(f, "message", 200);
  if (!UUID.test(orderId)) return { error: "Pedido no válido." };
  if (!message || message.length < 5 || message.length > 200) return { error: "Escribe qué falta, entre 5 y 200 letras." };
  return saved(await admin.askRx(orderId, message));
}

export async function confirmStock(orderId: string): Promise<Result> {
  const admin = await getStaff();
  return UUID.test(orderId) ? saved(await admin.confirmStock(orderId)) : { error: "Pedido no válido." };
}

// ---------- Portada ----------
export async function saveContentDraft(json: string): Promise<Result> {
  const admin = await getAdmin();
  if (typeof json !== "string" || new TextEncoder().encode(json).length > MAX_BODY) return { error: "El contenido es demasiado largo. Quita algunos marcos o colecciones." };
  let body; try { body = parseContent(JSON.parse(json)); } catch { body = null; }
  // El borrador puede quedar a medias: los problemas se exigen recién al publicar.
  return body ? saved(await admin.saveDraft(body)) : { error: "El contenido no se pudo leer. Actualiza la página." };
}
const live = (r: Result) => { if (!r.error) revalidatePath("/", "layout"); return saved(r); };
export async function publishContent(): Promise<Result> {
  const admin = await getAdmin(), [{ draft }, frames] = await Promise.all([admin.content(), admin.pickable()]);
  if (!draft) return { error: "No hay un borrador que publicar." };
  const problems = checkContent(draft.body, frames);
  return problems.length ? { error: `No se publicó. ${problems[0]}` } : live(await admin.publishDraft());
}
export async function restoreContent(id: number): Promise<Result> {
  const admin = await getAdmin(), [{ history }, frames] = await Promise.all([admin.content(), admin.pickable()]), old = history.find((v) => v.id === id);
  if (!old) return { error: "Esa versión ya no está disponible." };
  // Una versión antigua puede nombrar marcos que ya no se venden.
  const problems = checkContent(old.body, frames);
  return problems.length ? { error: `Esa versión ya no se puede publicar tal cual. ${problems[0]}` } : live(await admin.restoreContent(id));
}
export async function discardContent(): Promise<Result> { return saved(await (await getAdmin()).discardDraft()); }

// ---------- Orden, etiquetas y Google ----------
export async function saveSeo(productId: string, f: FormData): Promise<Result> {
  const admin = await getAdmin();
  const title = text(f, "title", 60), description = text(f, "description", 160), order = whole(f, "order", 10_000);
  const tags = [...new Set((text(f, "tags", 400) ?? "").toLocaleLowerCase("es").split(",").map((t) => t.trim()).filter(Boolean))];
  if (!UUID.test(productId)) return { error: "Ese marco no existe." };
  if (title && (title.length < 5 || title.length > 60)) return { error: "El título para Google lleva entre 5 y 60 letras." };
  if (description && (description.length < 20 || description.length > 160)) return { error: "La descripción para Google lleva entre 20 y 160 letras." };
  if ([title, description, ...tags].some((v) => v && /[<>]/.test(v))) return { error: "Quita los signos < y >." };
  if (order === undefined || order === 0) return { error: "El lugar es un número desde 1." };
  if (tags.length > 8 || tags.some((t) => t.length > 24)) return { error: "Hasta 8 etiquetas, de 24 letras cada una." };
  const r = saved(await admin.saveSeo(productId, { title, description, sortOrder: order, tags }));
  if (!r.error) revalidatePath("/marcos", "layout");
  return r;
}

// ---------- Personas ----------
export async function setRole(f: FormData): Promise<Result> {
  const admin = await getAdmin(), email = text(f, "email", 160)?.toLowerCase(), role = text(f, "role", 10);
  if (!email || email.length > 160 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "Escribe el correo con que se registró." };
  if (!isRole(role)) return { error: "Elige un permiso." };
  if (role === "admin" && f.get("confirm") !== "on") return { error: "Marca que entiendes lo que puede hacer un administrador." };
  return saved(await admin.setRole(email, role));
}

export async function signOut() {
  if (demoMode()) redirect("/admin");
  const { error } = await (await createClient()).auth.signOut();
  if (error) throw new Error("No se pudo cerrar la sesión");
  redirect("/admin/login");
}
