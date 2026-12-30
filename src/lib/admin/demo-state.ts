import { dayKey } from "./dates";
import { canMove, needsNote, type OrderStatus } from "./order-status";
import { estimateCredits, type ModelOptions } from "./model-options";
import type { Refund } from "./refunds";
import { demoCash } from "./demo-cash";
import * as seed from "./demo-seed";
import type { OrderRx } from "./order-rx";
import type { Generator, ModelJob, ModelLicense, Movement, Order, OrderCosts, OrderEvent, Product, Settings, StockItem } from "./types";

// Lo que se toca en la versión de prueba se guarda como una lista corta de acciones en una cookie de quien la usa
// y se repite sobre los datos de ejemplo. No hay base de datos detrás.
export type DemoAction =
  | { a: "order"; id: string; to: OrderStatus; note?: string; carrier?: string; tracking?: string; t: number }
  | { a: "private"; id: string; note: string | null; costs: OrderCosts }
  | { a: "stock"; p: string; v: string | null; kind: "entrada" | "salida" | "ajuste"; q: number; r?: string; t: number; id: string }
  | { a: "min"; id: string; min: number }
  | { a: "settings"; s: Settings }
  | { a: "price"; p: string; price: number | null; cost: number | null }
  | { a: "job"; id: string; p: string; n: number; o: ModelOptions; l: ModelLicense; f?: 1; b?: 1; z?: number; t: number }
  | { a: "refund"; id: string; o: string; m: number; r: string; t: number }
  | { a: "alert"; id: number; t: number }
  | { a: "retry"; id: number }
  | { a: "rx"; id: string; p?: number; m?: string; t: number }
  | { a: "marco"; id: string }
  | { a: "send"; id: string; t: number }
  | { a: "review"; id: string; ok: boolean };

export const DEMO_COOKIE = "panel-ejemplo";
const MAX = 3000; // una cookie admite unos 4 KB

export const encodeActions = (list: DemoAction[]): string => {
  let keep = list;
  for (;;) {
    const s = Buffer.from(JSON.stringify(keep)).toString("base64url");
    if (s.length <= MAX || keep.length <= 1) return s;
    keep = keep.slice(1); // se olvida lo más antiguo
  }
};
export function decodeActions(raw: string | undefined): DemoAction[] {
  if (!raw) return [];
  try {
    const v: unknown = JSON.parse(Buffer.from(raw, "base64url").toString("utf8"));
    return Array.isArray(v) ? (v.filter((x) => x && typeof x === "object" && typeof x.a === "string") as DemoAction[]) : [];
  } catch { return []; }
}

export type DemoState = {
  orders: Order[]; events: Map<string, OrderEvent[]>; products: Product[]; stock: StockItem[]; movements: Movement[]; settings: Settings; jobs: ModelJob[]; refunds: (Refund & { orderId: string })[]; rx: Map<string, OrderRx>;
  /** Avisos cerrados (con la hora) y envíos a Lentia repetidos en esta prueba. */
  closed: Map<number, number>; retried: Set<number>;
};
const GENERATION_MS = 18_000;

export function buildState(actions: DemoAction[], now: Date): DemoState {
  // Los ejemplos se anclan a la hora en punto para que sus horas no se muevan entre una visita y la siguiente.
  const base = new Date(Math.floor(now.getTime() / 3_600_000) * 3_600_000);
  const orders = seed.orders(base);
  const s: DemoState = { orders, events: new Map(), products: seed.products(), stock: seed.stock(), movements: seed.movements(base, orders), settings: { ...seed.SETTINGS }, jobs: seed.jobs(base), refunds: [], rx: seed.recetas(orders), closed: new Map(), retried: new Set() };
  // Un pedido sin pagar con un marco sin stock cargado queda por confirmar, para probar ese paso.
  const loose = s.orders.find((o) => (o.status === "pending_payment" || o.status === "rejected") && o.rxState !== "por_revisar" && !s.stock.some((i) => i.productId === o.productId && i.variantId === o.variantId));
  if (loose) { loose.status = "pending_payment"; loose.stockState = "por_confirmar"; }
  for (const o of s.orders) s.events.set(o.id, seedEvents(o));
  for (const x of actions) {
    try { apply(s, x, now); } catch { /* una acción vieja que ya no calza se ignora */ }
  }
  return s;
}

function seedEvents(o: Order): OrderEvent[] {
  const e: OrderEvent[] = [];
  const add = (from: OrderStatus, to: OrderStatus, at: string, byPayment = false) => e.push({ id: e.length + 1, from, to, note: null, byPayment, createdAt: at });
  if (o.paidAt) add("pending_payment", "paid", o.paidAt, true);
  if (["ordered", "shipped", "delivered"].includes(o.status) && o.paidAt) add("paid", "ordered", o.paidAt);
  if (o.shippedAt) add("ordered", "shipped", o.shippedAt);
  if (o.deliveredAt) add("shipped", "delivered", o.deliveredAt);
  if (o.status === "rejected") add("pending_payment", "rejected", o.createdAt, true);
  if (o.status === "cancelled") add("pending_payment", "cancelled", o.createdAt);
  return e;
}

/** Aplica una acción o lanza un error con el mismo código que usa la base. */
export function apply(s: DemoState, x: DemoAction, now: Date): void {
  if (x.a === "order") {
    const o = s.orders.find((i) => i.id === x.id);
    if (!o) throw new Error("not_found");
    if (!canMove(o.status, x.to)) throw new Error("invalid_transition");
    if (x.to === "paid" && !o.paidAt && (o.rxState === "por_revisar" || o.rxState === "otra")) throw new Error("rx_pending");
    if (x.to === "paid" && !o.paidAt && o.stockState === "por_confirmar") throw new Error("stock_pending");
    if (needsNote(o.status, x.to) && !x.note) throw new Error("note_required");
    if (x.to === "shipped" && !(x.carrier ?? o.carrier)) throw new Error("carrier_required");
    const at = new Date(x.t).toISOString(), from = o.status;
    const item = s.stock.find((i) => i.productId === o.productId && i.variantId === o.variantId);
    if (x.to === "paid" && (from === "pending_payment" || from === "rejected")) {
      o.paidAt ??= at;
      const cost = s.products.find((p) => p.id === o.productId)?.frameCostClp ?? null;
      const lens = o.lens === "basico" ? s.settings.lensBasico : o.lens === "antirreflejo" ? s.settings.lensAntirreflejo : o.lens ? s.settings.lensFiltroAzul : 0;
      o.costs = { frame: cost === null ? null : cost * o.quantity, lens: lens === null ? null : lens * o.quantity, packaging: s.settings.packaging, shipping: s.settings.shipping, fee: s.settings.feeBp === null ? null : Math.round((o.totalClp * s.settings.feeBp) / 10_000) };
      if (!item) o.stockResult = "sin_control";
      else if (item.onHand < o.quantity) o.stockResult = "faltante";
      else { move(s, item, "venta", -o.quantity, null, at, o.id); o.stockResult = "descontado"; }
    }
    if (x.to === "cancelled" && item && o.stockResult === "descontado") { move(s, item, "devolucion", o.quantity, "Pedido cancelado", at, o.id); o.stockResult = "devuelto"; }
    if (x.to === "shipped") { o.carrier = x.carrier ?? o.carrier; o.tracking = x.tracking ?? o.tracking; o.shippedAt ??= at; o.deliveredAt = null; }
    if (x.to === "ordered") o.shippedAt = null;
    if (x.to === "delivered") o.deliveredAt = at;
    o.status = x.to;
    const ev = s.events.get(o.id)!;
    ev.push({ id: ev.length + 1, from, to: x.to, note: x.note ?? null, byPayment: false, createdAt: at });
  } else if (x.a === "private") {
    const o = s.orders.find((i) => i.id === x.id);
    if (!o) throw new Error("not_found");
    o.note = x.note; o.costs = x.costs;
  } else if (x.a === "stock") {
    const p = s.products.find((i) => i.id === x.p);
    if (!p || (x.v && !p.variants.some((v) => v.id === x.v))) throw new Error("variant_product_mismatch");
    if (x.kind === "salida" && !x.r) throw new Error("reason_required");
    let item = s.stock.find((i) => i.productId === x.p && i.variantId === x.v);
    const before = item?.onHand ?? 0, after = x.kind === "entrada" ? before + x.q : x.kind === "salida" ? before - x.q : x.q;
    if (after < 0) throw new Error("not_enough_stock");
    if (!item) { item = { id: x.id, productId: x.p, variantId: x.v, onHand: 0, minStock: 1 }; s.stock.push(item); }
    move(s, item, x.kind, after - before, x.r ?? null, new Date(x.t).toISOString(), null);
  } else if (x.a === "alert") {
    if (!demoCash(s).alerts.some((a) => a.id === x.id)) throw new Error("not_found");
    if (!s.closed.has(x.id)) s.closed.set(x.id, x.t);
  } else if (x.a === "retry") {
    if (!demoCash(s).queue.some((j) => j.id === x.id && j.status === "revisar")) throw new Error("not_found");
    s.retried.add(x.id);
  } else if (x.a === "rx") {
    const o = s.orders.find((i) => i.id === x.id), rx = s.rx.get(x.id), at = new Date(x.t).toISOString();
    if (!o || !rx) throw new Error("not_found");
    if (o.rxState !== "por_revisar" || o.status === "cancelled") throw new Error("status_conflict");
    if (x.p) { rx.totalBeforeClp = o.totalClp; rx.items[0].unitClp = x.p; o.totalClp += (x.p - o.unitClp) * o.quantity; o.unitClp = x.p; }
    else { rx.message = x.m ?? ""; rx.items = rx.items.map((i) => ({ ...i, source: null, reason: null })); }
    o.rxState = rx.state = x.p ? "confirmada" : "otra"; rx.log.unshift({ action: x.p ? "confirmada" : "pedida_otra", at, who: "Administrador de ejemplo" });
  } else if (x.a === "marco") {
    const o = s.orders.find((i) => i.id === x.id);
    if (!o) throw new Error("not_found");
    if (o.stockState !== "por_confirmar" || o.status === "cancelled") throw new Error("status_conflict");
    o.stockState = "confirmado";
  } else if (x.a === "refund") {
    const o = s.orders.find((i) => i.id === x.o);
    if (!o?.paymentId || !o.paidAt) throw new Error("not_found");
    if (x.m + s.refunds.filter((r) => r.orderId === o.id).reduce((a, r) => a + r.amountClp, 0) > o.totalClp) throw new Error("refund_too_high");
    o.refundedClp = (o.refundedClp ?? 0) + x.m;
    s.refunds.push({ id: x.id, orderId: o.id, paymentId: o.paymentId, amountClp: x.m, reason: x.r, status: "aprobada", at: new Date(x.t).toISOString() });
    // Devolver todo cierra el pedido si todavía no se despacha, igual que en la compra real.
    if (s.refunds.filter((r) => r.orderId === o.id).reduce((a, r) => a + r.amountClp, 0) >= o.totalClp && canMove(o.status, "cancelled")) apply(s, { a: "order", id: o.id, to: "cancelled", note: `Dinero devuelto: ${x.r}`, t: x.t }, now);
  } else if (x.a === "min") {
    const item = s.stock.find((i) => i.id === x.id);
    if (!item) throw new Error("not_found");
    item.minStock = x.min;
  } else if (x.a === "settings") s.settings = { ...s.settings, ...x.s };
  else if (x.a === "price") {
    const p = s.products.find((i) => i.id === x.p);
    if (!p) throw new Error("not_found");
    p.pairPriceClp = x.price; p.frameCostClp = x.cost;
  } else if (x.a === "job") {
    const at = new Date(x.t).toISOString();
    s.jobs.unshift({ id: x.id, productId: x.p, origin: x.b ? "blender" : x.f ? "archivo" : "fotos", license: x.l, status: x.f ? "revision" : "borrador", photos: Array(x.n).fill(""), options: x.o, estimatedCredits: x.f ? null : estimateCredits(x.o), consumedCredits: null, progress: 0, draftUrl: x.f ? "/api/admin/demo/modelo?tono=negro" : null, sizeBytes: x.z ?? null, error: null, createdAt: at, submittedAt: null });
  } else if (x.a === "send") {
    const j = s.jobs.find((i) => i.id === x.id);
    if (!j || j.status !== "borrador") throw new Error("already_sent");
    if (usedCredits(s, now) + (j.estimatedCredits ?? 0) > s.settings.creditCap) throw new Error("credit_cap");
    const done = Math.min(1, Math.max(0, (now.getTime() - x.t) / GENERATION_MS));
    j.submittedAt = new Date(x.t).toISOString(); j.consumedCredits = j.estimatedCredits; j.progress = Math.round(done * 100);
    j.status = done < 1 ? "generando" : "revision"; j.draftUrl = done < 1 ? null : "/api/admin/demo/modelo?tono=dorado";
  } else if (x.a === "review") {
    const j = s.jobs.find((i) => i.id === x.id);
    if (!j || j.status !== "revision" || !j.draftUrl) throw new Error("not_ready");
    j.status = x.ok ? "aprobado" : "rechazado";
    const p = s.products.find((i) => i.id === j.productId);
    if (x.ok && p) p.model = { verified: true, url: j.draftUrl, origin: j.origin, license: j.license, sizeBytes: j.sizeBytes };
  }
}
function move(s: DemoState, item: StockItem, kind: Movement["kind"], delta: number, reason: string | null, at: string, orderId: string | null) {
  item.onHand += delta;
  s.movements.push({ id: s.movements.length + 1, itemId: item.id, kind, delta, balance: item.onHand, reason, orderId, createdAt: at });
}
export function usedCredits(s: Pick<DemoState, "jobs">, now: Date): number {
  const month = dayKey(now).slice(0, 7);
  return s.jobs.filter((j) => j.submittedAt && dayKey(j.submittedAt).startsWith(month)).reduce((a, j) => a + (j.consumedCredits ?? j.estimatedCredits ?? 0), 0);
}
export const demoGenerator = (s: DemoState, now: Date): Generator => ({ connected: true, simulated: true, balance: null, usedThisMonth: usedCredits(s, now), problem: null });
