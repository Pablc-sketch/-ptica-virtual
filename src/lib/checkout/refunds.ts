import { createClient } from "@/lib/supabase/server";
import { flushLentia } from "@/lib/lentia-store";
import { refundPayment } from "@/lib/mercadopago";
import { syncPayment } from "@/lib/store-orders";
import { isUuid } from "./pricing";

export type RefundOutcome = { ok: true; status: "aprobada" | "enviada" } | { ok: false; reason: "not_admin" | "invalid" | "too_high" | "refused" | "uncertain" | "unavailable" };
/**
 * Devuelve todo o parte de un pago. La base exige administración y no deja devolver más de lo pagado.
 * `id` lo genera la pantalla una vez por intento: repetir con el mismo no devuelve dos veces, así que ante "uncertain" se reintenta igual.
 */
export async function refundOrder(i: { id: string; orderId: string; paymentId: string; amountClp: number; reason: string }): Promise<RefundOutcome> {
  if (!isUuid(i.id) || !isUuid(i.orderId) || !Number.isSafeInteger(i.amountClp) || i.amountClp <= 0) return { ok: false, reason: "invalid" };
  if (!process.env.MP_ACCESS_TOKEN || !process.env.PAYMENTS_SECRET) return { ok: false, reason: "unavailable" };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_request_refund", { p_id: i.id, p_order: i.orderId, p_payment: i.paymentId, p_amount: i.amountClp, p_reason: i.reason });
  if (error || !data) return { ok: false, reason: error?.code === "42501" ? "not_admin" : error?.message.includes("refund_too_high") ? "too_high" : error?.code === "22023" ? "invalid" : "unavailable" };
  const f = data as { payment: string; amount: number; status: string };
  if (f.status === "aprobada") return { ok: true, status: "aprobada" };
  if (f.status === "rechazada") return { ok: false, reason: "refused" };
  const r = await refundPayment(f.payment, f.amount, i.id);
  const status = r.kind === "ok" ? (r.approved ? "aprobada" : "enviada") : r.kind === "refused" ? "rechazada" : "incierta";
  const { error: e } = await supabase.rpc("record_refund_result", { p_secret: process.env.PAYMENTS_SECRET, p_id: i.id, p_status: status, p_mp_refund: r.kind === "ok" ? r.refundId : null });
  if (e) console.error("refund_not_recorded", e.code);
  if (r.kind === "refused") return { ok: false, reason: "refused" };
  if (r.kind === "unknown") return { ok: false, reason: "uncertain" };
  // El pedido y Lentia se mueven con lo que diga Mercado Pago, no con esta respuesta.
  await syncPayment(f.payment);
  await flushLentia(i.orderId);
  return { ok: true, status: r.approved ? "aprobada" : "enviada" };
}
