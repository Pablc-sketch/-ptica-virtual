export type AuditEntry = { id: number; at: string; who: string | null; table: string; action: "crea" | "cambia" | "borra"; subject: string; changes: { field: string; from: string | null; to: string | null }[] };
export const AUDIT_LABEL: Record<string, string> = {
  products: "Marco", product_variants: "Color", product_costs: "Costo del marco", product_seo: "Datos para Google", store_settings: "Costos y topes", site_content: "Portada", product_models: "Modelo 3D", profiles: "Permisos de una persona",
};
const FIELD: Record<string, string> = {
  name: "nombre", status: "estado", description: "descripción", pair_base_price_clp: "precio", price_clp: "precio del marco", frame_cost_clp: "costo", role: "permiso", title: "título", color_name: "color", verified: "aprobado", accuracy: "precisión",
  cost_lens_basico: "costo cristal básico", cost_lens_antirreflejo: "costo antirreflejo", cost_lens_filtro_azul: "costo filtro azul", cost_packaging: "empaque", cost_shipping: "envío", payment_fee_bp: "comisión", model3d_credit_cap: "tope 3D", sort_order: "orden", tags: "etiquetas", lens_width_mm: "calibre", bridge_mm: "puente", temple_mm: "varilla",
};
export const fieldLabel = (f: string) => FIELD[f] ?? f.replaceAll("_", " ");
const VALUE: Record<string, string> = { published: "publicado", draft: "borrador", archived: "archivado", admin: "Administrador", ventas: "Ventas", customer: "Cliente", true: "sí", false: "no", borrador: "borrador", publicado: "publicado", anterior: "anterior", referencial: "referencial", comprobado: "comprobado" };
/** Montos con signo peso, porcentajes legibles y vacíos con palabra. */
export function auditValue(field: string, v: string | null): string {
  if (v === null || v === "" || v === "[]") return "vacío";
  if (/^(cost_|frame_cost)|_clp$/.test(field) && /^\d+$/.test(v)) return `$${Number(v).toLocaleString("es-CL")}`;
  if (field === "payment_fee_bp" && /^\d+$/.test(v)) return `${(Number(v) / 100).toLocaleString("es-CL")} %`;
  if (field === "tags") return v.replace(/[[\]"]/g, "");
  return VALUE[v] ?? v;
}
