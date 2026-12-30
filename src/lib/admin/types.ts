import type { OrderStatus } from "./order-status";
import type { FrameModel } from "@/lib/model3d/frame-model";
import type { ModelJobStatus, ModelOptions } from "./model-options";

export type LensOption = "basico" | "antirreflejo" | "filtro-azul";
export type OrderCosts = { frame: number | null; lens: number | null; packaging: number | null; shipping: number | null; fee: number | null };
export type StockResult = "descontado" | "sin_control" | "faltante" | "devuelto";
export type ShipTo = { recipient?: string; phone?: string; region?: string; comuna?: string; street?: string; street_number?: string; unit?: string | null; notes?: string | null };

export type Order = {
  id: string; createdAt: string; paidAt: string | null; status: OrderStatus;
  productId: string; variantId: string | null; productName: string; colorName: string | null;
  lens: LensOption | null; needsRx: boolean; quantity: number; unitClp: number; totalClp: number;
  buyerName: string; buyerEmail: string; buyerPhone: string; shipTo: ShipTo; paymentId: string | null;
  carrier: string | null; tracking: string | null; shippedAt: string | null; deliveredAt: string | null;
  costs: OrderCosts; stockResult: StockResult | null; note: string | null;
};
export type OrderEvent = { id: number; from: OrderStatus; to: OrderStatus; note: string | null; byPayment: boolean; createdAt: string };
export type SupplierRef = { supplierCode: string; colorCode: string | null; confirmed: boolean };
export type OrderDetail = { order: Order; events: OrderEvent[]; supplier: SupplierRef | null };

export type Variant = { id: string; name: string; hex: string; hex2: string | null; image: string | null };
export type Product = {
  id: string; slug: string; name: string; status: "draft" | "published" | "archived"; use: "optical" | "solar"; isSample: boolean;
  pairPriceClp: number | null; framePriceClp: number | null; frameCostClp: number | null; image: string | null; variants: Variant[];
  model: { verified: boolean; url: string; origin: ModelOrigin; license: ModelLicense; sizeBytes: number | null } | null;
};
export type StockItem = { id: string; productId: string; variantId: string | null; onHand: number; minStock: number };
export type MovementKind = "entrada" | "salida" | "ajuste" | "venta" | "devolucion";
export type Movement = { id: number; itemId: string; kind: MovementKind; delta: number; balance: number; reason: string | null; orderId: string | null; createdAt: string };

export type Settings = {
  lensBasico: number | null; lensAntirreflejo: number | null; lensFiltroAzul: number | null;
  packaging: number | null; shipping: number | null; feeBp: number | null; creditCap: number; creditClp: number | null;
};

export type ModelOrigin = "fotos" | "archivo" | "blender";
export type ModelLicense = "propia" | "cc-by-meshy";
export type ModelJob = {
  id: string; productId: string; origin: ModelOrigin; license: ModelLicense; status: ModelJobStatus;
  /** Solo en los hechos con Blender: medidas, puntos de anclaje, partes supuestas y giro renderizado. */
  frame?: FrameModel | null;
  photos: string[]; options: ModelOptions; estimatedCredits: number | null; consumedCredits: number | null;
  progress: number; draftUrl: string | null; sizeBytes: number | null; error: string | null; createdAt: string; submittedAt: string | null;
};
export type Quote = { id: string; name: string; contact: string; status: string; createdAt: string; totalClp: number };
export type Result = { error?: string; ok?: string };

export interface AdminData {
  readonly demo: boolean;
  orders(sinceIso?: string): Promise<Order[]>;
  order(id: string): Promise<OrderDetail | null>;
  products(): Promise<Product[]>;
  stock(): Promise<StockItem[]>;
  movements(itemId?: string, limit?: number): Promise<Movement[]>;
  settings(): Promise<Settings>;
  jobs(): Promise<ModelJob[]>;
  job(id: string): Promise<ModelJob | null>;
  pending(): Promise<{ prescriptions: number; quotes: number; drafts: number }>;
  moveOrder(i: { id: string; expected: OrderStatus; to: OrderStatus; note: string | null; carrier: string | null; tracking: string | null }): Promise<Result>;
  saveOrderPrivate(id: string, i: { note: string | null; costs: OrderCosts }): Promise<Result>;
  moveStock(i: { productId: string; variantId: string | null; kind: "entrada" | "salida" | "ajuste"; quantity: number; reason: string | null; requestId: string }): Promise<Result>;
  setMinStock(itemId: string, min: number): Promise<Result>;
  saveSettings(s: Settings): Promise<Result>;
  savePrice(productId: string, i: { pairPriceClp: number | null; frameCostClp: number | null }): Promise<Result>;
  createJob(i: NewJob): Promise<Result & { id?: string }>;
  submitJob(id: string, credits: number): Promise<Result>;
  /** Consulta al generador y guarda el avance. Devuelve el trabajo actualizado. */
  refreshJob(id: string): Promise<ModelJob | null>;
  reviewJob(id: string, approve: boolean): Promise<Result>;
  /** Estado de la conexión con Meshy, sin exponer la clave. */
  generator(): Promise<Generator>;
}
export type NewJob = {
  id: string; productId: string; origin: "fotos" | "archivo"; license: ModelLicense; options: ModelOptions;
  photos: string[]; draftPath: string | null; sizeBytes: number | null;
};
export type Generator = { connected: boolean; simulated: boolean; balance: number | null; usedThisMonth: number; problem: string | null };
