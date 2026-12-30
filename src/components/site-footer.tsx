import Link from "next/link";
import { Brand } from "@/components/brand";

const COLS: [string, [string, string][]][] = [
  ["Comprar", [["/marcos", "Todos los marcos"], ["/marcos?categoria=sol", "Lentes de sol"], ["/sin-aumento", "Para la pantalla"], ["/configurar", "Arma tus lentes"], ["/probador", "Probador"]]],
  ["Ayuda", [["/como-funciona", "Cómo funciona"], ["/guia", "Leer tu receta"], ["/cristales", "Cristales y precios"], ["/cuidados", "Cuida tus lentes"], ["/ayuda", "Preguntas"], ["/contacto", "Contacto"]]],
  ["Tu compra", [["/pedido", "Mis pedidos"], ["/mi-cuenta", "Mi cuenta"], ["/cambios-y-garantia", "Cambios y garantía"], ["/condiciones", "Condiciones de venta"], ["/privacidad", "Privacidad"]]],
];
export function SiteFooter() {
  return (
    <footer className="ft">
      <div className="wrap">
        <div className="ft-main"><p>¿Te quedó una duda? Escríbenos y te respondemos.</p><a href="https://wa.me/56975512281" target="_blank" rel="noopener noreferrer" className="btn-solid is-light">Abrir WhatsApp</a></div>
        <div className="ft-cols">
          {COLS.map(([t, l]) => <nav key={t} aria-label={t}><h2>{t}</h2>{l.map(([h, n]) => <Link key={h} href={h}>{n}</Link>)}</nav>)}
          <div className="ft-brand"><Link href="/" aria-label="Óptica Global, inicio"><Brand /></Link><p>Óptica online de Santiago de Chile. Lentes con tu receta, de sol y para la pantalla.</p></div>
        </div>
      </div>
    </footer>
  );
}
