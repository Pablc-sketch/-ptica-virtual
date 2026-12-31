import type { Metadata } from "next";
import Link from "next/link";
import { Info, Seller, wa } from "@/components/estudio/info";

export const metadata: Metadata = { title: "Privacidad", description: "Qué datos guardamos, para qué, dónde y cómo pedir que los borremos." };
export default function PrivacidadPage() {
  return (
    <Info title="Privacidad" intro="Qué guardamos, para qué, y cómo pedir que lo borremos." toc={[["resumen", "En corto"], ["datos", "Qué guardamos"], ["receta", "Tu receta"], ["camara", "Tu cara y tu cámara"], ["quien", "Quién más los ve"], ["derechos", "Tus derechos"], ["responsable", "Responsable"]]}>
      <section id="resumen"><h2>En corto</h2><ul><li>Puedes mirar y comprar sin crear una cuenta.</li><li>Tu receta la ven tú y quien la revisa. Nadie más.</li><li>Tu cara nunca sale de tu equipo.</li><li>No vendemos ni regalamos tus datos.</li></ul></section>
      <section id="datos"><h2>Qué guardamos</h2>
        <table className="in-table is-wide"><thead><tr><th scope="col">Dato</th><th scope="col">Para qué</th><th scope="col">Dónde</th></tr></thead><tbody>
          <tr><th scope="row">Favoritos, carrito y comparación</th><td>Que los encuentres al volver</td><td>Solo en tu navegador</td></tr>
          <tr><th scope="row">Nombre, correo, celular y dirección</th><td>Preparar, entregar y responder por tu compra</td><td>Nuestra base de datos</td></tr>
          <tr><th scope="row">Tu receta: graduación, distancia pupilar o la foto</th><td>Darte el precio y fabricar tus cristales</td><td>Nuestra base de datos, en una parte aparte y cerrada</td></tr>
          <tr><th scope="row">Correo y contraseña de tu cuenta</th><td>Que entres a ver tus pedidos. La contraseña se guarda cifrada y no la vemos</td><td>Nuestro servicio de acceso</td></tr>
          <tr><th scope="row">Visitas</th><td>Saber qué marcos se miran más. Es una clave al azar que cambia cada día, sin tu nombre ni tu dirección de internet</td><td>Nuestra base de datos, 30 días</td></tr>
          <tr><th scope="row">Pedido y estado del pago</th><td>Entregar, dar garantía y cumplir con la contabilidad</td><td>Nuestra base de datos</td></tr>
        </tbody></table><p>Usamos solo las cookies que necesita la página para mantener tu sesión y tu compra. No hay cookies de publicidad.</p></section>
      <section id="receta"><h2>Tu receta</h2><p>Es un dato de salud, así que la tratamos aparte. La pedimos solo si compras lentes con aumento y nos autorizas a usarla. Puedes escribirla, subir una foto o usar la que ya guardaste en tu cuenta.</p><p><strong>Quién la ve.</strong> Tú y quien administra la óptica. Nadie más del equipo puede abrirla, y queda anotado quién la vio y cuándo. No se la pasamos a Mercado Pago ni a la empresa de despacho.</p><p><strong>Tu foto.</strong> Antes de enviarla la achicamos en tu equipo y le quitamos la ubicación.</p><p><strong>Cuánto la guardamos.</strong></p><ul><li>Si cancelas antes de pagar, se borra en el momento.</li><li>Si el pedido vence sin pago, se borra 7 días después.</li><li>Si compras, la conservamos para responder por la garantía.</li><li>La que guardas en <Link href="/mi-cuenta" className="lnk">Mi cuenta</Link> la borras tú cuando quieras.</li></ul></section>
      <section id="camara"><h2>Tu cara y tu cámara</h2><p>El probador calcula dónde están tus ojos dentro de tu propio teléfono o computador. La imagen no se sube, no se guarda y no se usa para reconocerte. La cámara se enciende solo si tocas el botón y se apaga al cerrar, al cambiar de pestaña o al salir.</p></section>
      <section id="quien"><h2>Quién más los ve</h2><p>Trabajamos con empresas que guardan o procesan datos por encargo nuestro: Supabase para la base de datos, con servidores en São Paulo, Brasil; Vercel para la página; y Mercado Pago para cobrar. A la empresa de despacho le damos solo lo que necesita para llegar a tu puerta. Si nos escribes por WhatsApp, también rigen las reglas de WhatsApp.</p></section>
      <section id="derechos"><h2>Tus derechos</h2><p>Puedes pedirnos ver tus datos, corregirlos, borrarlos, llevártelos, oponerte a un uso o bloquearlos mientras se resuelve. También puedes retirar tu autorización cuando quieras. Es gratis y te respondemos dentro de 30 días corridos.</p><p><a className="btn-line" href={wa("Hola, quiero ejercer mis derechos sobre mis datos personales.")}>Pedirlo por WhatsApp</a></p><p>Si no te respondemos bien, puedes reclamar ante la Agencia de Protección de Datos Personales.</p></section>
      <section id="responsable"><h2>Responsable</h2><Seller /></section>
      <p className="fine">Versión del 30 de diciembre de 2026.</p>
    </Info>
  );
}
