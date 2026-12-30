"use client";

import Link from "next/link";
import { forgetOrder, useSavedOrders } from "@/lib/cart";

export function SavedOrders() {
  const orders = useSavedOrders();
  if (!orders.length) return <div className="max-w-xl"><h2 className="text-2xl">No hay pedidos guardados en este equipo</h2><p className="mt-2 text-muted">Abre el enlace de tu pedido o ingresa a tu cuenta para ver tus compras.</p><div className="mt-5 flex flex-wrap gap-2"><Link href="/mi-cuenta" className="btn">Ir a mi cuenta</Link><Link href="/marcos" className="btn btn-ghost">Ver marcos</Link></div></div>;
  return (
    <ul className="max-w-2xl divide-y divide-line border-y border-line">
      {orders.map((o) => (
        <li key={o.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
          <span><strong>Pedido {o.id.slice(0, 8).toUpperCase()}</strong><span className="block text-sm text-muted">{new Date(o.at).toLocaleDateString("es-CL", { day: "numeric", month: "long" })}</span></span>
          <span className="flex items-center gap-2"><Link className="btn btn-ghost" href={`/pedido/${o.id}?t=${o.token}`}>Ver pedido</Link>
            <button type="button" className="min-h-11 px-2 text-sm underline" onClick={() => forgetOrder(o.id)}>Quitar de esta lista<span className="sr-only"> el pedido {o.id.slice(0, 8)}</span></button></span>
        </li>
      ))}
    </ul>
  );
}
