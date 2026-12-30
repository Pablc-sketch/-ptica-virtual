import { cookies } from "next/headers";
import { createPreference, isTestAccount } from "@/lib/mercadopago";
import { productsById } from "./products";
import { DEFAULT_EXTRAS, isUuid, priceCart } from "./pricing";
import { siteUrl } from "./store";
import type { CheckoutBackend, OrderView, PaymentState, ShippingRate } from "./types";

// Compra simulada para revisar el recorrido sin tocar la base real, el stock ni Lentia. El pedido vive en una cookie de quien prueba, sin sus datos de contacto.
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

export const demoOrder = (id: string, token: string) => read(id, token);

export const demoBackend: CheckoutBackend = {
  demo: true,
  info: async () => ({ open: true, pricesConfirmed: false, reservationMinutes: 30, extras: DEFAULT_EXTRAS }),
  rates: async () => DEMO_RATES,
  availability: async () => new Map(),
  async create(i) {
    const before = await read();
    if (before?.key === i.key) return { ok: true, orderId: before.id, token: before.token, payUrl: before.paid_at ? `/pedido/${before.id}?t=${before.token}` : await payUrl(before) };
    const cart = priceCart(i.items, await productsById(i.items.map((x) => x.productId)), DEFAULT_EXTRAS, new Map()), rate = DEMO_RATES.find((r) => r.id === i.shippingId);
    if (!cart.ready) return { ok: false, error: { code: "items" } };
    if (!rate) return { ok: false, error: { code: "shipping" } };
    const total = cart.subtotalClp + rate.priceClp;
    if (total !== i.expectedTotalClp) return { ok: false, error: { code: "total_changed", totalClp: total } };
    const o: DemoOrder = {
      id: crypto.randomUUID(), token: crypto.randomUUID().replaceAll("-", ""), key: i.key, status: "pending_payment", payment_state: "sin_pago", cancel_reason: null, total, subtotal: cart.subtotalClp,
      shipping: rate.priceClp, shipping_method: rate.method, shipping_label: rate.label, refunded: 0, created_at: new Date().toISOString(), paid_at: null, shipped_at: null, delivered_at: null, carrier: null, tracking: null,
      needs_prescription: i.items.some((x) => x.lens.kind === "receta"), has_prescription: false, reserved_until: new Date(Date.now() + 30 * 60_000).toISOString(), claimed: false,
      items: cart.lines.map((l) => ({ name: l.name, color: l.color, kind: l.item.lens.kind, lens: l.item.lens.kind === "sol" ? null : l.item.lens.treatment, use: l.item.lens.kind === "receta" ? l.item.lens.use : null, quantity: l.item.quantity, unit_price: l.unitClp!, line_total: l.lineClp! })),
    };
    await save(o);
    return { ok: true, orderId: o.id, token: o.token, payUrl: await payUrl(o) };
  },
  async retry(id, token) {
    const o = await read(id, token);
    if (!o || o.paid_at || o.payment_state === "pendiente") return { ok: false, error: { code: "unavailable" } };
    return { ok: true, orderId: o.id, token: o.token, payUrl: await payUrl(o) };
  },
  order: demoOrder,
};
