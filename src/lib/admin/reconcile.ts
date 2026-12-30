import { clp } from "@/lib/format";
import type { OrderStatus } from "./order-status";

/** Un pedido pagado, mirado desde los tres lados: la tienda, Mercado Pago y Lentia. Montos en pesos enteros; null es "no se sabe", nunca cero. */
export type CashRow = {
  orderId: string; paidAt: string; status: OrderStatus; totalClp: number; ivaClp: number;
  /** Lo que Mercado Pago dice que cobró y devolvió. */
  chargedClp: number; refundedClp: number; feeClp: number | null; netClp: number | null;
  /** Lo que el pedido dice que se devolvió. */
  orderRefundedClp: number;
  lentia: LentiaStatus | null; folio: string | null;
};
export type LentiaStatus = "pendiente" | "hecho" | "revisar";
export type LentiaJob = { id: number; orderId: string; kind: "venta" | "devolucion" | "anulacion" | "liberar"; status: LentiaStatus; attempts: number; error: string | null; nextAt: string };
export type AlertKind = "monto_distinto" | "moneda_distinta" | "pago_de_prueba" | "pago_duplicado" | "pago_en_cancelado" | "sin_stock" | "contracargo" | "reclamo" | "lentia" | "ajustar_en_lentia" | "receta";
export type Alert = { id: number; orderId: string; kind: AlertKind; detail: string | null; at: string; resolvedAt: string | null; resolvedBy: string | null };
/** `ready` = la base ya tiene los pagos. Mientras no, la pantalla lo dice en vez de mostrar ceros. */
export type Cash = { ready: boolean; rows: CashRow[]; alerts: Alert[]; queue: LentiaJob[] };

/** Título y qué hacer. El orden es el de urgencia: primero lo que puede costar dinero. */
export const ALERTS: Record<AlertKind, { title: string; todo: string }> = {
  contracargo: { title: "El banco revirtió un pago", todo: "Junta el comprobante de despacho y responde el caso en Mercado Pago." },
  reclamo: { title: "Reclamo abierto", todo: "Respóndelo en Mercado Pago antes de que se cierre." },
  pago_duplicado: { title: "Pagaron dos veces", todo: "Devuelve el segundo pago desde el pedido." },
  pago_en_cancelado: { title: "Pagaron un pedido cancelado", todo: "Devuelve el pago desde el pedido, o retómalo con quien compró." },
  monto_distinto: { title: "El monto no calza", todo: "Compara el pago con el pedido antes de prepararlo." },
  moneda_distinta: { title: "Pago en otra moneda", todo: "Revísalo en Mercado Pago. No prepares el pedido todavía." },
  sin_stock: { title: "Se vendió sin stock", todo: "Pide el marco o devuelve el dinero." },
  receta: { title: "Pagado sin receta revisada", todo: "Revisa la receta en el pedido antes de fabricar." },
  ajustar_en_lentia: { title: "Ajustar en Lentia", todo: "Corrige el pedido en Lentia para que coincida con lo devuelto." },
  lentia: { title: "Lentia no lo aceptó", todo: "Revisa el motivo, corrígelo en Lentia y vuelve a enviarlo desde aquí." },
  pago_de_prueba: { title: "Pago de prueba", todo: "No es dinero real. No prepares el pedido." },
};
/** Un tipo de aviso nuevo en la base se muestra igual, aunque el panel todavía no lo conozca. */
export const alertText = (kind: string) => ALERTS[kind as AlertKind] ?? { title: "Aviso nuevo", todo: "Abre el pedido y revisa qué pasó." };
const URGENCY = Object.keys(ALERTS) as AlertKind[];
export const sortAlerts = (list: Alert[]) => [...list].sort((a, b) => URGENCY.indexOf(a.kind) - URGENCY.indexOf(b.kind) || a.at.localeCompare(b.at));
export const JOB_LABEL: Record<LentiaJob["kind"], string> = { venta: "Venta", devolucion: "Devolución", anulacion: "Anulación", liberar: "Liberar reserva" };

export type Verdict = { state: "cuadra" | "espera" | "descuadra"; reasons: string[] };
/** Cuadra solo si los tres lados dicen lo mismo. Si falta que Lentia responda, espera; cualquier diferencia de dinero descuadra. */
export function verdict(r: CashRow): Verdict {
  const wrong: string[] = [];
  // Un pago doble ya devuelto cuadra: lo que importa es que el dinero que quedó sea el que el pedido dice que debe quedar.
  const over = r.chargedClp - r.refundedClp - (r.totalClp - r.orderRefundedClp);
  if (!r.chargedClp) wrong.push(`Ningún pago aprobado cubre los ${clp(r.totalClp)}`);
  else if (over > 0) wrong.push(`Quedaron ${clp(over)} de más: se cobró ${clp(r.chargedClp)} y se devolvió ${clp(r.refundedClp)}`);
  else if (over < 0) wrong.push(`Faltan ${clp(-over)}: se cobró ${clp(r.chargedClp)}, se devolvió ${clp(r.refundedClp)} y el pedido suma ${clp(r.totalClp)}`);
  if (r.status === "cancelled" && !over && r.refundedClp < r.chargedClp) wrong.push(`Está cancelado y quedan ${clp(r.chargedClp - r.refundedClp)} sin devolver`);
  if (r.lentia === "revisar") wrong.push("Lentia no aceptó la venta");
  if (wrong.length) return { state: "descuadra", reasons: wrong };
  if (r.lentia !== "hecho") return { state: "espera", reasons: ["Falta que Lentia registre la venta"] };
  return { state: "cuadra", reasons: r.refundedClp ? [r.refundedClp === r.chargedClp ? "Devuelto completo" : `Con ${clp(r.refundedClp)} devueltos`] : [] };
}

export type CashTotals = { orders: number; charged: number; refunded: number; kept: number; iva: number; fee: number; feeUnknown: number; ok: number; waiting: number; wrong: number };
/** IVA incluido al 19 %, en pesos enteros. Igual que en la base. */
export const ivaIn = (total: number) => total - Math.round(total / 1.19);
export function cashTotals(rows: CashRow[]): CashTotals {
  const t: CashTotals = { orders: rows.length, charged: 0, refunded: 0, kept: 0, iva: 0, fee: 0, feeUnknown: 0, ok: 0, waiting: 0, wrong: 0 };
  for (const r of rows) {
    t.charged += r.chargedClp; t.refunded += r.refundedClp; t.iva += ivaIn(r.chargedClp - r.refundedClp);
    if (r.feeClp === null) t.feeUnknown++; else t.fee += r.feeClp;
    const v = verdict(r).state; if (v === "cuadra") t.ok++; else if (v === "espera") t.waiting++; else t.wrong++;
  }
  t.kept = t.charged - t.refunded;
  return t;
}
