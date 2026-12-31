import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { createPreference, paymentsEnabled } from "@/lib/mercadopago";
import { reserveInLentia } from "@/lib/lentia-store";
import { getAvailability } from "./availability";
import { DEFAULT_EXTRAS, toDbItems } from "./pricing";
import { DEFAULT_RX_LIMITS } from "./rx";
import type { CheckoutBackend, CheckoutError, CheckoutInfo, CheckoutInput, CheckoutResult, OrderStock, OrderView, RxLimits, RxState, ShippingRate } from "./types";

const CLOSED: CheckoutInfo = { open: false, pricesConfirmed: false, reservationMinutes: 30, extras: DEFAULT_EXTRAS, rxLimits: DEFAULT_RX_LIMITS };
const secret = () => process.env.PAYMENTS_SECRET ?? "";
type Opened = { order_id: string; access_token: string; total_clp: number; status: string; needs_lentia: boolean; reserved_until: string; rx_state?: RxState; stock_state?: OrderStock };

export function checkoutError(message: string): CheckoutError {
  const total = /total_changed:(\d+)/.exec(message), out = /out_of_stock:(\d+)/.exec(message);
  if (total) return { code: "total_changed", totalClp: Number(total[1]) };
  if (out) return { code: "out_of_stock", position: Number(out[1]) || null };
  const has = (...k: string[]) => k.some((x) => message.includes(x));
  if (has("checkout_closed")) return { code: "closed" };
  if (has("too_many_pending")) return { code: "too_many" };
  if (has("shipping_not_available")) return { code: "shipping" };
  if (has("invalid_name", "invalid_email", "invalid_phone", "invalid_address")) return { code: "contact" };
  if (has("rx_file")) return { code: "rx_file" };
  if (has("rx_storage")) return { code: "rx_storage" };
  if (has("rx_pending")) return { code: "rx_pending" };
  if (has("stock_pending")) return { code: "stock_pending" };
  if (has("rx_required", "rx_consent", "invalid_rx")) return { code: "rx" };
  if (has("invalid_items", "invalid_quantity", "product_not_available", "variant_", "lens_", "too_many_units")) return { code: "items" };
  return { code: "unavailable" };
}

export async function siteUrl(): Promise<string> {
  if (process.env.NEXT_PUBLIC_SITE_URL && process.env.VERCEL_ENV !== "preview") return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  const h = await headers();
  return `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;
}

/** Aparta en Lentia si corresponde y abre el cobro por el total que calculó la base. */
async function openPayment(o: Opened, title: string, email: string, isNew: boolean): Promise<CheckoutResult> {
  const supabase = await createClient(), order = { id: o.order_id, token: o.access_token };
  const cancel = (reason: "expired" | "lentia_sin_stock") => supabase.rpc("cancel_unpaid_checkout", { p_secret: secret(), p_order: o.order_id, p_reason: reason });
  if (o.needs_lentia) {
    const r = await reserveInLentia(o.order_id);
    if (r === "out_of_stock") { await cancel("lentia_sin_stock"); return { ok: false, error: { code: "out_of_stock", position: null } }; }
    // Sin respuesta de Lentia no se cobra: no hay forma de saber si el marco sigue ahí.
    // El pedido que ya existía sigue abierto para intentarlo después; el recién creado se cierra.
    if (r === "unknown") { if (isNew) await cancel("expired"); return { ok: false, error: { code: "stock_unknown" } }; }
  }
  try {
    const pref = await createPreference({ orderId: o.order_id, token: o.access_token, totalClp: o.total_clp, email, siteUrl: await siteUrl(), title, expiresAt: o.reserved_until });
    await supabase.rpc("set_checkout_preference", { p_secret: secret(), p_order: o.order_id, p_preference: pref.id });
    return { ok: true, orderId: o.order_id, token: o.access_token, payUrl: pref.initPoint };
  } catch (e) {
    console.error("checkout_preference_failed", e instanceof Error ? e.message : "unknown");
    return { ok: false, error: { code: "payment" }, order };
  }
}

export const storeBackend: CheckoutBackend = {
  demo: false,
  async info() {
    try {
      const { data, error } = await (await createClient()).rpc("store_checkout_info");
      if (error || !data) return CLOSED;
      const d = data as { open: boolean; prices_confirmed: boolean; reservation_minutes: number; extras: CheckoutInfo["extras"]; rx_limits: RxLimits };
      return { open: d.open && d.prices_confirmed && paymentsEnabled(), pricesConfirmed: d.prices_confirmed, reservationMinutes: d.reservation_minutes, extras: d.extras, rxLimits: d.rx_limits };
    } catch { return CLOSED; }
  },
  async rates() {
    const { data, error } = await (await createClient()).from("shipping_rates").select("id, method, region, label, price_clp").eq("active", true).order("position").order("price_clp");
    return error ? [] : (data ?? []).map((r): ShippingRate => ({ id: r.id, method: r.method, region: r.region, label: r.label, priceClp: r.price_clp }));
  },
  availability: getAvailability,
  async create(i: CheckoutInput): Promise<CheckoutResult> {
    if (!paymentsEnabled()) return { ok: false, error: { code: "closed" } };
    const { data, error } = await (await createClient()).rpc("create_checkout_order", {
      p_secret: secret(), p_key: i.key, p_items: toDbItems(i.items), p_contact: i.contact, p_shipping: i.shippingId, p_expected_total: i.expectedTotalClp, p_rx: i.rx,
    });
    if (error || !data) {
      const e = checkoutError(error?.message ?? "");
      if (e.code === "unavailable") console.error("checkout_create_failed", error?.code);
      return { ok: false, error: e };
    }
    const o = data as Opened;
    // El mismo formulario enviado de nuevo cuando ya se resolvió: se muestra el pedido, no se cobra otra vez.
    // Con la receta por revisar o el marco por confirmar tampoco se abre un cobro.
    if (o.status !== "pending_payment" || o.rx_state === "por_revisar" || o.rx_state === "otra" || o.stock_state === "por_confirmar") return { ok: true, orderId: o.order_id, token: o.access_token, payUrl: `/pedido/${o.order_id}?t=${o.access_token}` };
    return openPayment(o, "Compra en Óptica Global", i.contact.email, true);
  },
  async retry(id, token) {
    if (!paymentsEnabled()) return { ok: false, error: { code: "closed" } };
    const { data, error } = await (await createClient()).rpc("renew_checkout", { p_secret: secret(), p_order: id, p_token: token });
    if (error || !data) return { ok: false, error: checkoutError(error?.message ?? "") };
    const o = data as Opened & { title: string; email: string };
    return openPayment(o, `Óptica Global · ${o.title}`, o.email, false);
  },
  async order(id, token) {
    const { data, error } = await (await createClient()).rpc("get_store_order", { p_order: id, p_token: token });
    if (error) throw new Error("order_unavailable");
    return (data as OrderView | null) ?? null;
  },
  async sendRx(id, token, rx) {
    const { data, error } = await (await createClient()).rpc("submit_order_rx", { p_secret: secret(), p_order: id, p_token: token, p_rx: rx });
    if (error) console.error("order_rx_failed", error.code);
    return error ? null : (data as RxState);
  },
  async cancel(id, token) {
    const { data, error } = await (await createClient()).rpc("buyer_cancel_order", { p_order: id, p_token: token });
    return !error && data === true;
  },
};
