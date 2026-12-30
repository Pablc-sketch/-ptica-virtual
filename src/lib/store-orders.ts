import { createClient } from "@/lib/supabase/server";
import { getPayment } from "@/lib/mercadopago";
import { isUuid } from "@/lib/checkout/pricing";

// Consulta el pago en Mercado Pago (fuente de verdad) y lo registra en la base con el secreto del servidor.
export type SyncPaymentResult =
  | { kind: "synced"; status: string; orderId: string }
  | { kind: "ignored"; reason: "invalid_id" | "not_found" | "unlinked" | "currency" | "amount_mismatch" | "test_payment" | "rejected_data" }
  | { kind: "retry"; reason: "provider" | "storage" };
const PROBLEM = { monto: "amount_mismatch", moneda: "currency", modo_prueba: "test_payment" } as const;

export async function syncPayment(paymentId: string): Promise<SyncPaymentResult> {
  const lookup = await getPayment(paymentId);
  if (lookup.kind === "ignored") return lookup;
  if (lookup.kind === "retry") return { kind: "retry", reason: "provider" };
  const p = lookup.payment, orderId = p.externalReference;
  // La cuenta recibe cobros de otros lados: los que no traen un pedido de la tienda no se tocan.
  if (!isUuid(orderId)) return { kind: "ignored", reason: "unlinked" };
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("record_store_payment", {
      p_secret: process.env.PAYMENTS_SECRET ?? "", p_order: orderId,
      p: { id: p.id, status: p.status, status_detail: p.statusDetail, method: p.method, amount: p.currency === "CLP" ? p.amount : null, currency: p.currency, refunded: p.currency === "CLP" ? p.refunded : 0,
        fee: p.feeClp, net: p.netClp, live_mode: p.liveMode, approved_at: p.approvedAt, updated_at: p.updatedAt, expires_at: p.expiresAt },
    });
    // Datos que la base rechaza siempre igual: repetir el aviso no cambia nada.
    if (error?.code === "22023") return { kind: "ignored", reason: "rejected_data" };
    if (error || !data || typeof data !== "object") return { kind: "retry", reason: "storage" };
    const r = data as { result?: string; status?: string; problem?: keyof typeof PROBLEM };
    if (r.result === "not_found") return { kind: "ignored", reason: "not_found" };
    if (r.result === "problem" && r.problem) return { kind: "ignored", reason: PROBLEM[r.problem] };
    return typeof r.status === "string" ? { kind: "synced", status: r.status, orderId } : { kind: "retry", reason: "storage" };
  } catch {
    return { kind: "retry", reason: "storage" };
  }
}
