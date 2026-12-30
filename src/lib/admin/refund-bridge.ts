// Punto único de unión con la compra. En esta rama no existe refundOrder(): al integrar, esta línea pasa a ser
//   export { refundOrder } from "@/lib/checkout/refunds";
// Mientras sea null, el panel no ofrece el botón y dice dónde se hace la devolución.
export type RefundOutcome = { ok: true; status: "aprobada" | "enviada" } | { ok: false; reason: "not_admin" | "invalid" | "too_high" | "refused" | "uncertain" | "unavailable" };
export type RefundOrder = (i: { id: string; orderId: string; paymentId: string; amountClp: number; reason: string }) => Promise<RefundOutcome>;
export const refundOrder = null as RefundOrder | null;
