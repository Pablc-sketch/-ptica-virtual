import { connection } from "next/server";
import { Suspense } from "react";
import { isDemo } from "@/lib/checkout/mode";

async function Notice() {
  await connection(); // se decide al abrir la página, no al compilar
  if (!isDemo()) return null;
  return <p role="note" className="mb-6 border-2 border-ink bg-white p-3 text-sm"><strong>Compra de prueba.</strong> No se cobra nada ni se guarda un pedido real. El valor del despacho es un ejemplo.</p>;
}
/** Marca visible de las vistas de prueba: nadie debe creer que está comprando. */
export const DemoNotice = () => <Suspense fallback={null}><Notice /></Suspense>;
