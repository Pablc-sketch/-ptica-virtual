import type { Metadata } from "next";
import { unstable_rethrow } from "next/navigation";
import { Suspense } from "react";
import { Brand } from "@/components/brand";
import { PanelNav } from "@/components/admin/panel-nav";
import { signOut } from "@/app/admin/panel-actions";
import { getStaff } from "@/lib/admin";
import { demoMode } from "@/lib/admin/demo-mode";
import "./panel.css";

export const metadata: Metadata = { title: "Panel", robots: { index: false, follow: false } };

/** El menú muestra solo lo que esa persona puede abrir. Si no se pudo leer el permiso, se queda en lo mínimo y cada página avisa la falla. */
async function Nav() {
  let role: "admin" | "ventas" | "customer" = "ventas";
  try { role = (await getStaff()).role; } catch (e) { unstable_rethrow(e); }
  return <PanelNav role={role} />;
}
export default function PanelLayout({ children }: { children: React.ReactNode }) {
  const demo = demoMode();
  return (
    <div className="pn">
      <aside className="pn-side">
        <div className="pn-brand"><Brand /></div>
        <Suspense fallback={null}><Nav /></Suspense>
        {!demo && <form action={signOut} className="pn-out"><button>Cerrar sesión</button></form>}
      </aside>
      <div className="pn-main">
        {demo && <p className="pn-demo" role="note"><strong>Versión de prueba.</strong> Pedidos, personas, costos y stock son inventados. Nada de lo que hagas aquí llega a tu tienda.</p>}
        <main>{children}</main>
      </div>
    </div>
  );
}
