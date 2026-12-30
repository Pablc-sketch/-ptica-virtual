import type { Metadata } from "next";
import { DemoNotice } from "@/components/demo-notice";
import { isDemo } from "@/lib/checkout/mode";
import { CartView } from "./cart-lines";

export const metadata: Metadata = { title: "Tu carrito", robots: { index: false } };

export default function CarritoPage() {
  return (
    <main className="container-page">
      <div className="page-heading"><div><h1>Tu carrito</h1></div><p className="heading-note">Revisa el color y los cristales de cada lente antes de seguir.</p></div>
      {isDemo() && <DemoNotice />}
      <CartView />
    </main>
  );
}
