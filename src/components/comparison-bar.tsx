"use client";
import Link from "next/link";
import { clearComparison, COMPARE_LIMIT, useComparison } from "@/lib/compare-store";

export function ComparisonBar() {
  const n = useComparison().length;
  if (!n) return null;
  return <aside className="cm-bar" aria-label="Marcos para comparar"><span>{n} de {COMPARE_LIMIT} para comparar</span><button type="button" className="lnk" onClick={clearComparison}>Vaciar</button><Link href="/comparar" className="btn-solid">Comparar</Link></aside>;
}
