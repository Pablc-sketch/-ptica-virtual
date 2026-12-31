import Link from "next/link";
import { lensLabel } from "@/lib/admin/analytics";
import { dateTime } from "@/lib/admin/dates";
import { NEXT_STEP } from "@/lib/admin/order-status";
import { RX_STATE_LABEL, waitsRx, waitsStock } from "@/lib/admin/order-rx";
import type { Order } from "@/lib/admin/types";
import { clp } from "@/lib/format";
import { code, Status } from "./ui";

export function OrderTable({ orders }: { orders: Order[] }) {
  return (
    <div className="pn-stack"><table>
      <thead><tr><th>Pedido</th><th>Marco</th><th>Cliente</th><th>Estado</th><th>Qué sigue</th><th className="num">Total</th></tr></thead>
      <tbody>{orders.map((o) => (
        <tr key={o.id}>
          <td><Link href={`/admin/pedidos/${o.id}`}><strong>{code(o.id)}</strong></Link><small>{dateTime(o.createdAt)}</small></td>
          <td className="pn-wide">{o.quantity > 1 ? `${o.quantity} × ` : ""}{o.productName}{o.colorName ? `, ${o.colorName.toLowerCase()}` : ""}<small>{lensLabel(o.lens)}</small></td>
          <td className="pn-wide">{o.buyerName}<small>{o.shipTo.comuna}</small></td>
          <td><Status s={o.status} /></td>
          <td className="pn-hide pn-soft">{waitsStock(o) ? "Confirmar que el marco está" : waitsRx(o) ? "Revisar la receta y confirmar el precio" : o.rxState === "otra" && !o.paidAt && o.status !== "cancelled" ? RX_STATE_LABEL.otra : NEXT_STEP[o.status]}</td>
          <td className="num"><strong>{clp(o.totalClp)}</strong></td>
        </tr>
      ))}</tbody>
    </table></div>
  );
}
