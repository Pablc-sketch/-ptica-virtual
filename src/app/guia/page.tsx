import type { Metadata } from "next";
import Link from "next/link";
import { Info, wa } from "@/components/estudio/info";

export const metadata: Metadata = { title: "Leer tu receta", description: "Qué significa cada número de tu receta, qué es la distancia pupilar y cómo mandarla." };
export default function GuiaPage() {
  return (
    <Info title="Leer tu receta" intro="No tienes que entenderla para comprar. Pero si te da curiosidad, es esto." toc={[["numeros", "Los números"], ["dp", "La distancia pupilar"], ["medidas", "Las medidas del marco"], ["enviar-receta", "Cómo mandarla"]]}>
      <section id="numeros"><h2>Los números</h2>
        <p>Hay una fila por ojo: <strong>OD</strong> es el derecho y <strong>OI</strong> el izquierdo.</p>
        <figure className="in-rx"><table><caption>Receta de ejemplo</caption><thead><tr><td /><th scope="col">ESF</th><th scope="col">CIL</th><th scope="col">EJE</th><th scope="col">ADD</th></tr></thead><tbody><tr><th scope="row">OD</th><td>−1,25</td><td>−0,50</td><td>90°</td><td rowSpan={2}>+2,00</td></tr><tr><th scope="row">OI</th><td>−1,00</td><td>−0,75</td><td>85°</td></tr></tbody></table></figure>
        <dl><div><dt>ESF, esfera</dt><dd>Con signo menos corrige la miopía. Con signo más, la hipermetropía.</dd></div><div><dt>CIL, cilindro</dt><dd>Corrige el astigmatismo. Si no tienes, viene vacío o en cero.</dd></div><div><dt>EJE</dt><dd>Hacia dónde va orientado el cilindro, de 0 a 180 grados.</dd></div><div><dt>ADD, adición</dt><dd>Lo que se suma para ver de cerca en bifocales y multifocales.</dd></div></dl>
      </section>
      <section id="dp"><h2>La distancia pupilar</h2><p>Son los milímetros entre el centro de tus dos pupilas. Con ella dejamos el centro de cada cristal justo frente a tu ojo. Puede venir como un solo número o uno por ojo.</p><p>Si tu receta no la trae, te ayudamos a obtenerla. Para bifocales y multifocales la mide un profesional con el marco puesto. Una selfie no sirve, y el probador tampoco.</p></section>
      <section id="medidas"><h2>Las medidas del marco</h2><p>Por dentro de la varilla de tus lentes hay tres números, como <strong>53-16-144</strong>. Son el ancho del cristal, el puente y el largo de la varilla, en milímetros. Si los tuyos te quedan bien, busca números parecidos.</p></section>
      <section id="enviar-receta"><h2>Cómo mandarla</h2><ol><li>Ponla sobre una mesa, con luz y sin sombras.</li><li>Tómale una foto completa, que se lean todos los números.</li><li>Súbela al comprar, antes de pagar. Si prefieres saber el precio al tiro, copia los números en vez de la foto. También puedes dejarla lista en <Link href="/mi-cuenta" className="lnk">tu cuenta</Link>. Si se te complica, mándala <a className="lnk" href={wa("Hola, les mando mi receta.")}>por WhatsApp</a>.</li></ol><p>Es información de salud: solo la ven tú y quien la revisa. <Link href="/privacidad" className="lnk">Cómo la cuidamos</Link></p></section>
      <p className="fine">Esta guía explica los números. No reemplaza a quien te hizo la receta.</p>
    </Info>
  );
}
