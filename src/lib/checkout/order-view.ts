import type { OrderView } from "./types";
import { clp } from "@/lib/format";

export type OrderSummary = { title: string; detail: string; canPay: boolean; canRefresh: boolean };
/** Qué se le dice a quien compró. El dinero manda: primero se mira el pago y después el despacho. */
export function describeOrder(o: Pick<OrderView, "status" | "payment_state" | "cancel_reason" | "total" | "refunded" | "shipping_method" | "needs_prescription" | "has_prescription" | "rx_state" | "stock_state" | "rx_message" | "total_before_rx">): OrderSummary {
  const say = (title: string, detail: string, canPay = false, canRefresh = false): OrderSummary => ({ title, detail, canPay, canRefresh });
  if (o.status === "cancelled") {
    if (o.payment_state === "devuelto") return say("Pedido cancelado y dinero devuelto", `Mercado Pago devolvió ${clp(o.refunded || o.total)} al medio con que pagaste. Tu banco puede demorar en mostrarlo.`);
    if (o.payment_state === "aprobado" || o.payment_state === "devuelto_parcial") return say("Pedido cancelado", "Recibimos tu pago y falta devolverte el dinero. Escríbenos si tienes dudas.");
    if (o.payment_state === "contracargo") return say("Pedido cancelado", "El banco revirtió el pago.");
    if (o.cancel_reason === "lentia_sin_stock") return say("El marco se agotó", "Cancelamos el pedido antes de cobrar. Puedes elegir otro marco.");
    if (o.cancel_reason === "expired") return say("Se venció el plazo para pagar", "El marco volvió a la venta y no se cobró nada. Si pagaste justo al final, actualiza el estado.", false, true);
    if (o.cancel_reason === "comprador") return say("Cancelaste este pedido", o.needs_prescription ? "No se cobró nada y borramos tu receta." : "No se cobró nada.");
    return say("Pedido cancelado", "No se hará ningún cobro por este pedido.");
  }
  if (o.status === "pending_payment" || o.status === "rejected") {
    const stock = o.stock_state === "por_confirmar";
    if (o.rx_state === "por_revisar") return say("Estamos revisando tu receta", `No se cobró nada. ${stock ? "También confirmamos que el marco esté. " : ""}Te escribimos por WhatsApp con el precio y también lo verás aquí. Si no te acomoda, no pagas.`);
    if (o.rx_state === "otra") return say("Necesitamos otra receta", `${o.rx_message ?? "La anterior no se pudo leer."} No se cobró nada.`);
    if (stock) return say("Estamos confirmando tu marco", "No se cobró nada. Revisamos que esté en la óptica y te escribimos por WhatsApp. Recién ahí puedes pagar, aquí mismo.");
    if (o.payment_state === "pendiente") return say("Tu pago está en revisión", "Mercado Pago aún no lo confirma. Guardamos tu marco mientras tanto; no pagues de nuevo.", false, true);
    if (o.status === "rejected") return say("El pago no se completó", "No se cobró nada. Puedes intentarlo de nuevo con el mismo medio u otro.", true, true);
    if (o.rx_state === "confirmada") return say("Tu receta está lista", o.total_before_rx !== null && o.total_before_rx !== o.total ? `Con tu graduación el total es ${clp(o.total)}. Antes era ${clp(o.total_before_rx)}. Paga solo si estás de acuerdo.` : `El precio se mantiene: ${clp(o.total)}. Ya puedes pagar.`, true, true);
    if (o.stock_state === "confirmado") return say("Tu marco está", `Ya puedes pagar ${clp(o.total)}. Es del primero que pague, así que no lo dejes para después.`, true, true);
    return say("Falta el pago", "Tu pedido está guardado. Si ya pagaste, actualiza el estado.", true, true);
  }
  const partial = o.payment_state === "devuelto_parcial" ? ` Te devolvimos ${clp(o.refunded)}.` : "";
  if (o.status === "delivered") return say("Pedido entregado", `Gracias por tu compra.${partial}`);
  if (o.status === "shipped") return say(o.shipping_method === "retiro" ? "Listo para retirar" : "Tu pedido va en camino", (o.shipping_method === "retiro" ? "Te escribimos para coordinar el retiro." : "Sigue el envío con los datos de abajo.") + partial);
  if (o.status === "ordered") return say("Estamos preparando tus lentes", `Te avisaremos cuando estén listos.${partial}`);
  return say("Pago recibido", (o.needs_prescription && !o.has_prescription ? "Ya no tenemos tu receta. Mándala de nuevo para fabricar tus cristales." : "Ya estamos trabajando en tu pedido.") + partial);
}
/** Paso actual del recorrido, de 0 a 3. */
export const orderStep = (o: Pick<OrderView, "status">) => ({ pending_payment: -1, rejected: -1, cancelled: -1, paid: 0, ordered: 1, shipped: 2, delivered: 3 })[o.status];
