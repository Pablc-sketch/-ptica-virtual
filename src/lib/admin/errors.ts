// Traduce los códigos de la base a frases para quien usa el panel. Nunca muestra el error técnico.
const TEXT: [string, string][] = [
  ["status_conflict", "Este pedido cambió mientras lo mirabas. Actualiza la página y revisa su estado."],
  ["invalid_transition", "Ese cambio no corresponde al estado actual del pedido."],
  ["note_required", "Escribe una nota que explique el cambio."],
  ["note_too_long", "La nota puede tener hasta 300 caracteres."],
  ["carrier_required", "Elige con quién se despacha."],
  ["not_enough_stock", "No hay tantas unidades. Si el conteo no calza, usa \"Conteo\"."],
  ["reason_required", "Anota el motivo de la salida."],
  ["invalid_quantity", "Escribe una cantidad válida."],
  ["variant_product_mismatch", "Ese color no pertenece al marco."],
  ["credit_cap", "Este modelo pasa tu tope mensual de créditos. Puedes subirlo en Precios y costos."],
  ["already_sent", "Este trabajo ya se envió."],
  ["not_ready", "El modelo todavía no está listo para revisar."],
  ["not_found", "No se encontró. Actualiza la página."],
  ["not_admin", "Tu cuenta no tiene permiso para esto."],
];
export class MissingMigration extends Error { constructor() { super("missing_migration"); } }
export function friendly(e: unknown): string {
  const m = e && typeof e === "object" && "message" in e ? String((e as { message: unknown }).message) : "";
  return TEXT.find(([k]) => m.includes(k))?.[1] ?? "No se pudo guardar. Prueba otra vez.";
}
/** La base todavía no tiene las tablas del panel nuevo. */
export const isMissingMigration = (code: string | undefined) => ["42P01", "42703", "42883", "PGRST200", "PGRST202", "PGRST204", "PGRST205"].includes(code ?? "");
