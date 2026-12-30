export type LensTreatment = "basico" | "antirreflejo" | "filtro-azul";
export type LensChoice =
  | { kind: "sol" }
  | { kind: "sin_aumento"; treatment: "filtro-azul" }
  | { kind: "receta"; use: "lejos" | "cerca"; treatment: LensTreatment; prescription: "subir_despues" | "en_cuenta" };
export type CartItem = { productId: string; variantId: string | null; lens: LensChoice; quantity: number };

export type StockState = "en_stock" | "ultimas" | "por_encargo" | "agotado" | "sin_dato";
/** `onHand` solo trae número cuando viene de Lentia; la tienda no publica su saldo. */
export type Availability = { state: StockState; onHand: number | null };

export type CheckoutExtras = Record<LensTreatment | "sin-aumento", number>;
export type CheckoutInfo = { open: boolean; pricesConfirmed: boolean; reservationMinutes: number; extras: CheckoutExtras };
export type ShippingRate = { id: string; method: "despacho" | "retiro"; region: string | null; label: string; priceClp: number };

/** Una línea del carrito con lo que hoy vale y se puede comprar, calculado en el servidor. */
export type PricedLine = {
  key: string; item: CartItem; name: string; slug: string; color: string | null; image: { url: string; alt: string } | null; lensLabel: string;
  unitClp: number | null; lineClp: number | null; availability: Availability; problem: string | null;
};
export type PricedCart = { lines: PricedLine[]; subtotalClp: number; units: number; ready: boolean };

export type Contact = { name: string; email: string; phone: string; region: string; comuna: string; street: string; street_number: string; unit: string | null; notes: string | null };
export type CheckoutInput = { key: string; items: CartItem[]; contact: Contact; shippingId: string; expectedTotalClp: number };
export type CheckoutError =
  | { code: "closed" | "too_many" | "shipping" | "contact" | "items" | "payment" | "stock_unknown" | "unavailable" }
  | { code: "total_changed"; totalClp: number }
  | { code: "out_of_stock"; position: number | null };
export type CheckoutResult = { ok: true; orderId: string; token: string; payUrl: string } | { ok: false; error: CheckoutError; order?: { id: string; token: string } };

export type PaymentState = "sin_pago" | "pendiente" | "rechazado" | "aprobado" | "devuelto_parcial" | "devuelto" | "contracargo";
export type OrderStatus = "pending_payment" | "rejected" | "paid" | "ordered" | "shipped" | "delivered" | "cancelled";
export type OrderView = {
  id: string; status: OrderStatus; payment_state: PaymentState; cancel_reason: string | null; total: number; subtotal: number; shipping: number; shipping_method: "despacho" | "retiro" | null;
  shipping_label: string | null; refunded: number; created_at: string; paid_at: string | null; shipped_at: string | null; delivered_at: string | null; carrier: string | null; tracking: string | null;
  needs_prescription: boolean; has_prescription: boolean; reserved_until: string | null; claimed: boolean;
  items: { name: string; color: string | null; kind: LensChoice["kind"]; lens: LensTreatment | null; use: "lejos" | "cerca" | null; quantity: number; unit_price: number; line_total: number }[];
};

export interface CheckoutBackend {
  readonly demo: boolean;
  info(): Promise<CheckoutInfo>;
  rates(): Promise<ShippingRate[]>;
  availability(productIds: string[]): Promise<Map<string, Availability>>;
  create(input: CheckoutInput): Promise<CheckoutResult>;
  /** Otro intento de pago del mismo pedido. */
  retry(orderId: string, token: string): Promise<CheckoutResult>;
  order(orderId: string, token: string): Promise<OrderView | null>;
}
