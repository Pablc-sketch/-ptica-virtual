import type { Metadata } from "next";
import { Suspense } from "react";
import { DemoNotice } from "@/components/demo-notice";
import type { Address } from "@/lib/addresses";
import { getCheckout } from "@/lib/checkout";
import { getSession } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { CheckoutForm, type Account } from "./checkout-form";

export const metadata: Metadata = { title: "Finalizar compra", robots: { index: false } };

async function Checkout() {
  const supabase = await createClient();
  const [rates, session] = await Promise.all([getCheckout().rates(), getSession(supabase)]);
  let account: Account | null = null;
  if (session.status === "user") {
    const { data: rx } = await supabase.from("prescriptions").select("id, created_at").eq("user_id", session.user.id).neq("status", "needs_new_file").order("created_at", { ascending: false }).limit(10);
    const { data } = await supabase.from("customer_addresses").select("id, recipient, phone, region, comuna, street, street_number, unit, notes, is_default").eq("user_id", session.user.id).order("created_at");
    account = { email: session.user.email ?? "", addresses: (data ?? []) as Address[], prescriptions: (rx ?? []).map((r) => ({ id: r.id, label: `Enviada el ${new Date(r.created_at).toLocaleDateString("es-CL", { timeZone: "America/Santiago", day: "numeric", month: "long" })}` })) };
  }
  return <CheckoutForm rates={rates} account={account} />;
}

export default function ComprarPage() {
  return (
    <main className="container-page">
      <div className="page-heading"><div><h1>Finalizar compra</h1></div><p className="heading-note">Ves el total completo, con la entrega incluida, antes de pagar.</p></div>
      <DemoNotice />
      <Suspense fallback={<p role="status" className="text-muted">Cargando…</p>}><Checkout /></Suspense>
    </main>
  );
}
