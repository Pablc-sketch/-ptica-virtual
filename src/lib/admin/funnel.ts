import type { Range } from "./dates";
/** Visitas anónimas: una por persona, marco y día. Las compras NO se cuentan aquí: salen de los pedidos pagados, así nunca se duplican. */
export const EVENT_KINDS = ["visita", "ficha", "probador", "carrito", "pago"] as const;
export type EventKind = (typeof EVENT_KINDS)[number];
export const EVENT_LABEL: Record<EventKind | "compra", string> = { visita: "Entraron a la tienda", ficha: "Vieron un marco", probador: "Usaron el probador", carrito: "Agregaron al carrito", pago: "Llegaron a pagar", compra: "Compraron" };
export type EventCount = { day: string; kind: EventKind; productId: string | null; people: number };
export type FunnelStep = { kind: EventKind | "compra"; people: number; ofPrevious: number | null; ofVisits: number | null };
/** `probador` es un desvío, no un paso obligado: se informa aparte y no entra en el porcentaje del paso siguiente. */
export function funnel(rows: EventCount[], range: Pick<Range, "from" | "to">, purchases: number): { steps: FunnelStep[]; tryOn: number; empty: boolean } {
  const inRange = rows.filter((r) => r.productId === null && r.day >= range.from && r.day <= range.to);
  const total = (k: EventKind) => inRange.filter((r) => r.kind === k).reduce((a, r) => a + r.people, 0);
  const chain: [EventKind | "compra", number][] = [["visita", total("visita")], ["ficha", total("ficha")], ["carrito", total("carrito")], ["pago", total("pago")], ["compra", purchases]];
  const visits = chain[0][1];
  return { steps: chain.map(([kind, people], i) => ({ kind, people, ofPrevious: i && chain[i - 1][1] ? people / chain[i - 1][1] : null, ofVisits: i && visits ? people / visits : null })), tryOn: total("probador"), empty: !inRange.length };
}
