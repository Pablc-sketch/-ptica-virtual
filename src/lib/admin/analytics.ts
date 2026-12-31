import { addDays, dayKey, daysBetween, monthName, shortDay, type Range } from "./dates";
import { isSale, ORDER_STATUSES, type OrderStatus } from "./order-status";
import type { LensOption, Order, OrderCosts } from "./types";

/** Suma de costos, o null si falta alguno: un costo desconocido nunca se trata como cero. */
export function totalCost(c: OrderCosts): number | null {
  const v = [c.frame, c.lens, c.packaging, c.shipping, c.fee];
  return v.some((x) => x === null) ? null : (v as number[]).reduce((a, b) => a + b, 0);
}
/** Lo que queda de la venta después de devoluciones. */
export const netSale = (o: Pick<Order, "totalClp" | "refundedClp">) => o.totalClp - (o.refundedClp ?? 0);
export function orderMargin(o: Pick<Order, "totalClp" | "refundedClp" | "costs">): number | null {
  const cost = totalCost(o.costs);
  return cost === null ? null : netSale(o) - cost;
}
/** Comisión redondeada igual que la base: 380 centésimas de punto = 3,80 %. */
export const feeFor = (totalClp: number, bp: number) => Math.round((totalClp * bp) / 10_000);

/** Día en que se cobró. Los pedidos sin pago se ubican por su fecha de creación. */
export const saleDay = (o: Pick<Order, "paidAt" | "createdAt">) => dayKey(o.paidAt ?? o.createdAt);
const within = (day: string, from: string, to: string) => day >= from && day <= to;

export type Totals = {
  sales: number; orders: number; units: number; average: number | null;
  margin: number | null; marginPct: number | null; costed: number; uncosted: number;
};
export function totals(sales: Order[]): Totals {
  const revenue = sales.reduce((a, o) => a + netSale(o), 0);
  const withCost = sales.map((o) => ({ o, m: orderMargin(o) })).filter((x): x is { o: Order; m: number } => x.m !== null);
  const margin = withCost.length ? withCost.reduce((a, x) => a + x.m, 0) : null;
  const base = withCost.reduce((a, x) => a + netSale(x.o), 0);
  return {
    sales: revenue, orders: sales.length, units: sales.reduce((a, o) => a + o.quantity, 0),
    average: sales.length ? Math.round(revenue / sales.length) : null,
    margin, marginPct: margin !== null && base > 0 ? margin / base : null,
    costed: withCost.length, uncosted: sales.length - withCost.length,
  };
}

/** Variación contra el período anterior; null si no hay con qué comparar. */
export const change = (now: number | null, before: number | null) => (now === null || before === null || before === 0 ? null : (now - before) / before);

/** margin es null si ningún pedido del tramo tiene todos sus costos; uncosted dice cuántos quedaron fuera. */
export type Bucket = { key: string; label: string; sales: number; margin: number | null; orders: number; uncosted: number };
/** Por día hasta 31 días, por semana hasta 120, por mes si es más. La suma de los tramos es siempre el total del período. */
export function series(sales: Order[], range: Range): Bucket[] {
  const mode = range.days <= 31 ? "day" : range.days <= 120 ? "week" : "month";
  const bucketOf = (day: string) => (mode === "day" ? day : mode === "month" ? day.slice(0, 7) : addDays(range.from, Math.floor(daysBetween(range.from, day) / 7) * 7));
  const out = new Map<string, Bucket>();
  for (let d = range.from; d <= range.to; d = addDays(d, 1)) {
    const key = bucketOf(d);
    if (!out.has(key)) out.set(key, { key, label: mode === "month" ? monthName(key) : mode === "week" ? `Semana del ${shortDay(key)}` : shortDay(key), sales: 0, margin: null, orders: 0, uncosted: 0 });
  }
  for (const o of sales) {
    const b = out.get(bucketOf(saleDay(o)));
    if (!b) continue;
    const m = orderMargin(o);
    b.sales += netSale(o); b.orders += 1;
    if (m === null) b.uncosted += 1; else b.margin = (b.margin ?? 0) + m;
  }
  return [...out.values()];
}

export type Ranked = { key: string; label: string; units: number; sales: number; share: number };
function rank<T extends string>(sales: Order[], pick: (o: Order) => { key: T; label: string }): Ranked[] {
  const total = sales.reduce((a, o) => a + o.quantity, 0);
  const m = new Map<string, Ranked>();
  for (const o of sales) {
    const { key, label } = pick(o);
    const r = m.get(key) ?? { key, label, units: 0, sales: 0, share: 0 };
    r.units += o.quantity; r.sales += netSale(o);
    m.set(key, r);
  }
  return [...m.values()].map((r) => ({ ...r, share: total ? r.units / total : 0 })).sort((a, b) => b.units - a.units || b.sales - a.sales || a.label.localeCompare(b.label, "es"));
}
export const LENS_LABEL: Record<LensOption, string> = { basico: "Básico", antirreflejo: "Antirreflejo", "filtro-azul": "Filtro luz azul" };
export const lensLabel = (l: LensOption | null) => (l ? LENS_LABEL[l] : "Lente de sol");
export const topFrames = (s: Order[]) => rank(s, (o) => ({ key: o.productId, label: o.productName }));
export const lensMix = (s: Order[]) => rank(s, (o) => ({ key: o.lens ?? "sol", label: lensLabel(o.lens) }));
export const topComunas = (s: Order[]) => rank(s, (o) => ({ key: (o.shipTo.comuna ?? "Sin comuna").trim().toLowerCase(), label: o.shipTo.comuna?.trim() || "Sin comuna" }));

export type Analysis = {
  now: Totals; before: Totals; hasBefore: boolean; series: Bucket[]; frames: Ranked[]; lenses: Ranked[]; comunas: Ranked[];
  statuses: { status: OrderStatus; count: number }[]; created: number; paidOfCreated: number | null; daysToShip: number | null;
};
export function analyse(orders: Order[], range: Range): Analysis {
  const sold = orders.filter((o) => isSale(o.status));
  const cur = sold.filter((o) => within(saleDay(o), range.from, range.to));
  const prev = sold.filter((o) => within(saleDay(o), range.prevFrom, range.prevTo));
  const created = orders.filter((o) => within(dayKey(o.createdAt), range.from, range.to));
  const shipped = cur.filter((o) => o.shippedAt && o.paidAt).map((o) => daysBetween(dayKey(o.paidAt!), dayKey(o.shippedAt!)));
  return {
    now: totals(cur), before: totals(prev), hasBefore: prev.length > 0, series: series(cur, range),
    frames: topFrames(cur), lenses: lensMix(cur), comunas: topComunas(cur),
    statuses: ORDER_STATUSES.map((status) => ({ status, count: created.filter((o) => o.status === status).length })),
    created: created.length,
    paidOfCreated: created.length ? created.filter((o) => o.paidAt !== null).length / created.length : null,
    daysToShip: shipped.length ? Math.round((shipped.reduce((a, b) => a + b, 0) / shipped.length) * 10) / 10 : null,
  };
}

export type Customer = { email: string; name: string; phone: string; comuna: string; orders: number; spent: number; last: string; lastOrderId: string };
/** Clientes a partir de sus compras pagadas, agrupados por correo. */
export function customers(orders: Order[]): Customer[] {
  const m = new Map<string, Customer>();
  for (const o of [...orders].sort((a, b) => a.createdAt.localeCompare(b.createdAt))) {
    if (!isSale(o.status)) continue;
    const email = o.buyerEmail.trim().toLowerCase();
    const c = m.get(email) ?? { email, name: "", phone: "", comuna: "", orders: 0, spent: 0, last: "", lastOrderId: "" };
    c.name = o.buyerName; c.phone = o.buyerPhone; c.comuna = o.shipTo.comuna ?? ""; c.orders += 1; c.spent += netSale(o); c.last = o.paidAt ?? o.createdAt; c.lastOrderId = o.id;
    m.set(email, c);
  }
  return [...m.values()].sort((a, b) => b.last.localeCompare(a.last));
}
