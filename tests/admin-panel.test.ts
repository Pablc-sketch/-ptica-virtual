import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { analyse, customers, feeFor, orderMargin, series, totalCost, totals } from "@/lib/admin/analytics";
import { addDays, dayKey, rangeFor } from "@/lib/admin/dates";
import { demoMode } from "@/lib/admin/demo-mode";
import * as seed from "@/lib/admin/demo-seed";
import { apply, buildState, decodeActions, encodeActions, usedCredits, type DemoAction } from "@/lib/admin/demo-state";
import { waitsStock } from "@/lib/admin/order-rx";
import { canMove, isSale, ORDER_STATUSES } from "@/lib/admin/order-status";
import { LENS_EXTRA, marginFor } from "@/lib/admin/pricing";
import { csvCell, matchesOrder } from "@/lib/admin/search";
import { levelOf, parseVariantKey, stockRows } from "@/lib/admin/stock";
import type { Order } from "@/lib/admin/types";

const NOW = new Date("2026-12-29T22:00:00Z");
const sql = readFileSync("supabase/pendientes/03_panel_administracion.sql", "utf8");
const order = (v: Partial<Order>): Order => ({ ...seed.orders(NOW)[5], quantity: 1, status: "paid", paidAt: "2026-12-20T15:00:00Z", createdAt: "2026-12-20T14:50:00Z", shippedAt: null, deliveredAt: null, totalClp: 38_000, costs: { frame: 5500, lens: 4000, packaging: 500, shipping: 4600, fee: 1444 }, ...v });

describe("modo de ejemplo", () => {
  it("nunca se enciende en producción", () => {
    expect(demoMode({ VERCEL: "1", VERCEL_ENV: "production", ADMIN_DEMO: "1" })).toBe(false);
    expect(demoMode({ VERCEL: "1", ADMIN_DEMO: "1" })).toBe(false);
    expect(demoMode({})).toBe(false);
  });
  it("siempre está encendido en la vista previa", () => expect(demoMode({ VERCEL: "1", VERCEL_ENV: "preview" })).toBe(true));
  it("no importa la base ni Meshy", () => {
    for (const f of ["data-demo", "demo-state", "demo-seed"]) expect(readFileSync(`src/lib/admin/${f}.ts`, "utf8")).not.toMatch(/from "[^"]*(supabase|meshy|lib\/auth)[^"]*"/);
  });
});

describe("reglas iguales a la base", () => {
  it("cambios de estado", () => {
    const body = sql.slice(sql.indexOf("store_order_can_move(p_from"), sql.indexOf("-- Historial, costos y stock siguen"));
    const pairs = new Set([...body.matchAll(/\('(\w+)', '(\w+)'\)/g)].map((m) => `${m[1]}>${m[2]}`));
    for (const a of ORDER_STATUSES) for (const b of ORDER_STATUSES) expect(canMove(a, b), `${a}>${b}`).toBe(pairs.has(`${a}>${b}`));
    expect(pairs.size).toBe(13);
  });
  it("recargo de cristales", () => {
    const place = readFileSync("supabase/migrations/20261023052852_compras_sin_cuenta_fix_color.sql", "utf8");
    expect(place).toContain(`when 'antirreflejo' then ${LENS_EXTRA.antirreflejo} when 'filtro-azul' then ${LENS_EXTRA["filtro-azul"]} else 0`);
  });
});

describe("plata", () => {
  it("margen de un pedido", () => {
    expect(feeFor(38_000, 380)).toBe(1444);
    expect(totalCost(order({}).costs)).toBe(16_044);
    expect(orderMargin(order({}))).toBe(21_956);
  });
  it("un costo que falta no se cuenta como cero", () => {
    const o = order({ costs: { frame: null, lens: 4000, packaging: 500, shipping: 4600, fee: 1444 } });
    expect(orderMargin(o)).toBeNull();
    expect(totals([o, order({})])).toMatchObject({ sales: 76_000, orders: 2, average: 38_000, margin: 21_956, costed: 1, uncosted: 1 });
    expect(totals([o, order({})]).marginPct).toBeCloseTo(21_956 / 38_000, 10);
  });
  it("sin ventas no inventa promedios", () => expect(totals([])).toEqual({ sales: 0, orders: 0, units: 0, average: null, margin: null, marginPct: null, costed: 0, uncosted: 0 }));
  it("margen por marco coincide con el del pedido", () => {
    const s = { ...seed.SETTINGS, lensAntirreflejo: 4000, packaging: 500, shipping: 4600, feeBp: 380 };
    expect(marginFor({ pairPriceClp: 28_000, frameCostClp: 5500 }, "antirreflejo", s)).toBe(21_956);
    expect(marginFor({ pairPriceClp: 28_000, frameCostClp: null }, "basico", s)).toBeNull();
    expect(marginFor({ pairPriceClp: 28_000, frameCostClp: 5500 }, null, { ...s, lensBasico: null })).toBe(28_000 - 5500 - 500 - 4600 - 1064);
  });
});

describe("fechas de Chile", () => {
  it("una venta a las 23:30 cuenta ese día, no el siguiente", () => {
    expect(dayKey("2026-12-29T02:30:00Z")).toBe("2026-12-28"); // verano, UTC-3
    expect(dayKey("2026-07-10T03:30:00Z")).toBe("2026-07-09"); // invierno, UTC-4
  });
  it("períodos seguidos y del mismo largo", () => {
    const r = rangeFor("30", NOW);
    expect(r).toMatchObject({ from: "2026-11-30", to: "2026-12-29", prevFrom: "2026-10-31", prevTo: "2026-11-29" });
    expect(rangeFor("cualquiera", NOW).key).toBe("30");
    expect(addDays("2027-02-28", 1)).toBe("2027-03-01");
  });
});

describe("análisis", () => {
  const all = seed.orders(NOW);
  it.each(["7", "30", "90", "365"])("el gráfico de %s días suma lo mismo que el total", (k) => {
    const r = rangeFor(k, NOW), a = analyse(all, r);
    const sum = (f: "sales" | "orders" | "margin") => a.series.reduce((x, b) => x + (b[f] ?? 0), 0);
    expect(sum("sales")).toBe(a.now.sales); expect(sum("orders")).toBe(a.now.orders); expect(sum("margin")).toBe(a.now.margin ?? 0);
    expect(a.series.reduce((x, b) => x + b.uncosted, 0)).toBe(a.now.uncosted);
    expect(a.frames.reduce((x, f) => x + f.sales, 0)).toBe(a.now.sales);
    expect(a.lenses.reduce((x, f) => x + f.units, 0)).toBe(a.now.units);
    expect(a.statuses.reduce((x, s) => x + s.count, 0)).toBe(a.created);
    // Cuenta aparte, hecha a mano sobre los datos.
    const own = all.filter((o) => isSale(o.status) && dayKey(o.paidAt!) >= r.from && dayKey(o.paidAt!) <= r.to);
    expect(a.now.sales).toBe(own.reduce((x, o) => x + o.unitClp * o.quantity, 0));
  });
  it("cancelados y rechazados no suman", () => {
    const r = rangeFor("30", NOW);
    expect(analyse([order({}), order({ status: "cancelled" }), order({ status: "rejected", paidAt: null })], r).now.orders).toBe(1);
  });
  it("no compara contra un período vacío", () => {
    expect(analyse([order({ paidAt: "2026-12-28T15:00:00Z" })], rangeFor("7", NOW)).hasBefore).toBe(false);
    expect(analyse([order({})], rangeFor("7", NOW)).hasBefore).toBe(true);
  });
  it("tramos: 30 días, 13 semanas, 12 o 13 meses", () => {
    expect(series([], rangeFor("30", NOW))).toHaveLength(30);
    expect(series([], rangeFor("90", NOW))).toHaveLength(13);
    expect(series([], rangeFor("365", NOW)).length).toBe(13);
  });
  it("clientes: agrupa por correo y suma solo lo pagado", () => {
    const c = customers([order({ buyerEmail: "A@example.com" }), order({ buyerEmail: "a@example.com ", totalClp: 28_000 }), order({ buyerEmail: "a@example.com", status: "cancelled" })]);
    expect(c).toHaveLength(1); expect(c[0]).toMatchObject({ orders: 2, spent: 66_000 });
  });
});

describe("stock", () => {
  it("niveles", () => {
    expect([levelOf(null), levelOf({ onHand: 0, minStock: 0 }), levelOf({ onHand: 2, minStock: 2 }), levelOf({ onHand: 3, minStock: 2 })]).toEqual(["sin_control", "quiebre", "bajo", "ok"]);
  });
  it("una fila por color, y una para el marco sin colores", () => {
    const rows = stockRows(seed.products(), seed.stock());
    expect(rows).toHaveLength(seed.FRAMES.reduce((a, f) => a + Math.max(1, f[3].length), 0));
    expect(rows[0].level).toBe("quiebre");
    for (const r of rows) expect(parseVariantKey(r.key)).toEqual({ productId: r.product.id, variantId: r.variant?.id ?? null });
    expect(parseVariantKey("x:y")).toBeNull();
  });
  it("el historial de ejemplo cuadra con cada saldo", () => {
    const s = buildState([], NOW);
    for (const i of s.stock) {
      const m = s.movements.filter((x) => x.itemId === i.id);
      expect(m.reduce((a, x) => a + x.delta, 0)).toBe(i.onHand);
      if (m.length) expect(m[m.length - 1].balance).toBe(i.onHand);
    }
  });
});

describe("acciones en la versión de prueba", () => {
  const t = NOW.getTime();
  it("un marco sin stock cargado no se puede cobrar hasta confirmarlo", () => {
    const s = buildState([], NOW), o = s.orders.find(waitsStock)!, t = NOW.getTime();
    expect(o.status).toBe("pending_payment"); expect(s.stock.some((i) => i.productId === o.productId && i.variantId === o.variantId)).toBe(false);
    expect(() => apply(s, { a: "order", id: o.id, to: "paid", note: "Transferencia", t }, NOW)).toThrow("stock_pending");
    apply(s, { a: "marco", id: o.id }, NOW); expect(waitsStock(o)).toBe(false); expect(() => apply(s, { a: "marco", id: o.id }, NOW)).toThrow("status_conflict");
    apply(s, { a: "order", id: o.id, to: "paid", note: "Transferencia", t }, NOW); expect(o.status).toBe("paid");
  });
  it("vender descuenta, cancelar devuelve", () => {
    const s = buildState([], NOW), item = s.stock.find((i) => i.onHand > 1)!, o = s.orders.find((x) => x.status === "pending_payment")!;
    Object.assign(o, { productId: item.productId, variantId: item.variantId, quantity: 1 });
    const before = item.onHand;
    apply(s, { a: "order", id: o.id, to: "paid", note: "Transferencia", t }, NOW);
    expect(item.onHand).toBe(before - 1); expect(o.stockResult).toBe("descontado");
    apply(s, { a: "order", id: o.id, to: "cancelled", note: "Se arrepintió", t }, NOW);
    expect(item.onHand).toBe(before); expect(o.stockResult).toBe("devuelto");
  });
  it("rechaza lo mismo que la base", () => {
    const s = buildState([], NOW), o = s.orders.find((x) => x.status === "paid")!, item = s.stock[0];
    expect(() => apply(s, { a: "order", id: o.id, to: "delivered", t }, NOW)).toThrow("invalid_transition");
    expect(() => apply(s, { a: "order", id: o.id, to: "shipped", t }, NOW)).toThrow("carrier_required");
    expect(() => apply(s, { a: "order", id: o.id, to: "cancelled", t }, NOW)).toThrow("note_required");
    expect(() => apply(s, { a: "stock", p: item.productId, v: item.variantId, kind: "salida", q: 999, r: "x", t, id: "z" }, NOW)).toThrow("not_enough_stock");
  });
  it("modelo 3D: se envía una vez, avanza y respeta el tope", () => {
    const p = seed.productId(0), o = { texture: "4k", ultra: true } as const, job = (id: string): DemoAction => ({ a: "job", id, p, n: 3, o, l: "propia", t });
    const at = (ms: number) => new Date(t + ms);
    const sent: DemoAction[] = [job("a"), { a: "send", id: "a", t }];
    expect(buildState(sent, at(1000)).jobs[0]).toMatchObject({ status: "generando", consumedCredits: 35 });
    const s = buildState(sent, at(60_000));
    expect(s.jobs[0]).toMatchObject({ status: "revision", progress: 100 });
    expect(() => apply(s, { a: "send", id: "a", t }, at(60_000))).toThrow("already_sent");
    expect(usedCredits(s, at(60_000))).toBe(35);
    apply(s, job("b"), NOW); apply(s, { a: "send", id: "b", t }, at(60_000));
    expect(usedCredits(s, at(60_000))).toBe(70);
    apply(s, job("c"), NOW);
    expect(() => apply(s, { a: "send", id: "c", t }, at(60_000))).toThrow("credit_cap");
    expect(s.products[0].model).toBeNull();
    apply(s, { a: "review", id: "a", ok: true }, NOW);
    expect(s.products[0].model?.verified).toBe(true);
  });
  it("la cookie cabe en el navegador y resiste basura", () => {
    const many: DemoAction[] = Array.from({ length: 80 }, (_, i) => ({ a: "stock", p: seed.productId(0), v: seed.variantId(0, 0), kind: "entrada", q: 1, t, id: `id-${i}` }));
    const raw = encodeActions(many);
    expect(raw.length).toBeLessThanOrEqual(3000);
    expect(decodeActions(raw).at(-1)).toEqual(many.at(-1));
    expect(decodeActions("%%%")).toEqual([]); expect(decodeActions(undefined)).toEqual([]);
  });
});

describe("búsqueda y planilla", () => {
  it("busca sin tildes por código, nombre o seguimiento", () => {
    const o = order({ buyerName: "Íñigo Pérez", tracking: "AB-123" });
    expect(matchesOrder(o, "inigo perez", "X1")).toBe(true); expect(matchesOrder(o, "ab-123", "X1")).toBe(true); expect(matchesOrder(o, "x1", "X1")).toBe(true); expect(matchesOrder(o, "nadie", "X1")).toBe(false);
  });
  it("no deja fórmulas ni rompe columnas", () => {
    expect(csvCell('=HIPERVINCULO("x")')).toBe(`"'=HIPERVINCULO(""x"")"`);
    expect(csvCell("Calle; 1")).toBe('"Calle; 1"'); expect(csvCell(-5)).toBe("-5"); expect(csvCell(null)).toBe("");
  });
});
