import type { OrderView } from "./types";
import { clp } from "@/lib/format";

export type OrderSummary = { title: string; detail: string; canPay: boolean; canRefresh: boolean };
/** Qué se le dice a quien compró. El dinero manda: primero se mira el pago y después el despacho. */
export function describeOrder(o: Pick<OrderView, "status" | "payment_state" | "cancel_reason" | "total" | "refunded" | "shipping_method" | "needs_prescription" | "has_prescription">): OrderSummary {
  const say = (title: string, detail: string, canPay = false, canRefresh = false): OrderSummary => ({ title, detail, canPay, canRefresh });
  if (o.status === "cancelled") {
    if (o.payment_state === "devuelto") return say("Pedido cancelado y dinero devuelto", `Mercado Pago devolvió ${clp(o.refunded || o.total)} al medio con que pagaste. Tu banco puede demorar en mostrarlo.`);
    if (o.payment_state === "aprobado" || o.payment_state === "devuelto_parcial") return say("Pedido cancelado", "Recibimos tu pago y falta devolverte el dinero. Escríbenos si tienes dudas.");
    if (o.payment_state === "contracargo") return say("Pedido cancelado", "El banco revirtió el pago.");
    if (o.cancel_reason === "lentia_sin_stock") return say("El marco se agotó", "Cancelamos el pedido antes de cobrar. Puedes elegir otro marco.");
    if (o.cancel_reason === "expired") return say("Se venció el plazo para pagar", "El marco volvió a la venta y no se cobró nada. Si pagaste justo al final, actualiza el estado.", false, true);
    return say("Pedido cancelado", "No se hará ningún cobro por este pedido.");
  }
  if (o.status === "pending_payment" || o.status === "rejected") {
    if (o.payment_state === "pendiente") return say("Tu pago está en revisión", "Mercado Pago aún no lo confirma. Guardamos tu marco mientras tanto; no pagues de nuevo.", false, true);
    if (o.status === "rejected") return say("El pago no se completó", "No se cobró nada. Puedes intentarlo de nuevo con el mismo medio u otro.", true, true);
    return say("Falta el pago", "Tu pedido está guardado. Si ya pagaste, actualiza el estado.", true, true);
  }
  const partial = o.payment_state === "devuelto_parcial" ? ` Te devolvimos ${clp(o.refunded)}.` : "";
  if (o.status === "delivered") return say("Pedido entregado", `Gracias por tu compra.${partial}`);
  if (o.status === "shipped") return say(o.shipping_method === "retiro" ? "Listo para retirar" : "Tu pedido va en camino", (o.shipping_method === "retiro" ? "Te escribimos para coordinar el retiro." : "Sigue el envío con los datos de abajo.") + partial);
  if (o.status === "ordered") return say("Estamos preparando tus lentes", `Te avisaremos cuando estén listos.${partial}`);
  return say("Pago recibido", (o.needs_prescription && !o.has_prescription ? "Ahora necesitamos tu receta para fabricar tus cristales." : "Ya estamos trabajando en tu pedido.") + partial);
}
/** Paso actual del recorrido, de 0 a 3. */
export const orderStep = (o: Pick<OrderView, "status">) => ({ pending_payment: -1, rejected: -1, cancelled: -1, paid: 0, ordered: 1, shipped: 2, delivered: 3 })[o.status];
