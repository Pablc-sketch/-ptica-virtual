"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getCheckout } from "@/lib/checkout";
import { confirmDemoStock, reviewDemo } from "@/lib/checkout/demo";
import { isDemo } from "@/lib/checkout/mode";
import { isUuid } from "@/lib/checkout/pricing";
import { readRx } from "@/lib/checkout/rx-form";
import { createClient } from "@/lib/supabase/server";

const TOKEN = /^[0-9a-f]{20,64}$/;
const url = (id: string, token: string, aviso?: string) => `/pedido/${id}?t=${token}${aviso ? `&aviso=${aviso}` : ""}`;

/** Otro intento de pago del mismo pedido: vuelve a comprobar el stock y abre un cobro nuevo. */
export async function payAgain(id: string, token: string) {
  if (!isUuid(id) || !TOKEN.test(token)) redirect("/pedido");
  const r = await getCheckout().retry(id, token);
  if (r.ok) redirect(r.payUrl);
  redirect(url(id, token, { out_of_stock: "agotado", stock_unknown: "stock", payment: "pago", closed: "cerrado", rx_pending: "revision", stock_pending: "marco" }[r.error.code as string] ?? "error"));
}
export async function claimOrder(id: string, token: string) {
  if (!isUuid(id) || !TOKEN.test(token)) redirect("/pedido");
  const { data, error } = await (await createClient()).rpc("claim_store_order", { p_order: id, p_token: token });
  redirect(url(id, token, error || !data ? "error" : "guardado"));
}
/** Otra receta para un pedido que la espera. La graduación viaja una vez y no vuelve a la pantalla. */
export async function sendOrderRx(id: string, token: string, form: FormData): Promise<{ ok: true } | { ok: false; problem: { key: string; why: "falta" | "archivo" | "permiso" } | null }> {
  if (!isUuid(id) || !TOKEN.test(token)) return { ok: false, problem: null };
  const o = await getCheckout().order(id, token);
  if (!o) return { ok: false, problem: null };
  const read = await readRx(form, o.items.flatMap((i, n) => (i.kind === "receta" ? [{ key: String(n + 1), position: n + 1 }] : [])));
  if (!read.ok) return { ok: false, problem: { key: read.key, why: read.why } };
  const state = await getCheckout().sendRx(id, token, read.rx);
  revalidatePath(`/pedido/${id}`);
  return state ? { ok: true } : { ok: false, problem: null };
}
export async function cancelOrder(id: string, token: string) {
  if (!isUuid(id) || !TOKEN.test(token)) redirect("/pedido");
  redirect(url(id, token, (await getCheckout().cancel(id, token)) ? undefined : "error"));
}
/** Botones de la vista de prueba: hacen de administración para recorrer la revisión completa. */
export async function simulateReview(id: string, token: string, extraClp: number | null) {
  if (!isDemo() || !isUuid(id) || !TOKEN.test(token) || !(extraClp === null || extraClp === 0 || extraClp === 7000)) return;
  await reviewDemo(id, token, extraClp);
  redirect(url(id, token));
}
export async function simulateStock(id: string, token: string) {
  if (!isDemo() || !isUuid(id) || !TOKEN.test(token)) return;
  await confirmDemoStock(id, token);
  redirect(url(id, token));
}
