import type { Metadata } from "next";
import { Suspense } from "react";
import { CompareWorkspace } from "@/components/compare-workspace";

export const metadata: Metadata = { title: "Comparar marcos" };
export default function CompararPage() {
  return <main className="st"><header className="wrap pg-head"><h1>Lado a lado</h1><p>Precio, material y medidas de los marcos que elegiste.</p></header><div className="wrap pg-body"><Suspense fallback={<p role="status">Cargando…</p>}><CompareWorkspace /></Suspense></div></main>;
}
