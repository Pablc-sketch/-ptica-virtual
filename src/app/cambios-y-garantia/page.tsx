import type { Metadata } from "next";
import { Info, wa } from "@/components/estudio/info";

export const metadata: Metadata = { title: "Cambios y garantía", description: "Retracto, garantía legal de 6 meses y qué hacer si tus lentes salieron mal." };
// Base: Ley 19.496 (arts. 3 bis, 19 a 21), modificada por la 21.398, y el reglamento de exclusiones al retracto (Diario Oficial, 27 ago 2024).
export default function CambiosPage() {
  return (
    <Info title="Cambios y garantía" intro="Lo que puedes hacer si te arrepientes o si algo salió mal." toc={[["retracto", "Me arrepentí"], ["garantia", "Salieron con problemas"], ["como", "Cómo pedirlo"]]}>
      <section id="retracto"><h2>Me arrepentí</h2>
        <table className="in-table"><thead><tr><th scope="col">Compraste</th><th scope="col">Derecho a retracto</th></tr></thead><tbody>
          <tr><th scope="row">Lentes de sol</th><td><strong>Sí.</strong> 10 días corridos desde que los recibes.</td></tr>
          <tr><th scope="row">Para la pantalla, sin aumento</th><td><strong>Sí.</strong> 10 días corridos desde que los recibes.</td></tr>
          <tr><th scope="row">Con tu receta</th><td><strong>No,</strong> porque se fabrican con tu graduación. La norma chilena lo permite para los anteojos ópticos y por eso te lo decimos antes de pagar. Si no quedan como dice tu receta, <a href="#garantia" className="lnk">te respondemos igual</a>: los rehacemos o te devolvemos la plata.</td></tr>
        </tbody></table>
        <p>Para devolverlos tienen que venir sin uso, con su estuche y lo que traían. Te devolvemos lo que pagaste por ellos apenas podamos, y a más tardar dentro de 45 días desde que nos avisas.</p>
        <p>Si todavía no empezamos a fabricar tus lentes con receta, escríbenos igual: podemos anular.</p>
      </section>
      <section id="garantia"><h2>Salieron con problemas</h2>
        <p>Tienes <strong>6 meses de garantía legal</strong> desde que los recibes, también si son con receta. Vale si el marco o los cristales vienen fallados, si no son lo que compraste o si la graduación no calza con tu receta.</p>
        <p>Tú eliges: que los <strong>reparemos</strong>, que los <strong>cambiemos</strong> o que te <strong>devolvamos la plata</strong>. No te cobramos nada por eso, y no necesitas la caja ni el estuche.</p>
        <p>La garantía no cubre golpes, rayas por uso ni arreglos hechos en otra parte.</p>
      </section>
      <section id="como"><h2>Cómo pedirlo</h2><ol><li>Escríbenos por WhatsApp con el número de tu pedido.</li><li>Manda una foto o cuéntanos qué ves.</li><li>Te decimos cómo nos llegan los lentes y te confirmamos por escrito qué sigue.</li></ol><p><a href={wa("Hola, necesito un cambio o usar la garantía. Mi pedido es: ")} className="btn-solid">Escribir por WhatsApp</a></p>
        <p className="fine">Si no quedas conforme con nuestra respuesta, puedes reclamar en SERNAC.</p></section>
    </Info>
  );
}
