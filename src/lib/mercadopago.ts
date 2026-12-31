// Mercado Pago Checkout Pro (Preferences API). Se activa cuando el servidor tiene MP_ACCESS_TOKEN, MP_WEBHOOK_SECRET y PAYMENTS_SECRET.
// El monto siempre viene de la base y el estado del pago se consulta aquí: nunca se cree lo que dice el navegador ni el cuerpo del aviso.
const API = "https://api.mercadopago.com";

export const paymentsEnabled = () => Boolean(process.env.MP_ACCESS_TOKEN && process.env.PAYMENTS_SECRET && process.env.MP_WEBHOOK_SECRET);

export type CredentialKind = "falta" | "prueba" | "no_es_de_prueba" | "rechazada" | "sin_respuesta";
/** De quién es la credencial cargada, según Mercado Pago. Las de prueba y las reales empiezan igual: solo la cuenta las distingue. */
export async function credentialKind(): Promise<CredentialKind> {
  const token = process.env.MP_ACCESS_TOKEN;
  if (!token) return "falta";
  try {
    const res = await fetch(`${API}/users/me`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(8000) });
    if (res.status === 401 || res.status === 403) return "rechazada";
    if (!res.ok) return "sin_respuesta";
    const me = (await res.json()) as { tags?: unknown };
    return Array.isArray(me.tags) && me.tags.includes("test_user") ? "prueba" : "no_es_de_prueba";
  } catch { return "sin_respuesta"; }
}
/** true solo si la credencial es de una cuenta de prueba de Mercado Pago. Con cualquier duda, false. */
export const isTestAccount = async () => (await credentialKind()) === "prueba";

export type PreferenceInput = { orderId: string; token: string; title: string; totalClp: number; email: string; siteUrl: string; expiresAt?: string };

export async function createPreference(i: PreferenceInput): Promise<{ id: string; initPoint: string }> {
  if (!Number.isSafeInteger(i.totalClp) || i.totalClp <= 0) throw new Error("mp_preference_amount");
  const back = `${i.siteUrl}/pedido/${i.orderId}?t=${i.token}`;
  const res = await fetch(`${API}/checkout/preferences`, {
    method: "POST",
    // Un intento nuevo trae otro vencimiento: la llave cambia con él y un doble clic no crea dos cobros.
    headers: { Authorization: `Bearer ${process.env.MP_ACCESS_TOKEN}`, "Content-Type": "application/json", "X-Idempotency-Key": `${i.orderId}:${i.expiresAt ?? ""}` },
    body: JSON.stringify({
      items: [{ id: i.orderId, title: i.title.slice(0, 250), quantity: 1, unit_price: i.totalClp, currency_id: "CLP" }],
      payer: { email: i.email },
      external_reference: i.orderId,
      back_urls: { success: back, pending: back, failure: back },
      auto_return: "approved",
      notification_url: `${i.siteUrl}/api/pagos/mercadopago`,
      statement_descriptor: "OPTICA GLOBAL",
      // Pasado este momento el marco vuelve a la venta: el enlace de pago deja de servir.
      ...(i.expiresAt ? { expires: true, expiration_date_to: new Date(i.expiresAt).toISOString().replace("Z", "+00:00") } : {}),
    }),
    cache: "no-store", redirect: "error", signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(`mp_preference_${res.status}`);
  const body = (await res.json()) as { id?: unknown; init_point?: unknown };
  if (typeof body.id !== "string" || typeof body.init_point !== "string" || !body.init_point.startsWith("https://")) throw new Error("mp_preference_body");
  return { id: body.id, initPoint: body.init_point };
}

export type MpPayment = {
  id: string; status: string; statusDetail: string | null; externalReference: string | null; amount: number; currency: string; refunded: number;
  feeClp: number | null; netClp: number | null; method: "debito" | "credito" | "otro"; liveMode: boolean; approvedAt: string | null; updatedAt: string; expiresAt: string | null;
};
export type MpPaymentLookup =
  | { kind: "found"; payment: MpPayment }
  | { kind: "ignored"; reason: "invalid_id" | "not_found" }
  | { kind: "retry" };

const num = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const date = (v: unknown) => (typeof v === "string" && !Number.isNaN(Date.parse(v)) ? v : null);

export async function getPayment(paymentId: string): Promise<MpPaymentLookup> {
  if (!/^\d{1,20}$/.test(paymentId)) return { kind: "ignored", reason: "invalid_id" };
  try {
    const res = await fetch(`${API}/v1/payments/${paymentId}`, {
      headers: { Authorization: `Bearer ${process.env.MP_ACCESS_TOKEN}` },
      cache: "no-store", redirect: "error", signal: AbortSignal.timeout(8000),
    });
    if (res.status === 404) return { kind: "ignored", reason: "not_found" };
    if (!res.ok) return { kind: "retry" };
    const p: unknown = await res.json();
    if (!p || typeof p !== "object") return { kind: "retry" };
    const raw = p as Record<string, unknown>;
    const id = typeof raw.id === "string" ? raw.id : Number.isSafeInteger(raw.id) ? String(raw.id) : "";
    const clp = raw.currency_id === "CLP", refunded = raw.transaction_amount_refunded ?? 0, updatedAt = date(raw.date_last_updated) ?? date(raw.date_created);
    if (id !== paymentId || typeof raw.status !== "string" || !raw.status || !num(raw.transaction_amount) || raw.transaction_amount <= 0 || !num(refunded) || refunded < 0
      || (clp && (!Number.isSafeInteger(raw.transaction_amount) || !Number.isSafeInteger(refunded)))
      || typeof raw.currency_id !== "string" || !updatedAt
      || (raw.external_reference != null && typeof raw.external_reference !== "string")) return { kind: "retry" };
    const fees = Array.isArray(raw.fee_details) ? raw.fee_details.filter((f) => f && typeof f === "object" && f.fee_payer !== "payer" && num(f.amount)) : [];
    const net = (raw.transaction_details as Record<string, unknown> | undefined)?.net_received_amount;
    return { kind: "found", payment: {
      id, status: raw.status, statusDetail: typeof raw.status_detail === "string" ? raw.status_detail : null, externalReference: typeof raw.external_reference === "string" ? raw.external_reference : null,
      amount: raw.transaction_amount, currency: raw.currency_id, refunded, feeClp: clp && fees.length ? Math.round(fees.reduce((n: number, f: { amount: number }) => n + f.amount, 0)) : null,
      netClp: clp && num(net) ? Math.round(net) : null, method: raw.payment_type_id === "debit_card" ? "debito" : raw.payment_type_id === "credit_card" ? "credito" : "otro",
      liveMode: raw.live_mode === true, approvedAt: date(raw.date_approved), updatedAt, expiresAt: date(raw.date_of_expiration),
    } };
  } catch {
    // No confirmar la recepción de un evento que no se pudo consultar.
    return { kind: "retry" };
  }
}

export type RefundResult = { kind: "ok"; refundId: string; approved: boolean } | { kind: "refused"; status: number } | { kind: "unknown" };
/** Devolución. La misma `key` nunca devuelve dos veces, así que ante la duda se repite con la misma. */
export async function refundPayment(paymentId: string, amountClp: number, key: string): Promise<RefundResult> {
  if (!/^\d{1,20}$/.test(paymentId) || !Number.isSafeInteger(amountClp) || amountClp <= 0) return { kind: "refused", status: 400 };
  try {
    const res = await fetch(`${API}/v1/payments/${paymentId}/refunds`, {
      method: "POST", headers: { Authorization: `Bearer ${process.env.MP_ACCESS_TOKEN}`, "Content-Type": "application/json", "X-Idempotency-Key": key },
      body: JSON.stringify({ amount: amountClp }), cache: "no-store", redirect: "error", signal: AbortSignal.timeout(15000),
    });
    if (res.status >= 400 && res.status < 500 && res.status !== 408 && res.status !== 429 && res.status !== 409) return { kind: "refused", status: res.status };
    if (!res.ok) return { kind: "unknown" };
    const b = (await res.json()) as { id?: unknown; status?: unknown };
    return typeof b.id === "number" || typeof b.id === "string" ? { kind: "ok", refundId: String(b.id), approved: b.status === "approved" } : { kind: "unknown" };
  } catch { return { kind: "unknown" }; }
}
