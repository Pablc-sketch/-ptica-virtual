import { feeFor } from "./analytics";
import type { DemoState } from "./demo-state";
import { type Alert, type AlertKind, type Cash, type CashRow, ivaIn, type LentiaJob } from "./reconcile";

/** Cuadre inventado a partir de los pedidos de ejemplo, con un caso de cada problema frecuente para poder probar la pantalla. */
export function demoCash(s: Pick<DemoState, "orders" | "refunds" | "settings" | "closed" | "retried">): Cash {
  const paid = s.orders.filter((o) => o.paidAt).sort((a, b) => b.paidAt!.localeCompare(a.paidAt!));
  const twice = paid[2]?.id, stuck = paid[4]?.id, waiting = paid[0]?.id, reject = paid[4] ? "No existe el marco en el inventario de Lentia" : null;
  const rows = paid.map((o): CashRow => {
    const back = s.refunds.filter((r) => r.orderId === o.id && r.status === "aprobada").reduce((a, r) => a + r.amountClp, 0), fee = feeFor(o.totalClp, 380);
    const retried = o.id === stuck && s.retried.has(1), times = o.id === twice ? 2 : 1;
    return { orderId: o.id, paidAt: o.paidAt!, status: o.status, totalClp: o.totalClp, ivaClp: ivaIn(o.totalClp), chargedClp: o.totalClp * times, refundedClp: back, orderRefundedClp: o.refundedClp ?? 0, feeClp: fee * times, netClp: (o.totalClp - fee) * times,
      lentia: o.id === stuck ? (retried ? "pendiente" : "revisar") : o.id === waiting ? "pendiente" : "hecho", folio: o.id === stuck || o.id === waiting ? null : `EJ-${o.id.slice(-4)}` };
  });
  const alerts: Alert[] = [], add = (id: number, orderId: string | undefined, kind: AlertKind, detail: string, at?: string | null) => {
    if (orderId) alerts.push({ id, orderId, kind, detail, at: at ?? paid.find((o) => o.id === orderId)!.paidAt!, resolvedAt: s.closed.has(id) ? new Date(s.closed.get(id)!).toISOString() : null, resolvedBy: s.closed.has(id) ? "Administrador de ejemplo" : null });
  };
  add(1, twice, "pago_duplicado", "Llegó un segundo pago de ejemplo por el mismo pedido.");
  add(2, stuck, "lentia", `Lentia no aceptó la venta: ${reject}`);
  paid.filter((o) => o.stockResult === "faltante").forEach((o, i) => add(100 + i, o.id, "sin_stock", `Se pagó ${o.productName} y ya no quedaba.`));
  s.refunds.forEach((r, i) => { const o = paid.find((x) => x.id === r.orderId); if (o && o.status !== "cancelled") add(200 + i, r.orderId, "ajustar_en_lentia", "Se devolvió una parte del pedido.", r.at); });
  const queue: LentiaJob[] = [];
  if (stuck) queue.push({ id: 1, orderId: stuck, kind: "venta", status: s.retried.has(1) ? "pendiente" : "revisar", attempts: s.retried.has(1) ? 0 : 5, error: reject, nextAt: paid[4].paidAt! });
  if (waiting) queue.push({ id: 2, orderId: waiting, kind: "venta", status: "pendiente", attempts: 0, error: null, nextAt: paid[0].paidAt! });
  return { ready: true, rows, alerts, queue };
}
