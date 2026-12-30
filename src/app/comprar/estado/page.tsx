import { redirect } from "next/navigation";
import { Suspense } from "react";
import { isUuid } from "@/lib/checkout/pricing";

// Dirección antigua del estado del pedido: se conserva para los enlaces ya enviados.
async function Redirect({ searchParams }: Pick<PageProps<"/comprar/estado">, "searchParams">): Promise<never> {
  const q = await searchParams, one = (k: string) => (typeof q[k] === "string" ? (q[k] as string) : "");
  if (!isUuid(one("pedido"))) redirect("/pedido");
  const p = new URLSearchParams({ t: one("t") }), payment = one("payment_id") || one("collection_id");
  if (payment) p.set("payment_id", payment);
  redirect(`/pedido/${one("pedido")}?${p}`);
}
export default function EstadoPage({ searchParams }: PageProps<"/comprar/estado">) {
  return <Suspense fallback={null}><Redirect searchParams={searchParams} /></Suspense>;
}
