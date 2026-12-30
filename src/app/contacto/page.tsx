import type { Metadata } from "next";
import Link from "next/link";
import { Info, Seller, wa } from "@/components/estudio/info";

export const metadata: Metadata = { title: "Contacto", description: "Escríbenos por WhatsApp para comprar, seguir un pedido o resolver un problema." };
const ASKS: [string, string][] = [
  ["Quiero comprar", "Hola, quiero comprar unos lentes."], ["Tengo dudas con mi receta", "Hola, tengo dudas con mi receta."],
  ["¿Cómo va mi pedido?", "Hola, quiero saber de mi pedido."], ["Mis lentes tienen un problema", "Hola, tengo un problema con mis lentes."],
];
export default function ContactoPage() {
  return (
    <Info photo={{ url: "/escenas/retrato-1.webp", alt: "Mujer con lentes, en la calle" }} title="Hablemos" intro="Cuéntanos qué necesitas y seguimos por WhatsApp.">
      <ul className="in-asks">{ASKS.map(([t, m]) => <li key={t}><a href={wa(m)}>{t}</a></li>)}</ul>
      <section><h2>Quiénes somos</h2><Seller /></section>
      <p>¿Buscas <Link href="/cambios-y-garantia" className="lnk">cambios y garantía</Link> o las <Link href="/ayuda" className="lnk">preguntas frecuentes</Link>?</p>
    </Info>
  );
}
