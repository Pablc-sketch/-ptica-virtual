// Conteo anónimo de visitas. Una clave al azar que cambia cada día, sin nombre, correo ni dirección IP guardada.
// Apagado hasta que la base tenga track_visit() y se active NEXT_PUBLIC_VISITAS=1.
export type VisitKind = "visita" | "ficha" | "probador" | "carrito" | "pago";
const ON = process.env.NEXT_PUBLIC_VISITAS === "1", URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL, KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, STORE = "optica:visita";
const sent = new Set<string>();
export function track(kind: VisitKind, productId?: string | null) {
  if (!ON || !URL_ || !KEY || typeof window === "undefined" || (navigator as { globalPrivacyControl?: boolean }).globalPrivacyControl) return;
  const day = new Date().toLocaleDateString("sv-SE", { timeZone: "America/Santiago" }), mark = `${day}${kind}${productId ?? ""}`;
  if (sent.has(mark)) return;
  sent.add(mark);
  let id = "";
  try { const v = JSON.parse(localStorage.getItem(STORE) ?? "null") as { day: string; id: string } | null; id = v?.day === day ? v.id : crypto.randomUUID(); localStorage.setItem(STORE, JSON.stringify({ day, id })); } catch { id ||= crypto.randomUUID(); }
  void fetch(`${URL_}/rest/v1/rpc/track_visit`, { method: "POST", keepalive: true, headers: { apikey: KEY, "Content-Type": "application/json" }, body: JSON.stringify({ p_visit: id, p_kind: kind, p_product: productId ?? null }) }).catch(() => {});
}
