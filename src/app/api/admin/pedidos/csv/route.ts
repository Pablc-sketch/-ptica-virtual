import { getAdmin } from "@/lib/admin";
import { lensLabel, orderMargin } from "@/lib/admin/analytics";
import { dayKey } from "@/lib/admin/dates";
import { STATUS_LABEL } from "@/lib/admin/order-status";
import { csvCell } from "@/lib/admin/search";

// Planilla de pedidos para contabilidad. Solo administración: getAdmin() lo exige antes de leer.
export async function GET() {
  const orders = await (await getAdmin()).orders();
  const head = ["Pedido", "Creado", "Pagado", "Estado", "Marco", "Color", "Cristal", "Unidades", "Total", "Devuelto", "Costo marco", "Costo cristales", "Empaque", "Envio", "Comision", "Margen", "Cliente", "Correo", "Telefono", "Comuna", "Region", "Transporte", "Seguimiento", "Pago"];
  const rows = orders.map((o) => [o.id, dayKey(o.createdAt), o.paidAt ? dayKey(o.paidAt) : null, STATUS_LABEL[o.status], o.productName, o.colorName, lensLabel(o.lens), o.quantity, o.totalClp, o.refundedClp ?? 0, o.costs.frame, o.costs.lens, o.costs.packaging, o.costs.shipping, o.costs.fee, orderMargin(o), o.buyerName, o.buyerEmail, o.buyerPhone, o.shipTo.comuna ?? null, o.shipTo.region ?? null, o.carrier, o.tracking, o.paymentId]);
  // BOM y punto y coma: así lo abre bien Excel en español.
  const body = `\uFEFF${[head, ...rows].map((r) => r.map(csvCell).join(";")).join("\r\n")}\r\n`;
  return new Response(body, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="pedidos-${dayKey(new Date())}.csv"`, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
}
