import type { Metadata } from "next";
import { SavedOrders } from "./saved-orders";

export const metadata: Metadata = { title: "Tus pedidos", robots: { index: false } };

export default function PedidosPage() {
  return (
    <main className="container-page pb-16">
      <div className="page-heading"><div><h1>Tus pedidos</h1></div><p className="heading-note">Los que hiciste desde este equipo.</p></div>
      <SavedOrders />
    </main>
  );
}
