import { cookies } from "next/headers";
import { createPreference, isTestAccount } from "@/lib/mercadopago";
import { productsById } from "./products";
import { DEFAULT_EXTRAS, isUuid, priceCart } from "./pricing";
import { DEFAULT_RX_LIMITS, rxReason } from "./rx";
import { siteUrl } from "./store";
import type { CheckoutBackend, LensTreatment, OrderView, PaymentState, RxInput, RxState, ShippingRate } from "./types";

// Compra simulada para revisar el recorrido sin tocar la base real, el stock ni Lentia. El pedido vive en una cookie de quien prueba, sin sus datos de contacto ni su receta: de ella solo queda si cabe en el precio.
// Con credenciales de una cuenta de prueba de Mercado Pago, el pago pasa por su ambiente de prueba; sin ellas, por /comprar/simulador.
const COOKIE = "demo-pedido";
const DEMO_RATES: ShippingRate[] = [
  { id: "00000000-0000-4000-8000-0000000000d1", method: "despacho", region: null, label: "Despacho (valor de ejemplo)", priceClp: 1000 },
  { id: "00000000-0000-4000-8000-0000000000d2", method: "retiro", region: null, label: "Retiro en la óptica (ejemplo)", priceClp: 0 },
];
type DemoOrder = OrderView & { token: string; key: string };

const encode = (o: DemoOrder) => Buffer.from(JSON.stringify(o)).toString("base64url");
export function decodeDemo(v: string | undefined): DemoOrder | null {
  if (!v) return null;
  try { const o = JSON.parse(Buffer.from(v, "base64url").toString()) as DemoOrder; return o && isUuid(o.id) && typeof o.token === "string" && Array.isArray(o.items) ? o : null; } catch { return null; }
}
async function read(id?: string, token?: string) {
  const o = decodeDemo((await cookies()).get(COOKIE)?.value);
  return o && (id === undefined || (o.id === id && o.token === token)) ? o : null;
}
const save = async (o: DemoOrder) => { (await cookies()).set(COOKIE, encode(o), { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 }); };

async function payUrl(o: DemoOrder): Promise<string> {
  const here = `/comprar/simulador?pedido=${o.id}&t=${o.token}`;
  if (!(await isTestAccount())) return here;
  try { return (await createPreference({ orderId: o.id, token: o.token, title: "Compra de prueba en Óptica Global", totalClp: o.total, email: "comprador@example.com", siteUrl: await siteUrl(), expiresAt: o.reserved_until ?? undefined })).initPoint; } catch { return here; }
}

/** Lo que haría la base al recibir el estado del pago. */
export function applyDemoPayment(o: DemoOrder, status: "approved" | "rejected" | "pending"): DemoOrder {
  if (o.paid_at) return o; // un aviso repetido o atrasado no cambia una compra pagada
  const state: Record<typeof status, [PaymentState, DemoOrder["status"]]> = { approved: ["aprobado", "paid"], rejected: ["rechazado", "rejected"], pending: ["pendiente", o.status] };
  return { ...o, payment_state: state[status][0], status: state[status][1], paid_at: status === "approved" ? new Date().toISOString() : null };
}
export async function resolveDemo(id: string, token: string, status: "approved" | "rejected" | "pending") {
  const o = await read(id, token);
  if (o) await save(applyDemoPayment(o, status));
}

type RxLens = { kind: string; lens: LensTreatment | null; use: "lejos" | "cerca" | null };
/** Lo que haría la base al recibir las recetas. Falta una: null. */
export function demoRxState(items: RxLens[], rx: RxInput[]): RxState | null {
  let out: RxState = "no_aplica";
  for (const [n, i] of items.entries()) {
    if (i.kind !== "receta" || !i.lens || !i.use) continue;
    const r = rx.find((x) => x.position === n + 1);
    if (!r) return null;
    if (rxReason(i.lens, i.use, r, DEFAULT_RX_LIMITS)) out = "por_revisar"; else if (out === "no_aplica") out = "lista";
  }
  return out;
}
export const demoWaits = (o: Pick<OrderView, "rx_state" | "stock_state">) => o.rx_state === "por_revisar" || o.rx_state === "otra" || o.stock_state === "por_confirmar";
/** Lo que haría la óptica al encontrar el marco. */
export async function confirmDemoStock(id: string, token: string) {
  const o = await read(id, token);
  if (o?.stock_state === "por_confirmar" && o.status !== "cancelled") await save({ ...o, stock_state: "confirmado" });
}
/** Lo que haría administración al mirar la receta: confirmar el precio, con o sin diferencia, o pedir otra. */
export async function reviewDemo(id: string, token: string, extraClp: number | null) {
  const o = await read(id, token);
  if (!o || o.rx_state !== "por_revisar" || o.status === "cancelled") return;
  if (extraClp === null) return save({ ...o, rx_state: "otra", rx_message: "La foto salió borrosa. ¿Nos mandas otra?" });
  const items = o.items.map((i) => (i.kind === "receta" ? { ...i, unit_price: i.unit_price + extraClp, line_total: (i.unit_price + extraClp) * i.quantity } : i)), subtotal = items.reduce((n, i) => n + i.line_total, 0);
  await save({ ...o, items, subtotal, total: subtotal + o.shipping, total_before_rx: o.total, rx_state: "confirmada", rx_message: null });
}

export const demoOrder = (id: string, token: string) => read(id, token);

export const demoBackend: CheckoutBackend = {
  demo: true,
  info: async () => ({ open: true, pricesConfirmed: false, reservationMinutes: 30, extras: DEFAULT_EXTRAS, rxLimits: DEFAULT_RX_LIMITS }),
  rates: async () => DEMO_RATES,
  availability: async () => new Map(),
  async create(i) {
    const before = await read();
    if (before?.key === i.key) return { ok: true, orderId: before.id, token: before.token, payUrl: before.paid_at || demoWaits(before) ? `/pedido/${before.id}?t=${before.token}` : await payUrl(before) };
    const cart = priceCart(i.items, await productsById(i.items.map((x) => x.productId)), DEFAULT_EXTRAS, new Map()), rate = DEMO_RATES.find((r) => r.id === i.shippingId);
    if (!cart.ready) return { ok: false, error: { code: "items" } };
    if (!rate) return { ok: false, error: { code: "shipping" } };
    const total = cart.subtotalClp + rate.priceClp;
    if (total !== i.expectedTotalClp) return { ok: false, error: { code: "total_changed", totalClp: total } };
    const state = demoRxState(i.items.map((x) => ({ kind: x.lens.kind, lens: x.lens.kind === "sol" ? null : x.lens.treatment, use: x.lens.kind === "receta" ? x.lens.use : null })), i.rx);
    if (!state) return { ok: false, error: { code: "rx" } };
    const o: DemoOrder = {
      id: crypto.randomUUID(), token: crypto.randomUUID().replaceAll("-", ""), key: i.key, status: "pending_payment", payment_state: "sin_pago", cancel_reason: null, total, subtotal: cart.subtotalClp,
      shipping: rate.priceClp, shipping_method: rate.method, shipping_label: rate.label, refunded: 0, created_at: new Date().toISOString(), paid_at: null, shipped_at: null, delivered_at: null, carrier: null, tracking: null,
      needs_prescription: i.items.some((x) => x.lens.kind === "receta"), has_prescription: state !== "no_aplica", rx_state: state, stock_state: cart.lines.some((l) => l.availability.state === "sin_dato") ? "por_confirmar" : "ok", rx_message: null, total_before_rx: null, open_until: null, reserved_until: new Date(Date.now() + 30 * 60_000).toISOString(), claimed: false,
      items: cart.lines.map((l) => ({ name: l.name, color: l.color, kind: l.item.lens.kind, lens: l.item.lens.kind === "sol" ? null : l.item.lens.treatment, use: l.item.lens.kind === "receta" ? l.item.lens.use : null, quantity: l.item.quantity, unit_price: l.unitClp!, line_total: l.lineClp! })),
    };
    await save(o);
    return { ok: true, orderId: o.id, token: o.token, payUrl: demoWaits(o) ? `/pedido/${o.id}?t=${o.token}` : await payUrl(o) };
  },
  async retry(id, token) {
    const o = await read(id, token);
    if (!o || o.paid_at || o.payment_state === "pendiente") return { ok: false, error: { code: "unavailable" } };
    if (demoWaits(o)) return { ok: false, error: { code: o.rx_state === "por_revisar" || o.rx_state === "otra" ? "rx_pending" : "stock_pending" } };
    return { ok: true, orderId: o.id, token: o.token, payUrl: await payUrl(o) };
  },
  order: demoOrder,
  async sendRx(id, token, rx) {
    const o = await read(id, token), state = o?.rx_state === "otra" ? demoRxState(o.items, rx) : null;
    if (o && state) await save({ ...o, rx_state: state, rx_message: null });
    return state;
  },
  async cancel(id, token) {
    const o = await read(id, token);
    if (!o || o.paid_at || o.payment_state === "pendiente") return false;
    await save({ ...o, status: "cancelled", cancel_reason: "comprador" });
    return true;
  },
};
