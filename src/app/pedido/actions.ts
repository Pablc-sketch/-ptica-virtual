"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getCheckout } from "@/lib/checkout";
import { isUuid } from "@/lib/checkout/pricing";
import { createClient } from "@/lib/supabase/server";

const TOKEN = /^[0-9a-f]{20,64}$/;
const url = (id: string, token: string, aviso?: string) => `/pedido/${id}?t=${token}${aviso ? `&aviso=${aviso}` : ""}`;

/** Otro intento de pago del mismo pedido: vuelve a comprobar el stock y abre un cobro nuevo. */
export async function payAgain(id: string, token: string) {
  if (!isUuid(id) || !TOKEN.test(token)) redirect("/pedido");
  const r = await getCheckout().retry(id, token);
  if (r.ok) redirect(r.payUrl);
  redirect(url(id, token, { out_of_stock: "agotado", stock_unknown: "stock", payment: "pago", closed: "cerrado" }[r.error.code as string] ?? "error"));
}
export async function claimOrder(id: string, token: string) {
  if (!isUuid(id) || !TOKEN.test(token)) redirect("/pedido");
  const { data, error } = await (await createClient()).rpc("claim_store_order", { p_order: id, p_token: token });
  redirect(url(id, token, error || !data ? "error" : "guardado"));
}
export async function attachPrescription(id: string, token: string, form: FormData) {
  const rx = form.get("receta");
  if (!isUuid(id) || !TOKEN.test(token) || !isUuid(rx)) redirect(url(id, token, "error"));
  const { error } = await (await createClient()).rpc("attach_order_prescription", { p_order: id, p_prescription: rx });
  revalidatePath(`/pedido/${id}`);
  redirect(url(id, token, error ? "error" : "receta"));
}
