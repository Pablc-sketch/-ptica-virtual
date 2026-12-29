import type { Metadata } from "next";
import { LensEstimator } from "@/components/lens-estimator";

export const metadata: Metadata = { title: "Arma tus lentes", description: "Elige el par que necesitas y compara opciones de cristales. Marco y cristales con antirreflejo desde $38.000." };
export default function ConfigurarPage() {
  return <main className="container-page py-10 md:py-16"><div className="rx-heading"><h1>Arma tus lentes</h1><p>Elige los cristales, manda tu receta y te confirmamos el total.</p></div><LensEstimator /></main>;
}
