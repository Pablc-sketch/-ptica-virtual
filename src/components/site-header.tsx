"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Brand } from "@/components/brand";
import { useCart } from "@/lib/cart";
import { useFavorites } from "@/lib/local-store";

const NAV = [
  { href: "/marcos", label: "Marcos" },
  { href: "/marcos?categoria=sol", label: "De sol" },
  { href: "/sin-aumento", label: "Para la pantalla" },
  { href: "/configurar", label: "Arma tus lentes" },
  { href: "/probador", label: "Probador" },
];
const MORE = [
  { href: "/cristales", label: "Cristales y precios" },
  { href: "/comparar", label: "Comparar marcos" },
  { href: "/mi-cuenta", label: "Mi cuenta" },
  { href: "/pedido", label: "Mis pedidos" },
  { href: "/ayuda", label: "Preguntas" },
  { href: "/contacto", label: "Contacto" },
];
const Icon = ({ d }: { d: string }) => <svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>;

/** `over`: el encabezado va encima de la portada y toma fondo al bajar. */
export function SiteHeader({ over = false }: { over?: boolean }) {
  const favs = useFavorites().length;
  const bag = useCart().reduce((n, i) => n + i.quantity, 0);
  const [open, setOpen] = useState(false);
  const [top, setTop] = useState(true);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const on = () => setTop(window.scrollY < 24);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <header className={`hd ${over ? "is-over" : ""} ${over && top ? "is-top" : ""}`}>
      <div className="wrap">
        <Link href="/" aria-label="Óptica Global, inicio" className="hd-brand"><Brand /></Link>
        <nav aria-label="Principal">{NAV.map((n) => <Link key={n.href} href={n.href}>{n.label}</Link>)}</nav>
        <div className="hd-tools">
          <Link href="/marcos?buscar=1" aria-label="Buscar marcos"><Icon d="M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM15.5 15.5 21 21" /></Link>
          <Link href="/marcos?favoritos=1" className="hd-fav" aria-label={`Favoritos${favs ? `, ${favs}` : ""}`}><Icon d="M12 20.3 4.7 13a4.8 4.8 0 0 1 6.8-6.8l.5.5.5-.5a4.8 4.8 0 0 1 6.8 6.8z" />{favs > 0 && <i>{favs}</i>}</Link>
          <Link href="/mi-cuenta" className="hd-acc" aria-label="Mi cuenta"><Icon d="M12 12.5a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20.5c.8-3.7 3.7-5.5 7.5-5.5s6.7 1.8 7.5 5.5" /></Link>
          <Link href="/carrito" aria-label={`Carrito${bag ? `, ${bag} ${bag === 1 ? "par" : "pares"}` : ", vacío"}`}><Icon d="M5 8h14l1 12.5H4zM8.5 8V7a3.5 3.5 0 0 1 7 0v1" />{bag > 0 && <i>{bag}</i>}</Link>
          <button type="button" className="hd-menu" aria-expanded={open} aria-controls="menu" onClick={() => setOpen(true)} aria-label="Abrir menú"><Icon d="M3 8h18M3 16h18" /></button>
        </div>
      </div>
      <dialog ref={dialog} id="menu" className="mn" aria-label="Menú" onClose={() => setOpen(false)}>
        <div className="mn-top"><Brand /><button type="button" onClick={() => setOpen(false)} aria-label="Cerrar menú"><Icon d="M5 5l14 14M19 5 5 19" /></button></div>
        <nav aria-label="Menú" onClick={(e) => { if ((e.target as HTMLElement).closest("a")) setOpen(false); }}>
          <div className="mn-big">{NAV.map((n) => <Link key={n.href} href={n.href}>{n.label}</Link>)}</div>
          <div className="mn-small">{MORE.map((n) => <Link key={n.href} href={n.href}>{n.label}</Link>)}<Link href="/marcos?favoritos=1">Favoritos{favs > 0 && ` (${favs})`}</Link></div>
        </nav>
      </dialog>
    </header>
  );
}
