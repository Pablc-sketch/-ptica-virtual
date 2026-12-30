import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Info, wa } from "@/components/estudio/info";
import { clp } from "@/lib/format";
import { getStorePricing } from "@/lib/store-price";

export const metadata: Metadata = { title: "Cristales y precios", description: "Qué hace cada cristal, cuándo conviene y cuánto cuesta el par completo." };

async function Table() {
  const p = await getStorePricing();
  const rows: [string, string, string, number | null, string][] = [
    ["Antirreflejo", "Baja los brillos de la pantalla, los focos y las luces de noche.", "El que recomendamos si tienes una sola receta.", p.pairBaseClp + p.extras.antirreflejo, "/configurar"],
    ["Filtro azul", "Reduce el paso de luz azul. Se nota un leve reflejo azulado.", "Si pasas el día en el computador y lo prefieres así.", p.pairBaseClp + p.extras["filtro-azul"], "/configurar"],
    ["Filtro azul sin aumento", "Lo mismo, sin graduación.", "Si no usas lentes y quieres unos para la pantalla.", p.screensClp, "/sin-aumento"],
    ["Fotocromático", "Se oscurece al sol y se aclara adentro. En gris o café.", "Si no quieres andar con dos pares.", null, wa("Hola, quiero cotizar cristales fotocromáticos.")],
    ["Polarizado", "Corta el reflejo del agua, la nieve y el pavimento.", "Si manejas mucho o vives cerca del mar.", null, wa("Hola, quiero cotizar cristales polarizados.")],
    ["Bifocal y multifocal", "Lejos y cerca en un solo lente.", "Si te sacas los lentes para leer. Hay que medirte.", null, wa("Hola, quiero cotizar bifocales o multifocales.")],
  ];
  return <ul className="in-glass">{rows.map(([n, what, who, v, to]) => <li key={n}><h2>{n}</h2><p>{what}</p><p>{who}</p><b>{v ? clp(v) : "Se cotiza"}</b>{to.startsWith("/") ? <Link href={to} className="lnk">Elegir</Link> : <a href={to} className="lnk">Cotizar</a>}</li>)}</ul>;
}
export default function Cristales() {
  return <Info title="Cristales y precios" intro="Precios del par completo, con marco. El envío va aparte."><Suspense fallback={<p role="status">Cargando precios…</p>}><Table /></Suspense><p className="fine">Si tu graduación es alta puede necesitar un cristal más delgado. Te avisamos el precio antes de fabricar. <Link href="/cotizar-receta" className="lnk">Calcula con tu graduación</Link></p></Info>;
}
