"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { focusRx, RxFields, useRx, type RxPair, type RxProblem, type SavedRx } from "@/components/rx-fields";
import type { RxLimits } from "@/lib/checkout/types";
import { sendOrderRx } from "./actions";

/** Mandar otra receta para un pedido que la espera. */
export function SendRx({ id, token, pairs, limits, saved }: { id: string; token: string; pairs: RxPair[]; limits: RxLimits; saved: SavedRx[] }) {
  const rx = useRx(pairs, limits, saved), router = useRouter(), [pending, start] = useTransition(), [problem, setProblem] = useState<RxProblem | null>(null), [failed, setFailed] = useState(false);
  return (
    <form className="mt-8 border-l-2 border-olive pl-5" onSubmit={(e) => {
      e.preventDefault(); if (pending) return;
      const data = new FormData(e.currentTarget); rx.append(data); setProblem(null); setFailed(false);
      start(async () => {
        const r = await sendOrderRx(id, token, data).catch(() => ({ ok: false as const, problem: null }));
        if (r.ok) router.refresh(); else if (r.problem) { setProblem(r.problem); focusRx(rx, r.problem); } else setFailed(true);
      });
    }}>
      <RxFields rx={rx} problem={problem} heading="Manda tu receta" />
      {failed && <p role="alert" className="mt-3 text-sm font-medium">No pudimos guardarla. Inténtalo de nuevo o mándala por WhatsApp.</p>}
      <button className="btn mt-4" disabled={pending || rx.busy}>{pending ? "Enviando…" : "Enviar receta"}</button>
    </form>
  );
}
