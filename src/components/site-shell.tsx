"use client";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { track } from "@/lib/visits";
import { SiteHeader } from "./site-header";
import { SiteFooter } from "./site-footer";

// Solo presentación: cada recurso del panel mantiene su control de permisos en el servidor.
export function SiteShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const admin = path === "/admin" || path.startsWith("/admin/");
  useEffect(() => { if (!admin) track(path === "/comprar" ? "pago" : "visita"); }, [admin, path]);
  return <>{!admin && <SiteHeader over={path === "/"} />}<div id="contenido" className="flex-1">{children}</div>{!admin && <SiteFooter />}</>;
}
