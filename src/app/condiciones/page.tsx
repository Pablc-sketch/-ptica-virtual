import type { Metadata } from "next";
import Link from "next/link";
import { Info, Seller } from "@/components/estudio/info";

export const metadata: Metadata = { title: "Condiciones de venta", description: "Quién vende, qué incluye el precio, cómo se paga y cómo se entrega." };
export default function CondicionesPage() {
  return (
    <Info title="Condiciones de venta" intro="Las reglas de comprar aquí, en corto." toc={[["vendedor", "Quién vende"], ["precio", "Precio y pago"], ["receta", "Lentes con receta"], ["entrega", "Entrega"], ["despues", "Después de comprar"]]}>
      <section id="vendedor"><h2>Quién vende</h2><Seller /></section>
      <section id="precio"><h2>Precio y pago</h2><p>Los precios están en pesos chilenos, con IVA. Antes de pagar ves un resumen con cada marco, sus cristales, el envío y el total. Lo que ves ahí es lo que se cobra.</p><p>El pago se hace en Mercado Pago. No recibimos ni guardamos los datos de tu tarjeta. Al pagar te queda una página con tu pedido y su comprobante.</p><p>Mientras pagas, apartamos tu marco por un rato. Si el pago no se completa, vuelve a la venta.</p></section>
      <section id="receta"><h2>Lentes con receta</h2><p>Los fabricamos solo con una receta de un profesional habilitado, y siguiendo lo que ella dice. Te la pedimos antes de pagar.</p><p>Si escribes tu graduación y entra en el precio publicado, puedes pagar apenas confirmemos que el marco está. Si mandas una foto, si falta un dato o si necesitas otro cristal, el pedido queda por revisar. No se cobra hasta que te demos el precio y lo aceptes. Mientras tanto no apartamos el marco: al pagar volvemos a confirmar que quede.</p><p>Alguien del equipo revisa la receta antes de fabricar. Si ahí aparece algo que cambia el precio y no te acomoda, anulamos y te devolvemos todo.</p><p><strong>Estos lentes no tienen derecho a retracto</strong> porque se hacen a tu medida. La garantía legal corre igual.</p></section>
      <section id="entrega"><h2>Entrega</h2><p>Eliges cómo recibirlos al pagar y ves el costo en ese momento. En los lentes con receta, el plazo empieza a correr cuando tenemos una receta completa y legible.</p><p>Si se atrasan, te avisamos. Si ya no te sirve esperar, puedes pedir que te devolvamos la plata.</p></section>
      <section id="despues"><h2>Después de comprar</h2><p>Los plazos para arrepentirte y para usar la garantía están en <Link href="/cambios-y-garantia" className="lnk">Cambios y garantía</Link>. Qué hacemos con tus datos está en <Link href="/privacidad" className="lnk">Privacidad</Link>.</p><p>Estas condiciones se rigen por la ley chilena. Nada de lo que dice aquí te quita un derecho que la ley te da.</p></section>
      <p className="fine">Versión del 30 de diciembre de 2026.</p>
    </Info>
  );
}
