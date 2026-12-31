export const ORDER_STATUSES = ["pending_payment", "rejected", "paid", "ordered", "shipped", "delivered", "cancelled"] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const STATUS_LABEL: Record<OrderStatus, string> = {
  pending_payment: "Pago pendiente", rejected: "Pago rechazado", paid: "Pagado", ordered: "Pedido a importadora",
  shipped: "Despachado", delivered: "Entregado", cancelled: "Cancelado",
};
/** Lo que se le dice a quien opera el panel sobre el paso que viene. */
export const NEXT_STEP: Record<OrderStatus, string> = {
  pending_payment: "Esperar el pago o cancelar", rejected: "Contactar o cancelar", paid: "Pedir el marco o despachar",
  ordered: "Despachar cuando llegue", shipped: "Confirmar la entrega", delivered: "Listo", cancelled: "Cerrado",
};

// Misma tabla que store_order_can_move() en supabase/pendientes/03_panel_administracion.sql (tests/admin-order-status.test.ts las compara).
const MOVES: Record<OrderStatus, OrderStatus[]> = {
  pending_payment: ["paid", "cancelled"],
  rejected: ["paid", "cancelled"],
  paid: ["ordered", "shipped", "cancelled"],
  ordered: ["shipped", "paid", "cancelled"],
  shipped: ["delivered", "ordered"],
  delivered: ["shipped"],
  cancelled: [],
};
export const allowedMoves = (from: OrderStatus): readonly OrderStatus[] => MOVES[from];
/** Lo que puede hacer ventas: preparar y despachar. Misma lista que admin_move_order() en la migración 03. */
const STAFF = new Set(["paid>ordered", "paid>shipped", "ordered>shipped", "shipped>delivered"]);
export const staffMoves = (from: OrderStatus): readonly OrderStatus[] => MOVES[from].filter((to) => STAFF.has(`${from}>${to}`));
export const canMove = (from: OrderStatus, to: OrderStatus) => MOVES[from].includes(to);
export const isOrderStatus = (v: unknown): v is OrderStatus => ORDER_STATUSES.includes(v as OrderStatus);

const BACK = new Set(["ordered>paid", "shipped>ordered", "delivered>shipped"]);
export const isCorrection = (from: OrderStatus, to: OrderStatus) => BACK.has(`${from}>${to}`);
export const needsNote = (from: OrderStatus, to: OrderStatus) => to === "paid" || to === "cancelled" || isCorrection(from, to);

export function moveLabel(from: OrderStatus, to: OrderStatus): string {
  if (isCorrection(from, to)) return `Corregir: volver a ${STATUS_LABEL[to].toLowerCase()}`;
  return { paid: "Marcar pagado a mano", ordered: "Marcar pedido a importadora", shipped: "Despachar", delivered: "Confirmar entrega", cancelled: "Cancelar pedido", pending_payment: "", rejected: "" }[to];
}

/** Pedidos cobrados: cuentan como venta. */
export const isSale = (s: OrderStatus) => s === "paid" || s === "ordered" || s === "shipped" || s === "delivered";
export const isOpen = (s: OrderStatus) => s === "paid" || s === "ordered" || s === "shipped";
export const CARRIERS = ["Starken", "Chilexpress", "Blue Express", "Correos de Chile", "Entrega en persona"] as const;
