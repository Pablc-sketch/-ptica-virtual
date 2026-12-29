import type { Metadata } from "next";
import { Suspense } from "react";
import { CompareWorkspace } from "@/components/compare-workspace";
export const metadata: Metadata = { title:"Comparar marcos" };
export default function CompararPage() {
  return <main className="container-page"><div className="page-heading"><div><h1>Compara marcos</h1></div><p className="heading-note">Hasta tres a la vez.</p></div><Suspense fallback={<p role="status">Cargando la comparación…</p>}><CompareWorkspace/></Suspense></main>;
}
