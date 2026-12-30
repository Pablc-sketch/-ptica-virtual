import type { Metadata } from "next";
import Link from "next/link";
import { Info } from "@/components/estudio/info";

export const metadata: Metadata = { title: "Cómo funciona", description: "Del marco que te gustó a tus lentes listos, paso a paso." };
const STEPS: [string, React.ReactNode][] = [
  ["Elige el marco", <>Míralo de cerca, cambia el color y <Link href="/probador" className="lnk">pruébatelo con tu cámara</Link>. Si dudas del porte, compara las medidas con tus lentes actuales.</>],
  ["Elige el cristal", "Lejos, cerca o pantalla. El precio cambia en pantalla mientras eliges, y ves qué suma cada cosa."],
  ["Paga con el total a la vista", "Marco, cristales y envío en un solo número. Pagas en Mercado Pago, con o sin cuenta."],
  ["Manda tu receta", "Una foto basta. La revisa un profesional antes de fabricar. Si falta un dato o tu graduación pide otro cristal, te escribimos y esperamos tu respuesta."],
  ["Montamos y despachamos", "Medimos los cristales ya montados contra tu receta y te mandamos el código para seguir el envío."],
];
export default function ComoFuncionaPage() {
  return <Info title="Cómo funciona" intro="Cinco pasos. Tú haces los primeros cuatro desde el celular." photo={{ url: "/products/ctx-optico-kensington-2.webp", alt: "Hombre con el marco Kensington", at: "48% 40%" }}><ol className="in-steps">{STEPS.map(([t, d]) => <li key={t}><h2>{t}</h2><p>{d}</p></li>)}</ol><p><Link href="/configurar" className="btn-solid">Armar mis lentes</Link></p></Info>;
}
