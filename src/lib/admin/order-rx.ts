import type { LensOption } from "./types";
import { RX_REASON_TEXT, type RxReason } from "@/lib/checkout/rx";
import type { OrderStock } from "@/lib/checkout/types";

// La receta de un pedido, solo para administración. Cada lectura queda anotada en la base: por eso se pide al abrirla y no con la lista de pedidos.
export type RxState = "no_aplica" | "lista" | "por_revisar" | "otra" | "confirmada";
export type RxEye = { sph: number | null; cyl: number | null; axis: number | null; add: number | null };
export type OrderRxItem = {
  id: string; name: string; color: string | null; lens: LensOption; use: "lejos" | "cerca"; quantity: number; unitClp: number;
  /** null: la receta no está (se pidió otra o ya se borró). */
  source: "escrita" | "foto" | "cuenta" | null; reason: RxReason | null; prism: boolean; pd: number | null; hasFile: boolean; prescriptionId: string | null; od: RxEye; oi: RxEye;
};
export type OrderRx = { state: RxState; message: string | null; totalBeforeClp: number | null; openUntil: string | null; items: OrderRxItem[]; log: { action: string; at: string; who: string | null }[] };

export const RX_STATE_LABEL: Record<RxState, string> = { no_aplica: "", lista: "Receta recibida", por_revisar: "Receta por revisar", otra: "Esperando otra receta", confirmada: "Precio confirmado" };
export const RX_LOG_LABEL: Record<string, string> = { recibida: "Llegó la receta", vista: "Se abrió la receta", archivo: "Se abrió la foto", confirmada: "Se confirmó el precio", pedida_otra: "Se pidió otra", borrada: "Se borró la receta" };
/** Lo mismo que ve quien compra, dicho para quien revisa. */
export const RX_REASON_ADMIN: Record<RxReason, string> = { ...RX_REASON_TEXT, foto: "Mandó una foto: hay que leerla.", cuenta: "Usó la receta de su cuenta: hay que leerla.", prisma: "Indicó prisma.", sin_adicion: "Es para cerca y no puso la adición.", sin_limite: "Este cristal no tiene un tope de graduación confirmado.", fuera: "Pasa el tope que cubre el precio publicado." };
export const power = (v: number | null) => (v === null ? "" : `${v < 0 ? "−" : "+"}${Math.abs(v).toFixed(2)}`);
/** Pedidos con un marco sin stock conocido: no se cobran hasta que alguien lo busque y diga que está. */
export const waitsStock = (o: { stockState?: OrderStock; status: string }) => o.stockState === "por_confirmar" && o.status !== "cancelled";
/** Pedidos que esperan algo de la óptica por su receta. */
export const waitsRx = (o: { rxState?: RxState; status: string }) => o.rxState === "por_revisar" && o.status !== "cancelled";
