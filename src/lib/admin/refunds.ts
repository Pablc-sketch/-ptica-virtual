import type { RefundOutcome } from "./refund-bridge";
export type Payment = { id: string; amountClp: number; refundedClp: number };
export type Refund = { id: string; paymentId: string; amountClp: number; reason: string; status: "solicitada" | "enviada" | "aprobada" | "rechazada" | "incierta"; at: string };
/** `ready` = se puede pedir la devolución desde aquí. */
export type OrderMoney = { ready: boolean; payments: Payment[]; refunds: Refund[] };
export const REFUND_LABEL: Record<Refund["status"], string> = { solicitada: "Enviándose", enviada: "En camino", aprobada: "Devuelta", rechazada: "Rechazada por Mercado Pago", incierta: "Sin confirmar" };
/** Lo que queda por devolver de un pago. Cuenta también lo pedido y no confirmado, para no devolver dos veces. */
export function refundable(p: Payment, refunds: Refund[]): number {
  const asked = refunds.filter((r) => r.paymentId === p.id && r.status !== "rechazada").reduce((a, r) => a + r.amountClp, 0);
  return Math.max(0, p.amountClp - Math.max(p.refundedClp, asked));
}
export const REFUND_ERROR: Record<Extract<RefundOutcome, { ok: false }>["reason"], string> = {
  not_admin: "Solo un administrador puede devolver dinero.", invalid: "Revisa el monto y el motivo.", too_high: "Es más de lo que queda por devolver de este pago.",
  refused: "Mercado Pago rechazó la devolución. Revisa el saldo de la cuenta.", uncertain: "Mercado Pago no confirmó. Aprieta otra vez: el mismo intento no devuelve dos veces.", unavailable: "No se pudo conectar con Mercado Pago. No se devolvió nada.",
};
