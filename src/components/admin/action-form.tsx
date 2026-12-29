"use client";
import { useRef, useState, useTransition, type ReactNode } from "react";
import type { Result } from "@/lib/admin/types";

/**
 * Formulario del panel: conserva lo escrito si algo falla, bloquea el doble envío y avisa el resultado junto al botón.
 * `once` agrega un identificador que se repite hasta que el servidor confirma, para que un reenvío no duplique el movimiento.
 */
export function ActionForm({ action, label, busy = "Guardando…", tone = "main", reset = false, once = false, className = "", children }: {
  action: (f: FormData) => Promise<Result>; label: string; busy?: string; tone?: "main" | "quiet" | "danger"; reset?: boolean; once?: boolean; className?: string; children?: ReactNode;
}) {
  const [pending, start] = useTransition();
  const [r, setR] = useState<Result>({});
  const token = useRef<string | null>(null);
  return (
    <form
      className={`pn-form ${className}`}
      onSubmit={(e) => {
        e.preventDefault();
        if (pending) return;
        const form = e.currentTarget, data = new FormData(form);
        if (once) data.set("request_id", (token.current ??= crypto.randomUUID()));
        setR({});
        start(async () => {
          let out: Result;
          try { out = await action(data); } catch (err) {
            if (err && typeof err === "object" && "digest" in err && String(err.digest).startsWith("NEXT_REDIRECT")) throw err;
            out = { error: "No hubo respuesta. Revisa tu conexión y prueba otra vez." };
          }
          if (out?.ok) { token.current = null; if (reset) form.reset(); }
          setR(out ?? {});
        });
      }}
    >
      {children}
      <div className="pn-form-end">
        <button className={`pn-btn pn-btn-${tone}`} disabled={pending} aria-busy={pending}>{pending ? busy : label}</button>
        <span aria-live="polite" className={r.error ? "pn-bad" : "pn-good"}>{r.error ?? r.ok ?? ""}</span>
      </div>
    </form>
  );
}
