"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

const LINKS: [string, string][] = [
  ["/admin", "Hoy"], ["/admin/pedidos", "Pedidos"], ["/admin/stock", "Stock"], ["/admin/analisis", "Análisis"], ["/admin/productos", "Marcos"],
  ["/admin/modelos", "Motor 3D"], ["/admin/precios", "Precios y costos"], ["/admin/clientes", "Clientes"], ["/admin/cotizaciones", "Cotizaciones"], ["/admin/recetas", "Recetas"],
];
export function PanelNav() {
  const path = usePathname(), menu = useRef<HTMLDetailsElement>(null);
  useEffect(() => { if (menu.current) menu.current.open = false; }, [path]);
  const active = (h: string) => (h === "/admin" ? path === h : path === h || path.startsWith(`${h}/`));
  const current = LINKS.find(([h]) => active(h))?.[1] ?? "Menú";
  const list = <ul>{LINKS.map(([h, t]) => <li key={h}><Link href={h} aria-current={active(h) ? "page" : undefined}>{t}</Link></li>)}</ul>;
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
