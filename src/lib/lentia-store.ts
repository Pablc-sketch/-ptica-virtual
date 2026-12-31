import { createClient as createPlain, type SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

// Puente con Lentia. La tienda solo tiene la llave pública de Lentia y un secreto que abre siete funciones (supabase/lentia en el repositorio de Lentia):
// no puede leer pacientes, recetas ni caja. Sin estas variables, los pedidos quedan en la cola y no se pierde nada.
export const lentiaConnected = () => Boolean(process.env.LENTIA_SUPABASE_URL && process.env.LENTIA_PUBLISHABLE_KEY && process.env.LENTIA_STORE_SECRET);
let client: SupabaseClient | null = null;
const lentia = () => (client ??= createPlain(process.env.LENTIA_SUPABASE_URL!, process.env.LENTIA_PUBLISHABLE_KEY!, {
  auth: { persistSession: false, autoRefreshToken: false }, global: { fetch: (u, i) => fetch(u, { ...i, cache: "no-store", signal: AbortSignal.timeout(9000) }) },
}));
const secret = () => process.env.LENTIA_STORE_SECRET ?? "";

export async function lentiaStock(ids: string[]): Promise<Map<string, number> | null> {
  if (!lentiaConnected() || !ids.length) return ids.length ? null : new Map();
  try {
    const { data, error } = await lentia().rpc("tienda_stock", { p_secreto: secret(), p_productos: ids });
    return error || !Array.isArray(data) ? null : new Map(data.map((r: { producto_id: string; disponible: number }) => [r.producto_id, r.disponible]));
  } catch { return null; }
}
export type LentiaFrame = { producto_id: string; nombre: string; color: string; stock: number };
/** Para la pantalla de equivalencias del panel. Llamar solo después de comprobar que es administración. */
export async function lentiaFrames(search: string): Promise<LentiaFrame[] | null> {
  if (!lentiaConnected()) return null;
  try {
    const { data, error } = await lentia().rpc("tienda_marcos", { p_secreto: secret(), p_buscar: search });
    return error || !Array.isArray(data) ? null : (data as LentiaFrame[]);
  } catch { return null; }
}
export async function reserveInLentia(orderId: string): Promise<"ok" | "out_of_stock" | "unknown"> {
  if (!lentiaConnected()) return "unknown";
  try {
    const store = await createClient();
    const { data: need, error: e1 } = await store.rpc("checkout_lentia_lines", { p_secret: process.env.PAYMENTS_SECRET ?? "", p_order: orderId });
    if (e1 || !need) return "unknown";
    const n = need as { until: string; items: unknown[] };
    if (!n.items.length) return "ok";
    const { data, error } = await lentia().rpc("tienda_reservar", { p_secreto: secret(), p_pedido: orderId, p_items: n.items, p_vence: n.until });
    return error || !data ? "unknown" : (data as { ok: boolean }).ok ? "ok" : "out_of_stock";
  } catch { return "unknown"; }
}

type Job = { id: number; order_id: string; kind: "venta" | "devolucion" | "anulacion" | "liberar"; payload: Record<string, unknown> };
const FN = { venta: "tienda_registrar_venta", devolucion: "tienda_registrar_devolucion", anulacion: "tienda_anular" } as const;
// Lentia rechaza estos datos siempre igual: se avisa a una persona en vez de insistir.
const FINAL = ["datos_invalidos", "total_no_cuadra", "pago_no_cuadra", "marco_no_existe", "pedido_distinto"];

/** Manda a Lentia lo que esté en la cola. Se puede llamar varias veces a la vez: cada trabajo se toma una sola vez y Lentia no duplica. */
export async function flushLentia(orderId?: string, limit = 10): Promise<{ done: number; waiting: number }> {
  const out = { done: 0, waiting: 0 };
  if (!lentiaConnected() || !process.env.PAYMENTS_SECRET) return out;
  const store = await createClient(), p_secret = process.env.PAYMENTS_SECRET;
  // Hasta tres vueltas: la devolución y la anulación esperan a que la venta exista.
  for (let round = 0; round < 3; round++) {
    const { data, error } = await store.rpc("claim_lentia_jobs", { p_secret, p_limit: limit, p_order: orderId ?? null });
    if (error) { console.error("lentia_queue_unavailable", error.code); return out; }
    const jobs = (data ?? []) as Job[];
    if (!jobs.length) break;
    for (const j of jobs) {
      let result: unknown = null, message = "";
      try {
        const r = j.kind === "liberar" ? await lentia().rpc("tienda_liberar", { p_secreto: secret(), p_pedido: j.order_id }) : await lentia().rpc(FN[j.kind], { p_secreto: secret(), p: j.payload });
        if (r.error) message = r.error.message || "sin_respuesta"; else result = r.data;
      } catch { message = "sin_respuesta"; }
      const ok = !message;
      const { error: e } = await store.rpc("finish_lentia_job", { p_secret, p_id: j.id, p_ok: ok, p_result: result, p_error: ok ? null : message.slice(0, 200), p_retry: !FINAL.some((f) => message.includes(f)) });
      if (e) console.error("lentia_job_not_closed", j.id, e.code); // el arriendo vence y se repite sin duplicar
      out[ok ? "done" : "waiting"]++;
    }
  }
  return out;
}
