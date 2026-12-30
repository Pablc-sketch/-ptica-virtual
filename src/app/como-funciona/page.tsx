import type { Metadata } from "next";
import Link from "next/link";
import { Info } from "@/components/estudio/info";

export const metadata: Metadata = { title: "Cómo funciona", description: "Del marco que te gustó a tus lentes listos, paso a paso." };
const STEPS: [string, React.ReactNode][] = [
  ["Elige el marco", <>Míralo de cerca, cambia el color y <Link href="/probador" className="lnk">pruébatelo con tu cámara</Link>. Si dudas del porte, compara las medidas con tus lentes actuales.</>],
  ["Elige el cristal", "Lejos, cerca o pantalla. El precio cambia en pantalla mientras eliges, y ves qué suma cada cosa."],
  ["Manda tu receta", "Va antes del pago. Si tu graduación entra en el precio, sigues de largo. Si pide otro cristal o la foto no se lee, la revisamos y te escribimos. Mientras tanto no te cobramos nada."],
  ["Paga con el total a la vista", "Marco, cristales y envío en un solo número. Pagas en Mercado Pago, con o sin cuenta."],
  ["Montamos y despachamos", "Un profesional revisa tu receta antes de fabricar. Después medimos los cristales ya montados contra ella y te mandamos el código para seguir el envío."],
];
export default function ComoFuncionaPage() {
  return <Info title="Cómo funciona" intro="Cinco pasos. Tú haces los primeros cuatro desde el celular." photo={{ url: "/products/ctx-optico-kensington-2.webp", alt: "Hombre con el marco Kensington", at: "48% 40%" }}><ol className="in-steps">{STEPS.map(([t, d]) => <li key={t}><h2>{t}</h2><p>{d}</p></li>)}</ol><p><Link href="/configurar" className="btn-solid">Armar mis lentes</Link></p></Info>;
}
