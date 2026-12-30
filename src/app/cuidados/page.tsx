import type { Metadata } from "next";
import { Info, wa } from "@/components/estudio/info";

export const metadata: Metadata = { title: "Cuida tus lentes", description: "Cómo limpiarlos, dónde dejarlos y cuándo pedir un ajuste." };
const TIPS: [string, string][] = [
  ["Agua primero", "Un poco de agua y una gota de jabón neutro sacan el polvo. Si lo frotas en seco, el polvo raya."],
  ["Paño de lentes, no la polera", "La ropa, el papel y las toallas de cocina rayan los tratamientos de a poco."],
  ["Con las dos manos", "Sacárselos de un lado abre una varilla más que la otra y dejan de quedar derechos."],
  ["Nunca en el auto al sol", "El calor deforma el marco y daña el antirreflejo. El tablero es el peor lugar."],
  ["Al estuche o con los cristales hacia arriba", "En la cartera sin estuche o boca abajo en el velador es como más se rayan."],
];
export default function CuidadosPage() {
  return <Info title="Cuida tus lentes" intro="Cinco costumbres y te duran mucho más."><ol className="in-steps">{TIPS.map(([t, d]) => <li key={t}><h2>{t}</h2><p>{d}</p></li>)}</ol><p>¿Se te aflojó un tornillo o te quedan chuecos? <a className="lnk" href={wa("Hola, necesito un ajuste para mis lentes.")}>Escríbenos</a> antes de forzarlos.</p></Info>;
}
