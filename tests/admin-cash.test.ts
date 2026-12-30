import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { apply, buildState } from "@/lib/admin/demo-state";
import { demoCash } from "@/lib/admin/demo-cash";
import { ALERTS, alertText, cashTotals, ivaIn, sortAlerts, verdict, type Alert, type CashRow } from "@/lib/admin/reconcile";
import { canOpen } from "@/lib/admin/roles";

const row = (x: Partial<CashRow> = {}): CashRow => ({ orderId: "a", paidAt: "2026-12-30T12:00:00Z", status: "paid", totalClp: 38_000, ivaClp: 6_067, chargedClp: 38_000, refundedClp: 0, orderRefundedClp: 0, feeClp: 1_444, netClp: 36_556, lentia: "hecho", folio: "1", ...x });
const now = new Date("2026-12-30T15:20:00Z");

describe("cuadre", () => {
  it("cuadra solo si tienda, Mercado Pago y Lentia dicen lo mismo", () => {
    expect(verdict(row()).state).toBe("cuadra");
    expect(verdict(row({ lentia: "pendiente" })).state).toBe("espera");
    expect(verdict(row({ lentia: null })).state).toBe("espera");
    expect(verdict(row({ lentia: "revisar" })).state).toBe("descuadra");
    expect(verdict(row({ chargedClp: 37_990 })).state).toBe("descuadra");
    expect(verdict(row({ chargedClp: 0 })).reasons[0]).toContain("Ningún pago aprobado");
  });
  it("una diferencia de dinero manda sobre la espera de Lentia", () => {
    const v = verdict(row({ lentia: null, refundedClp: 5_000 }));
    expect(v.state).toBe("descuadra");
    expect(v.reasons).toHaveLength(1);
    expect(v.reasons[0]).toContain("Faltan $5.000");
  });
  it("un pago doble no cuadra hasta devolver el segundo", () => {
    expect(verdict(row({ chargedClp: 76_000 })).reasons[0]).toContain("Quedaron $38.000 de más");
    expect(verdict(row({ chargedClp: 76_000, refundedClp: 38_000 })).state).toBe("cuadra");
    expect(verdict(row({ chargedClp: 76_000, refundedClp: 43_000, orderRefundedClp: 5_000 })).state).toBe("cuadra");
  });
  it("devolver todo cuadra; cancelar sin devolver, no", () => {
    expect(verdict(row({ status: "cancelled", refundedClp: 38_000, orderRefundedClp: 38_000 }))).toEqual({ state: "cuadra", reasons: ["Devuelto completo"] });
    expect(verdict(row({ status: "cancelled" })).state).toBe("descuadra");
  });
  it("suma cobrado, devuelto e IVA, y no trata una comisión desconocida como cero", () => {
    const t = cashTotals([row(), row({ refundedClp: 5_000, orderRefundedClp: 5_000 }), row({ feeClp: null, lentia: null })]);
    expect(t).toMatchObject({ orders: 3, charged: 114_000, refunded: 5_000, kept: 109_000, fee: 2_888, feeUnknown: 1, ok: 2, waiting: 1, wrong: 0 });
    expect(t.iva).toBe(ivaIn(38_000) + ivaIn(33_000) + ivaIn(38_000));
    expect(ivaIn(38_000)).toBe(6_067); // 38.000 − 31.933
    expect(ivaIn(11_900)).toBe(1_900);
    expect(ivaIn(0)).toBe(0);
  });
  it("ordena los avisos por urgencia y después por antigüedad", () => {
    const a = (id: number, kind: Alert["kind"], at: string): Alert => ({ id, orderId: "a", kind, detail: null, at, resolvedAt: null, resolvedBy: null });
    expect(sortAlerts([a(1, "lentia", "2"), a(2, "contracargo", "3"), a(3, "lentia", "1")]).map((x) => x.id)).toEqual([2, 3, 1]);
    for (const k of Object.values(ALERTS)) expect(k.todo.length).toBeGreaterThan(10);
  });
  it("ventas no abre el cuadre", () => { expect(canOpen("ventas", "/admin/cuadre")).toBe(false); expect(canOpen("admin", "/admin/cuadre")).toBe(true); });
});
describe("cuadre de ejemplo", () => {
  it("cerrar un aviso y repetir un envío quedan guardados y no se inventan otros", () => {
    const s = buildState([], now), before = demoCash(s), open = (c = demoCash(s)) => c.alerts.filter((a) => !a.resolvedAt).length;
    const wrong = before.rows.filter((r) => verdict(r).state === "descuadra");
    expect(wrong).toHaveLength(2); // el pago doble y la venta que Lentia rechazó
    expect(wrong.map((r) => r.orderId).sort()).toEqual(before.alerts.filter((a) => a.kind !== "sin_stock").map((a) => a.orderId).sort());
    const n = open();
    apply(s, { a: "alert", id: 1, t: now.getTime() }, now); expect(open()).toBe(n - 1);
    apply(s, { a: "retry", id: 1 }, now);
    expect(demoCash(s).queue.find((j) => j.id === 1)?.status).toBe("pendiente");
    expect(() => apply(s, { a: "retry", id: 1 }, now)).toThrow("not_found");
    expect(() => apply(s, { a: "alert", id: 999, t: 0 }, now)).toThrow("not_found");
  });
  it("una devolución parcial cuadra en los dos lados y deja un aviso para Lentia", () => {
    const s = buildState([], now), o = s.orders.find((x) => x.status === "delivered")!;
    apply(s, { a: "refund", id: "r1", o: o.id, m: 5_000, r: "Demora", t: now.getTime() }, now);
    const c = demoCash(s), r = c.rows.find((x) => x.orderId === o.id)!;
    expect([r.refundedClp, r.orderRefundedClp]).toEqual([5_000, 5_000]);
    expect(c.alerts.some((a) => a.orderId === o.id && a.kind === "ajustar_en_lentia")).toBe(true);
  });
});

describe("avisos y base de datos", () => {
  it("hay un texto para cada tipo de aviso que la base puede crear, y uno de respaldo", () => {
    const sql = readFileSync("supabase/pendientes/04_compras_y_pagos.sql", "utf8"), kinds = [...sql.slice(sql.indexOf("create table public.store_alerts")).match(/kind in \(([^)]+)\)/)![1].matchAll(/'(\w+)'/g)].map((m) => m[1]);
    expect(kinds.length).toBeGreaterThan(9);
    expect(kinds.sort()).toEqual(Object.keys(ALERTS).sort());
    expect(alertText("algo_nuevo").title).toBe("Aviso nuevo");
  });
});
