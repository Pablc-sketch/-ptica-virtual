"use client";
import { useState } from "react";
import { COMPARE_LIMIT, toggleComparison, useComparison } from "@/lib/compare-store";

export function CompareButton({ id }: { id: string }) {
  const ids = useComparison(), on = ids.includes(id), [notice, setNotice] = useState("");
  return (
    <p className="cm-btn">
      <button type="button" className="lnk" aria-pressed={on} aria-disabled={!on && ids.length >= COMPARE_LIMIT} onClick={() => setNotice(toggleComparison(id) === "limit" ? `Puedes comparar hasta ${COMPARE_LIMIT}. Quita uno para agregar otro.` : "")}>{on ? "Quitar de la comparación" : "Comparar con otros"}</button>
      {notice && <span role="status">{notice}</span>}
    </p>
  );
}
