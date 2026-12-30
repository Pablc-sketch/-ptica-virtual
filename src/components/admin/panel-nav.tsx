"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { canOpen, type Role } from "@/lib/admin/roles";

const GROUPS: [string, [string, string][]][] = [
  ["Ventas", [["/admin", "Hoy"], ["/admin/pedidos", "Pedidos"], ["/admin/stock", "Stock"], ["/admin/clientes", "Clientes"], ["/admin/cotizaciones", "Cotizaciones"], ["/admin/recetas", "Recetas"], ["/admin/analisis", "Análisis"], ["/admin/cuadre", "Cuadre y avisos"]]],
  ["Tienda", [["/admin/portada", "Portada"], ["/admin/productos", "Marcos"], ["/admin/orden", "Orden y Google"], ["/admin/modelos", "Motor 3D"], ["/admin/precios", "Precios y costos"]]],
  ["Panel", [["/admin/equipo", "Equipo"], ["/admin/cambios", "Cambios"]]],
];
export function PanelNav({ role }: { role: Role }) {
  const path = usePathname(), menu = useRef<HTMLDetailsElement>(null);
  useEffect(() => { if (menu.current) menu.current.open = false; }, [path]);
  const active = (h: string) => (h === "/admin" ? path === h : path === h || path.startsWith(`${h}/`));
  const groups = GROUPS.map(([g, links]) => [g, links.filter(([h]) => canOpen(role, h))] as const).filter(([, l]) => l.length);
  const current = groups.flatMap(([, l]) => l).find(([h]) => active(h))?.[1] ?? "Menú";
  const list = groups.map(([g, links]) => <div key={g} className="pn-nav-group">{groups.length > 1 && <p>{g}</p>}<ul>{links.map(([h, t]) => <li key={h}><Link href={h} aria-current={active(h) ? "page" : undefined}>{t}</Link></li>)}</ul></div>);
  return (
    <>
      <nav aria-label="Panel" className="pn-nav">{list}</nav>
      <details ref={menu} className="pn-menu" onKeyDown={(e) => { if (e.key === "Escape" && menu.current?.open) { menu.current.open = false; menu.current.querySelector("summary")?.focus(); } }}>
        <summary>{current}</summary>
        <nav aria-label="Panel">{list}</nav>
      </details>
    </>
  );
}
