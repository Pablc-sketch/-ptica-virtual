import type { Metadata } from "next";
import { DemoNotice } from "@/components/demo-notice";
import { CartHeading, CartView } from "./cart-lines";

export const metadata: Metadata = { title: "Tu carrito", robots: { index: false } };

export default function CarritoPage() {
  return (
    <main className="container-page">
      <CartHeading />
      <DemoNotice />
      <CartView />
    </main>
  );
}
