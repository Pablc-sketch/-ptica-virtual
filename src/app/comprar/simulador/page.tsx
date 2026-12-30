import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { DemoNotice } from "@/components/demo-notice";
import { SubmitButton } from "@/components/submit-button";
import { demoOrder } from "@/lib/checkout/demo";
import { isDemo } from "@/lib/checkout/mode";
import { clp } from "@/lib/format";
import { simulatePayment } from "../actions";

export const metadata: Metadata = { title: "Simulador de pago", robots: { index: false, follow: false } };

async function Simulator({ searchParams }: Pick<PageProps<"/comprar/simulador">, "searchParams">) {
  await connection();
  if (!isDemo()) notFound();
  const q = await searchParams, id = typeof q.pedido === "string" ? q.pedido : "", token = typeof q.t === "string" ? q.t : "";
  const o = await demoOrder(id, token);
  if (!o) return <p role="alert">Esa compra de prueba ya no existe. Empieza de nuevo desde el carrito.</p>;
  // Marco y cristales por separado, como los registra Lentia; el total es el mismo de lo cobrado.
  const lentia = { total: o.total, abono: o.total, despacho: o.shipping, lineas: o.items.flatMap((i) => (i.kind === "sol" ? [`Marco ${i.name}: ${clp(i.line_total)}`] : [`Marco ${i.name}: ${clp(0)}`, `Cristales y orden de trabajo: ${clp(i.line_total)}`])) };
  return (
    <div className="grid gap-10 pb-16 lg:grid-cols-2">
      <section>
        <h2 className="text-3xl">Elige qué responde el pago</h2>
        <p className="mt-2 text-muted">Reemplaza a Mercado Pago mientras no estén sus claves de prueba. Total: <strong className="text-ink">{clp(o.total)}</strong></p>
        <div className="mt-5 flex max-w-sm flex-col gap-3">
          <form action={simulatePayment.bind(null, id, token, "approved")}><SubmitButton busy="Un momento…" className="btn w-full">Aprobar el pago</SubmitButton></form>
          <form action={simulatePayment.bind(null, id, token, "pending")}><SubmitButton busy="Un momento…" className="btn btn-ghost w-full">Dejarlo en revisión</SubmitButton></form>
          <form action={simulatePayment.bind(null, id, token, "rejected")}><SubmitButton busy="Un momento…" className="btn btn-ghost w-full">Rechazar el pago</SubmitButton></form>
        </div>
      </section>
      <section className="border border-line bg-white/60 p-6">
        <h2 className="text-xl">Lo que recibiría Lentia al aprobarse</h2>
        <ul className="mt-3 list-disc pl-5 text-sm">{lentia.lineas.map((x, i) => <li key={i}>{x}</li>)}{lentia.despacho > 0 && <li>Despacho: {clp(lentia.despacho)}</li>}</ul>
        <p className="mt-3 text-sm">Venta por {clp(lentia.total)} y abono digital por {clp(lentia.abono)}. Nada de esto se envía en la prueba.</p>
      </section>
    </div>
  );
}

export default function SimuladorPage({ searchParams }: PageProps<"/comprar/simulador">) {
  return (
    <main className="container-page">
      <div className="page-heading"><div><h1>Pago simulado</h1></div></div>
      <DemoNotice />
      <Suspense fallback={<p role="status">Cargando…</p>}><Simulator searchParams={searchParams} /></Suspense>
    </main>
  );
}
