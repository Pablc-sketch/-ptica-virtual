import type { Order } from "./types";
const plain = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
export function matchesOrder(o: Order, term: string, code: string): boolean {
  const t = plain(term.trim());
  if (!t) return true;
  return [code, o.id, o.buyerName, o.buyerEmail, o.tracking ?? "", o.paymentId ?? "", o.productName].some((x) => plain(x).includes(t));
}
/** Celda de planilla: comillas dobladas y sin fórmulas ejecutables. */
export const csvCell = (v: string | number | null) => {
  if (v === null) return "";
  if (typeof v === "number") return String(v);
  const s = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
  return /[";\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
};
