import type { Metadata } from "next";
import Link from "next/link";
import { Info, wa } from "@/components/estudio/info";

export const metadata: Metadata = { title: "Preguntas", description: "Compra, receta, envío, cambios y probador: lo que más nos preguntan." };
const L = ({ to, children }: { to: string; children: React.ReactNode }) => <Link href={to} className="lnk">{children}</Link>;
const GROUPS: [string, string, [string, React.ReactNode][]][] = [
  ["compra", "La compra", [
    ["¿Qué incluye el precio?", "El par completo: marco y cristales. El envío se suma aparte y lo ves antes de pagar."],
    ["¿Tengo que crear una cuenta?", <>No. Puedes comprar y mandar tu receta sin cuenta. Tenerla sirve para no volver a escribir tu dirección ni subir la receta otra vez. <L to="/mi-cuenta">Crear cuenta</L></>],
    ["¿Cómo pago?", "Con Mercado Pago. Los datos de tu tarjeta los escribes allá, nunca en esta página."],
    ["¿El precio puede cambiar después?", "Tu receta va primero, así que pagas sabiendo el precio con tu graduación. Si al revisarla encontramos algo distinto, te escribimos antes de fabricar: sigues o te devolvemos la plata."],
    ["¿Qué hace el corazón?", "Guarda el marco en este equipo para que lo encuentres después. No lo vemos nosotros."],
  ]],
  ["receta", "La receta", [
    ["¿Cuándo la mando?", "Antes de pagar. Si escribes los números y tu graduación entra en el precio, pagas apenas confirmemos que el marco está. Si subes una foto o necesitas otro cristal, la revisamos primero y no te cobramos hasta que sepas cuánto sale."],
    ["Mi receta no trae la distancia pupilar", <>No importa. Te ayudamos a medirla. <L to="/guia#dp">Qué es y cómo se mide</L></>],
    ["¿Sirve una receta antigua?", "Depende de la fecha y de cuánto te haya cambiado la vista. Mándala y te decimos si conviene controlarte antes."],
    ["¿Hacen bifocales y multifocales?", <>Sí, cotizando aparte: hay que medirte con el marco puesto. <a className="lnk" href={wa("Hola, quiero cotizar bifocales o multifocales.")}>Pedir cotización</a></>],
    ["¿Para la pantalla necesito receta?", <>Si no usas aumento, no. <L to="/sin-aumento">Ver lentes para la pantalla</L></>],
  ]],
  ["probador", "El probador", [
    ["¿Guardan mi cara?", "No. La cámara y las fotos se procesan en tu equipo. No se suben, no se guardan y se borran al cerrar."],
    ["¿Me sirve para saber si me quedan?", "Te sirve para ver el estilo. El porte se decide con las medidas del marco, y la distancia pupilar no se saca de ahí."],
    ["No me deja usar la cámara", "Revisa el permiso en tu navegador, o usa una foto tuya de frente."],
  ]],
  ["despues", "Cuando ya compraste", [
    ["¿Puedo arrepentirme?", <>Los de sol y los sin aumento, dentro de 10 días. Los hechos con tu receta no. <L to="/cambios-y-garantia">Cambios y garantía</L></>],
    ["No veo bien con mis lentes nuevos", <>Escríbenos. Los medimos y los comparamos con tu receta. Si el error es nuestro, lo arreglamos sin costo. <a className="lnk" href={wa("Hola, no veo bien con mis lentes nuevos.")}>Avisar por WhatsApp</a></>],
    ["¿Cómo sigo mi pedido?", <>Con el enlace que te queda al pagar, o en <L to="/pedido">Mis pedidos</L> desde el mismo equipo.</>],
    ["¿Cómo los cuido?", <L key="c" to="/cuidados">Cinco cosas que alargan la vida de tus lentes</L>],
  ]],
];
export default function AyudaPage() {
  return (
    <Info title="Preguntas" intro={<>Si la tuya no está, <a className="lnk" href={wa("Hola, tengo una pregunta.")}>escríbenos por WhatsApp</a>.</>} toc={GROUPS.map(([id, t]) => [id, t])}>
      {GROUPS.map(([id, t, qs]) => <section key={id} id={id}><h2>{t}</h2>{qs.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}</section>)}
    </Info>
  );
}
